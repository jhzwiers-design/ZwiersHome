/**
 * Notification engine — pure functions (no React, no browser APIs), so the same
 * rules run on sample events today and on Home Assistant events later.
 *
 *   Event (from a data source)  →  ingest()  →  Notification (history + delivery)
 *
 * Rules
 * - Every event is recorded. Nothing is silently dropped: a muted category is
 *   still stored (marked `muted`), and repeated motion is folded into the
 *   previous notification (its `count` and `eventIds` grow) instead of creating
 *   a new alert each time.
 * - The time the event HAPPENED (`eventAt`) is kept separate from when it was
 *   SHOWN (`deliveredAt`); a gap over a minute is reported as "delayed".
 * - Notifications never carry home-control actions. The only actions are
 *   "View camera" and "Mark read"; anything consequential would need its own
 *   confirmation screen.
 */

export type NotificationCategory = 'doorbell' | 'motion' | 'camera' | 'system';
export type NotificationPriority = 'high' | 'normal' | 'system';

/** What a data source reports. Home Assistant will produce these from Ring event entities and device state. */
export interface HomeEvent {
  id: string;
  kind: 'ding' | 'motion' | 'camera_offline' | 'camera_online' | 'integration_down' | 'integration_up';
  /** Camera id, device id or integration id. */
  sourceId: string;
  /** Plain name, e.g. "Front Door Doorbell". */
  sourceName: string;
  at: number;
}

export type DeliveryStatus = 'delivered' | 'delayed' | 'unavailable' | 'not_set_up' | 'muted';

/** A device that can receive notifications. */
export interface NotificationTarget {
  id: string;
  name: string;
  /** in_app: shown inside an open Zwiers Home; push: native notification via the Home Assistant Companion app. */
  channel: 'in_app' | 'push';
  /** Ready to receive? Push targets aren't until the Companion app is registered. */
  ready: boolean;
}

export interface Delivery {
  targetId: string;
  status: DeliveryStatus;
  at: number | null;
}

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  sourceId: string;
  sourceName: string;
  title: string;
  detail: string;
  /** When the (first) event happened. */
  eventAt: number;
  /** When the latest folded-in event happened. */
  lastEventAt: number;
  /** When this notification was first shown. */
  deliveredAt: number;
  /** All events represented (≥ 1). */
  eventIds: string[];
  count: number;
  read: boolean;
  /** Recorded but not alerted, because of the user's preferences. */
  muted: boolean;
  /** Camera to open when tapped (and for a thumbnail), if any. */
  cameraId: string | null;
  deliveries: Delivery[];
}

export interface NotificationPrefs {
  /** Per camera id: which events alert. */
  cameras: Record<string, { doorbell: boolean; motion: boolean }>;
  system: boolean;
  /** Motion from the same camera within this many minutes is folded into one notification. */
  motionCooldownMin: number;
  /** Banners on this screen: doorbell only, everything, or none (history and badge still update). */
  banners: 'doorbell' | 'all' | 'none';
}

export const DELAY_THRESHOLD_MS = 60_000;
const DOORBELL_DOUBLE_PRESS_MS = 15_000;

function describe(ev: HomeEvent): Pick<AppNotification, 'category' | 'priority' | 'title' | 'detail' | 'cameraId'> {
  switch (ev.kind) {
    case 'ding':
      return { category: 'doorbell', priority: 'high', title: ev.sourceName, detail: 'Someone is at the door', cameraId: ev.sourceId };
    case 'motion':
      return { category: 'motion', priority: 'normal', title: ev.sourceName, detail: 'Motion detected', cameraId: ev.sourceId };
    case 'camera_offline':
      return { category: 'camera', priority: 'system', title: `${ev.sourceName} is offline`, detail: 'It stopped responding. Ring app alerts still work.', cameraId: ev.sourceId };
    case 'camera_online':
      return { category: 'camera', priority: 'system', title: `${ev.sourceName} is back online`, detail: 'Working normally again', cameraId: ev.sourceId };
    case 'integration_down':
      return { category: 'system', priority: 'system', title: `Lost connection to ${ev.sourceName}`, detail: 'New alerts may be delayed until it reconnects.', cameraId: null };
    case 'integration_up':
      return { category: 'system', priority: 'system', title: `${ev.sourceName} reconnected`, detail: 'Alerts are arriving normally again', cameraId: null };
  }
}

