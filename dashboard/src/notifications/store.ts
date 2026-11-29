/**
 * Notification store — history, unread state, preferences and the devices
 * that receive notifications. Fed by `notifyFromSnapshots()`, which turns
 * data-source changes into events.
 *
 * Prototype rules (documented in docs/10-notifications.md):
 * - History is rebuilt from sample events on each load (like the rest of the
 *   sample data); preferences persist on this device.
 * - Only in-app delivery is real here. Push delivery to phones needs the Home
 *   Assistant Companion app, so it shows "Not set up".
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Camera, HomeSnapshot } from '@/data/types';
import { ingest, unreadCount, type AppNotification, type HomeEvent, type NotificationPrefs, type NotificationTarget } from './engine';

/** "Front Door" + doorbell → "Front Door Doorbell"; spotlight → "Backyard Camera". */
export function alertName(cam: Pick<Camera, 'name' | 'kind'>): string {
  return `${cam.name} ${cam.kind === 'doorbell' ? 'Doorbell' : 'Camera'}`;
}

/** Devices that can receive notifications (sample until Home Assistant is set up). */
export const SAMPLE_TARGETS: NotificationTarget[] = [
  { id: 'screen', name: 'This screen', channel: 'in_app', ready: true },
  { id: 'kitchen-ipad', name: 'Kitchen iPad (wall display)', channel: 'in_app', ready: false },
  { id: 'iphone', name: 'iPhone', channel: 'push', ready: false },
];

const DEFAULT_PREFS: NotificationPrefs = { cameras: {}, system: true, motionCooldownMin: 3, banners: 'doorbell' };

interface NotificationState {
  list: AppNotification[];
  prefs: NotificationPrefs;
  targets: NotificationTarget[];
  /** Incremented to ask the shell to show the latest banner-worthy alert. */
  bannerFor: AppNotification | null;
  open: boolean;
  setOpen: (o: boolean) => void;
  add: (events: HomeEvent[], now: number, opts?: { seed?: boolean; deliveredAt?: (ev: HomeEvent) => number }) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clear: () => void;
  setCameraPref: (cameraId: string, kind: 'doorbell' | 'motion', on: boolean) => void;
  setPrefs: (patch: Partial<Omit<NotificationPrefs, 'cameras'>>) => void;
}

export const useNotifications = create<NotificationState>()(
  persist(
    (set, get) => ({
      list: [],
      prefs: DEFAULT_PREFS,
      targets: SAMPLE_TARGETS,
      bannerFor: null,
      open: false,
      setOpen: (open) => set({ open }),
      add: (events, now, opts) => {
        let { list } = get();
        let banner: AppNotification | null = null;
        for (const ev of [...events].sort((a, b) => a.at - b.at)) {
          const at = opts?.deliveredAt ? opts.deliveredAt(ev) : now;
          const r = ingest(list, ev, get().prefs, get().targets, at);
          list = r.list;
          if (r.banner && !opts?.seed) banner = r.changed;
        }
        // Seeded history older than 30 minutes counts as already read.
        if (opts?.seed) list = list.map((n) => (now - n.lastEventAt > 30 * 60_000 ? { ...n, read: true } : n));
        set({ list, ...(banner ? { bannerFor: banner } : {}) });
      },
      markRead: (id) => set({ list: get().list.map((n) => (n.id === id ? { ...n, read: true } : n)) }),
      markAllRead: () => set({ list: get().list.map((n) => ({ ...n, read: true })) }),
      clear: () => set({ list: [] }),
      setCameraPref: (cameraId, kind, on) => {
        const prefs = get().prefs;
        const cur = prefs.cameras[cameraId] ?? { doorbell: true, motion: true };
        set({ prefs: { ...prefs, cameras: { ...prefs.cameras, [cameraId]: { ...cur, [kind]: on } } } });
      },
      setPrefs: (patch) => set({ prefs: { ...get().prefs, ...patch } }),
    }),
    {
      name: 'zwiers-home.notifications.v1',
      storage: createJSONStorage(() => localStorage),
      // Only preferences persist; history is rebuilt from events.
      partialize: (s) => ({ prefs: s.prefs }),
      merge: (persisted, current) => ({ ...current, prefs: { ...DEFAULT_PREFS, ...((persisted as { prefs?: NotificationPrefs })?.prefs ?? {}) } }),
    },
  ),
);

export function useUnreadCount(): number {
  return useNotifications((s) => unreadCount(s.list));
}

const cameraFor = (s: HomeSnapshot, deviceId: string) => s.security.cameras.find((c) => c.deviceId === deviceId);

/**
 * Turns the difference between two snapshots into events. With no previous
 * snapshot (first load), seeds history from the last 24 h of sample events.
 */
export function notifyFromSnapshots(prev: HomeSnapshot | null, next: HomeSnapshot): void {
  const store = useNotifications.getState();
  const now = Date.now();
  const camName = (id: string) => {
    const c = next.security.cameras.find((x) => x.id === id);
    return c ? alertName(c) : 'Camera';
  };

  if (!prev) {
    const events: HomeEvent[] = next.security.events
      .filter((e) => now - e.at < 24 * 3_600_000)
      .map((e) => ({ id: e.id, kind: e.kind, sourceId: e.cameraId, sourceName: camName(e.cameraId), at: e.at }));
    // One sample alert arrived late (as if this screen had been offline), to show the "delayed" state.
    store.add(events, now, { seed: true, deliveredAt: (ev) => (ev.id === 'ev-11' ? ev.at + 4 * 60_000 : ev.at + 2_000) });
    return;
  }

  const events: HomeEvent[] = [];
  const seen = new Set(prev.security.events.map((e) => e.id));
  for (const e of next.security.events) {
    if (!seen.has(e.id)) events.push({ id: e.id, kind: e.kind, sourceId: e.cameraId, sourceName: camName(e.cameraId), at: e.at });
  }
  // Camera availability changes.
  for (const d of next.devices) {
    const cam = cameraFor(next, d.id);
    if (!cam) continue;
    const before = prev.devices.find((x) => x.id === d.id)?.availability;
    if (before && before !== d.availability) {
      if (d.availability !== 'online') events.push({ id: `avail-${d.id}-${now}`, kind: 'camera_offline', sourceId: cam.id, sourceName: alertName(cam), at: now });
      else if (before !== 'online') events.push({ id: `avail-${d.id}-${now}`, kind: 'camera_online', sourceId: cam.id, sourceName: alertName(cam), at: now });
    }
  }
  // Integration connection changes (e.g. Ring).
  for (const i of next.integrations) {
    const before = prev.integrations.find((x) => x.id === i.id)?.status;
    if (!before || before === i.status) continue;
    if (i.status === 'disconnected') events.push({ id: `int-${i.id}-${now}`, kind: 'integration_down', sourceId: i.id, sourceName: i.name, at: now });
    else if (before === 'disconnected' && i.status === 'connected') events.push({ id: `int-${i.id}-${now}`, kind: 'integration_up', sourceId: i.id, sourceName: i.name, at: now });
  }
  if (events.length) store.add(events, now);
}
