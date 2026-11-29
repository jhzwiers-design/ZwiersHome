import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ingest, unreadCount, type HomeEvent, type NotificationPrefs, type NotificationTarget } from './engine.ts';

const prefs: NotificationPrefs = {
  cameras: { 'cam-front': { doorbell: true, motion: true }, 'cam-back': { doorbell: true, motion: false } },
  system: true,
  motionCooldownMin: 3,
  banners: 'doorbell',
};
const targets: NotificationTarget[] = [
  { id: 'screen', name: 'This screen', channel: 'in_app', ready: true },
  { id: 'iphone', name: 'iPhone', channel: 'push', ready: false },
];
const ev = (id: string, kind: HomeEvent['kind'], sourceId: string, at: number): HomeEvent => ({ id, kind, sourceId, sourceName: sourceId, at });
const T = 1_800_000_000_000;

test('a doorbell press creates a high-priority, unread notification with a banner', () => {
  const r = ingest([], ev('e1', 'ding', 'cam-front', T), prefs, targets, T + 500);
  assert.equal(r.list.length, 1);
  assert.equal(r.changed!.priority, 'high');
  assert.equal(r.banner, true);
  assert.equal(unreadCount(r.list), 1);
});

test('continuous motion folds into one notification instead of repeating', () => {
  let list = ingest([], ev('m1', 'motion', 'cam-front', T), prefs, targets, T).list;
  list = ingest(list, ev('m2', 'motion', 'cam-front', T + 60_000), prefs, targets, T + 60_000).list;
  list = ingest(list, ev('m3', 'motion', 'cam-front', T + 120_000), prefs, targets, T + 120_000).list;
  assert.equal(list.length, 1);
  assert.equal(list[0]!.count, 3);
  assert.deepEqual(list[0]!.eventIds, ['m1', 'm2', 'm3']);
});

test('motion after the cool-down starts a new notification', () => {
  let list = ingest([], ev('m1', 'motion', 'cam-front', T), prefs, targets, T).list;
  list = ingest(list, ev('m2', 'motion', 'cam-front', T + 4 * 60_000), prefs, targets, T + 4 * 60_000).list;
  assert.equal(list.length, 2);
});

test('muted events are still recorded (never silently discarded), but do not count as unread', () => {
  const r = ingest([], ev('m1', 'motion', 'cam-back', T), prefs, targets, T);
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0]!.muted, true);
  assert.equal(r.banner, false);
  assert.equal(unreadCount(r.list), 0);
});

test('event time and delivery time are kept separately; late delivery is marked delayed', () => {
  const r = ingest([], ev('m1', 'motion', 'cam-front', T), prefs, targets, T + 5 * 60_000);
  const n = r.list[0]!;
  assert.equal(n.eventAt, T);
  assert.equal(n.deliveredAt, T + 5 * 60_000);
  assert.equal(n.deliveries.find((d) => d.targetId === 'screen')!.status, 'delayed');
  assert.equal(n.deliveries.find((d) => d.targetId === 'iphone')!.status, 'not_set_up');
});

test('the same event is never recorded twice', () => {
  const a = ingest([], ev('e1', 'ding', 'cam-front', T), prefs, targets, T);
  const b = ingest(a.list, ev('e1', 'ding', 'cam-front', T), prefs, targets, T);
  assert.equal(b.list.length, 1);
  assert.equal(b.changed, null);
});
