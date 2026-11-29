/**
 * Notification center — a bell with an unread badge, and a panel with the
 * history (filters, read/unread, details, clear).
 *
 * - Desktop/iPad: a panel slides in from the right. Phone: a bottom sheet.
 * - Tapping an alert opens its camera (Security page). On the wall display it
 *   expands in place instead, so nobody is pulled away from the Home display;
 *   "View camera" is one more tap.
 * - Banners for new alerts are small toasts (doorbell by default), never
 *   full-screen. Nothing here sends a command or changes the home.
 */
import * as Dialog from '@radix-ui/react-dialog';
import { Bell, BellRing, ChevronDown, Footprints, TriangleAlert, Video, VideoOff, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Scene } from '@/components/domain/SecurityParts';
import { useConfirm } from '@/components/ConfirmDialog';
import { cx } from '@/components/primitives';
import { useNow } from '@/hooks';
import { cameraPhotoLoader } from '@/lib/cameraPhotos';
import { dayLabel, formatTime, relativeTime } from '@/lib/format';
import { isDelayed, type AppNotification } from '@/notifications/engine';
import { useNotifications, useUnreadCount } from '@/notifications/store';
import { useHome } from '@/store/home';
import { usePreferences } from '@/store/preferences';

type Filter = 'all' | 'doorbell' | 'motion' | 'system';