function isMuted(ev: HomeEvent, prefs: NotificationPrefs): boolean {
  if (ev.kind === 'ding' || ev.kind === 'motion') {
    const p = prefs.cameras[ev.sourceId];
    if (!p) return false;
    return ev.kind === 'ding' ? !p.doorbell : !p.motion;
  }
  return !prefs.system;
}

function deliver(targets: NotificationTarget[], ev: HomeEvent, now: number, muted: boolean): Delivery[] {
  return targets.map((t) => {
    if (muted) return { targetId: t.id, status: 'muted', at: null };
    if (!t.ready) return { targetId: t.id, status: t.channel === 'push' ? 'not_set_up' : 'unavailable', at: null };
    return { targetId: t.id, status: now - ev.at > DELAY_THRESHOLD_MS ? 'delayed' : 'delivered', at: now };
  });
}

/**
 * Adds an event to the history. Returns the new list and the notification that
 * changed (or null if the event was already recorded). `banner` says whether
 * this screen should show a brief, non-blocking banner for it.
 */
export function ingest(
  list: AppNotification[],
  ev: HomeEvent,
  prefs: NotificationPrefs,
  targets: NotificationTarget[],
  now: number,
): { list: AppNotification[]; changed: AppNotification | null; banner: boolean } {
  if (list.some((n) => n.eventIds.includes(ev.id))) return { list, changed: null, banner: false };
  const muted = isMuted(ev, prefs);
  const d = describe(ev);

  // Fold continuous motion (or a quick double doorbell press) into the latest notification from the same source.
  const window = ev.kind === 'motion' ? prefs.motionCooldownMin * 60_000 : ev.kind === 'ding' ? DOORBELL_DOUBLE_PRESS_MS : 0;
  if (window > 0) {
    const prev = list.find((n) => n.sourceId === ev.sourceId && n.category === d.category);
    if (prev && ev.at - prev.lastEventAt <= window && ev.at >= prev.lastEventAt) {
      const updated: AppNotification = {
        ...prev,
        lastEventAt: ev.at,
        eventIds: [...prev.eventIds, ev.id],
        count: prev.count + 1,
        read: muted ? prev.read : false,
        detail: d.category === 'motion' ? `Motion detected · ${prev.count + 1} times` : `${d.detail} · pressed ${prev.count + 1} times`,
      };
      return { list: [updated, ...list.filter((n) => n.id !== prev.id)], changed: updated, banner: false };
    }
  }

  const n: AppNotification = {
    id: `n-${ev.id}`,
    ...d,
    sourceId: ev.sourceId,
    sourceName: ev.sourceName,
    eventAt: ev.at,
    lastEventAt: ev.at,
    deliveredAt: now,
    eventIds: [ev.id],
    count: 1,
    read: muted,
    muted,
    deliveries: deliver(targets, ev, now, muted),
  };
  const banner = !muted && (prefs.banners === 'all' || (prefs.banners === 'doorbell' && n.category === 'doorbell'));
  // Newest first, by when it happened.
  const next = [n, ...list].sort((a, b) => b.lastEventAt - a.lastEventAt);
  return { list: next, changed: n, banner };
}

export function unreadCount(list: AppNotification[]): number {
  return list.filter((n) => !n.read && !n.muted).length;
}

export function isDelayed(n: AppNotification): boolean {
  return n.deliveredAt - n.eventAt > DELAY_THRESHOLD_MS;
}