export function NotificationBell({ className }: { className?: string }) {
  const unread = useUnreadCount();
  const setOpen = useNotifications((s) => s.setOpen);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className={cx('hit-44 relative grid size-9 place-items-center rounded-full text-fg-2 transition-[color,transform] duration-[var(--dur)] hover:text-fg active:scale-90', className)}
    >
      <Bell aria-hidden className="size-[18px]" strokeWidth={1.8} />
      {unread > 0 && (
        <span key={unread} className="animate-zh-pop absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-solid px-1 text-[10px] leading-none font-semibold text-on-accent ring-2 ring-[var(--bg)]">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}

/** Shows a small banner (toast) for new alerts the user asked to be told about. Mount once. */
export function useNotificationBanners() {
  const banner = useNotifications((s) => s.bannerFor);
  const notify = useHome((s) => s.notify);
  useEffect(() => {
    if (!banner) return;
    notify({ tone: banner.priority === 'system' ? 'error' : 'event', title: banner.title, detail: banner.detail });
  }, [banner, notify]);
}

export function NotificationCenter() {
  const open = useNotifications((s) => s.open);
  const setOpen = useNotifications((s) => s.setOpen);
  const list = useNotifications((s) => s.list);
  const markAllRead = useNotifications((s) => s.markAllRead);
  const clear = useNotifications((s) => s.clear);
  const unread = useUnreadCount();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<Filter>('all');
  const now = useNow(30_000);

  const shown = useMemo(
    () => list.filter((n) => filter === 'all' || (filter === 'system' ? n.category === 'system' || n.category === 'camera' : n.category === filter)),
    [list, filter],
  );
  const groups = useMemo(() => {
    const out: { label: string; items: AppNotification[] }[] = [];
    for (const n of shown) {
      const label = dayLabel(n.lastEventAt, now);
      const g = out.find((x) => x.label === label);
      if (g) g.items.push(n);
      else out.push({ label, items: [n] });
    }
    return out;
  }, [shown, now]);

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'doorbell', label: 'Doorbells' },
    { id: 'motion', label: 'Motion' },
    { id: 'system', label: 'System' },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="zh-overlay fixed inset-0 z-40 bg-[var(--scrim)] backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cx(
            'zh-sheet fixed z-50 flex flex-col border-rule bg-surface shadow-[var(--shadow)] outline-none',
            'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[24px] border-t pb-[env(safe-area-inset-bottom)]',
            'md:inset-y-3 md:right-3 md:left-auto md:max-h-none md:w-[420px] md:rounded-[24px] md:border md:pb-0',
          )}
        >
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <Dialog.Title className="text-h2 font-semibold tracking-[-0.02em] text-fg">Notifications</Dialog.Title>
              <p className="text-label text-muted">{unread ? `${unread} new` : 'All caught up'}</p>
            </div>
            <div className="flex items-center gap-1">
              {unread > 0 && (
                <button type="button" onClick={markAllRead} className="min-h-11 rounded-full px-3 text-label font-medium text-accent-ink hover:bg-surface-2">
                  Mark all read
                </button>
              )}
              <Dialog.Close className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close notifications">
                <X aria-hidden className="size-5" strokeWidth={1.8} />
              </Dialog.Close>
            </div>
          </div>

          <div role="tablist" aria-label="Filter notifications" className="flex gap-1.5 px-5 pb-3">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cx(
                  'min-h-10 rounded-full px-3.5 text-label font-medium transition-colors duration-[var(--dur)]',
                  filter === f.id ? 'bg-fg text-bg' : 'text-fg-2 hover:bg-surface-2',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-rule px-3 py-2">
            {groups.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                <Bell aria-hidden className="size-7 text-faint" strokeWidth={1.5} />
                <p className="text-body text-fg-2">No notifications</p>
                <p className="text-label text-muted">Doorbell presses, motion and camera problems will appear here.</p>
              </div>
            ) : (
              groups.map((g) => (
                <section key={g.label} aria-label={g.label}>
                  <h3 className="px-2 pt-3 pb-1.5 text-micro font-semibold tracking-[0.08em] text-muted uppercase">{g.label}</h3>
                  <ul className="flex flex-col gap-1">
                    {g.items.map((n) => (
                      <NotificationRow key={n.id} n={n} now={now} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-rule px-5 py-3">
            <p className="text-micro text-muted">Ring app alerts stay on until these are tested.</p>
            {list.length > 0 && (
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-full px-3 text-label font-medium text-fg-2 hover:bg-surface-2"
                onClick={async () => {
                  const ok = await confirm({
                    title: 'Clear notification history?',
                    body: 'Removes every notification on this screen. It doesn’t affect your cameras, the Ring app or any recordings.',
                    confirmLabel: 'Clear history',
                  });
                  if (ok) clear();
                }}
              >
                Clear history
              </button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const DELIVERY_LABEL = { delivered: 'Shown', delayed: 'Shown late', unavailable: 'Not available', not_set_up: 'Not set up yet', muted: 'Muted' } as const;

function NotificationRow({ n, now }: { n: AppNotification; now: number }) {
  const markRead = useNotifications((s) => s.markRead);
  const setOpen = useNotifications((s) => s.setOpen);
  const targets = useNotifications((s) => s.targets);
  const clock = usePreferences((p) => p.clock);
  const wallMode = usePreferences((p) => p.wallMode);
  const [expanded, setExpanded] = useState(false);
  const delayed = isDelayed(n);
  const unread = !n.read && !n.muted;
  const isAlert = n.category === 'camera' || n.category === 'system';

  const openCamera = () => {
    markRead(n.id);
    setOpen(false);
    if (n.cameraId) window.location.hash = `#/security?camera=${n.cameraId}`;
  };
  const primary = () => {
    if (wallMode || !n.cameraId) {
      setExpanded((v) => !v);
      markRead(n.id);
    } else openCamera();
  };

  return (
    <li className={cx('rounded-[16px] transition-colors duration-[var(--dur)]', unread ? 'bg-surface-2' : 'hover:bg-surface-2/60')}>
      <div className="flex items-start gap-3 p-2.5">
        <button type="button" onClick={primary} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-expanded={wallMode || !n.cameraId ? expanded : undefined}>
          {n.cameraId && !isAlert ? (
            <CameraThumb cameraId={n.cameraId} />
          ) : (
            <span aria-hidden className={cx('grid h-10 w-14 shrink-0 place-items-center rounded-[10px]', isAlert ? 'bg-danger-soft text-danger' : 'bg-surface-3 text-fg-2')}>
              {n.category === 'camera' ? <VideoOff className="size-[18px]" strokeWidth={1.8} /> : <WifiOff className="size-[18px]" strokeWidth={1.8} />}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              {unread && <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-accent" />}
              <span className={cx('truncate text-body', unread ? 'font-semibold text-fg' : 'font-medium text-fg-2')}>{n.title}</span>
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 text-label text-muted">
              {n.category === 'doorbell' ? <BellRing aria-hidden className="size-3.5" strokeWidth={1.8} /> : n.category === 'motion' ? <Footprints aria-hidden className="size-3.5" strokeWidth={1.8} /> : <TriangleAlert aria-hidden className="size-3.5 text-danger" strokeWidth={1.8} />}
              <span className="truncate">{n.detail}</span>
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-micro text-muted">
              <span>{relativeTime(n.lastEventAt, now, clock)}</span>
              {n.muted && <span className="rounded-full border border-rule px-1.5 py-px">Muted</span>}
              {delayed && <span className="rounded-full bg-danger-soft px-1.5 py-px text-danger">Arrived late</span>}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setExpanded((v) => !v);
            markRead(n.id);
          }}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Hide' : 'Show'} details for ${n.title}`}
          className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-fg"
        >
          <ChevronDown aria-hidden className={cx('size-4 transition-transform duration-[var(--dur)]', expanded && 'rotate-180')} strokeWidth={1.8} />
        </button>
      </div>
      {expanded && (
        <div className="animate-zh-in px-3 pb-3">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-[12px] bg-surface px-3 py-2.5 text-label">
            <dt className="text-muted">Happened</dt>
            <dd className="num text-fg">{formatTime(n.eventAt, clock)}{n.count > 1 && ` (latest ${formatTime(n.lastEventAt, clock)})`}</dd>
            <dt className="text-muted">Shown</dt>
            <dd className="num text-fg">
              {formatTime(n.deliveredAt, clock)}
              {delayed && <span className="text-danger"> · {Math.round((n.deliveredAt - n.eventAt) / 60_000)} min late</span>}
            </dd>
            {n.count > 1 && (
              <>
                <dt className="text-muted">Events</dt>
                <dd className="text-fg">{n.count}, grouped into one alert</dd>
              </>
            )}
            {targets.map((t) => {
              const d = n.deliveries.find((x) => x.targetId === t.id);
              return (
                <div key={t.id} className="contents">
                  <dt className="text-muted">{t.name}</dt>
                  <dd className={cx(d?.status === 'delivered' ? 'text-fg' : d?.status === 'delayed' ? 'text-danger' : 'text-muted')}>{d ? DELIVERY_LABEL[d.status] : '—'}</dd>
                </div>
              );
            })}
          </dl>
          {n.cameraId && (
            <button type="button" onClick={openCamera} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-label font-semibold text-on-accent active:scale-95">
              <Video aria-hidden className="size-4" strokeWidth={2} /> View camera
            </button>
          )}
          <p className="mt-2 text-micro text-muted">No live clip or recording is promised: that depends on the Ring integration and plan.</p>
        </div>
      )}
    </li>
  );
}

/** Small preview of what the camera faces: sample photo (private build) or line drawing. */
export function CameraThumb({ cameraId }: { cameraId: string }) {
  const cam = useHome((s) => s.snapshot?.security.cameras.find((c) => c.id === cameraId));
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    const load = cameraPhotoLoader(cameraId);
    let alive = true;
    if (load) load().then((u) => alive && setPhoto(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [cameraId]);
  return (
    <span aria-hidden className="relative block h-10 w-14 shrink-0 overflow-hidden rounded-[10px] bg-[var(--video-bg)]">
      {photo ? (
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <svg viewBox="0 0 320 180" className="size-full">
          <g fill="none" stroke="var(--video-sketch)" strokeWidth="3" strokeLinecap="round">
            {cam && <Scene scene={cam.scene} />}
          </g>
        </svg>
      )}
    </span>
  );
}
