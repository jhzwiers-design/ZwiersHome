/**
 * SampleDataSource — an in-memory simulation for the Milestone 1 prototype.
 *
 * It never opens a network connection and cannot reach any real device.
 * It simulates the behaviour the real source will have, so the interface can
 * be designed against it: connection start-up, command latency, acknowledged
 * and failed commands, live value changes, connection loss and new events.
 */
import { CommandError, type Command } from '../commands';
import type { CommandResult, DataSource, PrototypeControls } from '../source';
import type { Body, ClimateZone, HomeSnapshot, PoolSystem } from '../types';
import { createSampleSnapshot } from './sampleData';

type Listener = (s: HomeSnapshot) => void;

const PRESETS = {
  home: { heat: 71, cool: 76 },
  away: { heat: 62, cool: 82 },
  sleep: { heat: 67, cool: 78 },
  wake: { heat: 70, cool: 76 },
} as const;

export class SampleDataSource implements DataSource, PrototypeControls {
  readonly kind = 'sample' as const;

  private s: HomeSnapshot = createSampleSnapshot();
  private listeners = new Set<Listener>();
  private failAll = false;
  private flakyAttempts = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private tick: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly latencyMs: readonly [number, number] = [450, 1100]) {}

  // ── DataSource ────────────────────────────────────────────────────────────

  connect(): Promise<void> {
    this.emit();
    return new Promise((resolve) => {
      this.later(900, () => {
        this.update((d) => (d.connection = { status: 'connected', since: Date.now() }));
        this.startTicking();
        resolve();
      });
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.s);
    return () => this.listeners.delete(listener);
  }

  async execute(cmd: Command): Promise<CommandResult> {
    await sleep(rand(this.latencyMs[0], this.latencyMs[1]));

    if (this.s.connection.status !== 'connected') {
      throw new CommandError('Connection lost before the command was acknowledged.', 'connection');
    }
    if (this.failAll) {
      throw new CommandError(`${systemName(cmd)} didn't respond. Please try again. (Practice failure from Settings.)`);
    }
    // One realistic flaky device (prototype demo): the Screen Porch switch
    // fails every other attempt.
    if (cmd.type === 'light.set' && cmd.lightId === 'l-screen-porch') {
      this.flakyAttempts += 1;
      if (this.flakyAttempts % 2 === 1) {
        throw new CommandError("The Screen Porch light didn't respond. It may be too far from the hub. Please try again.");
      }
    }

    let note: string | undefined;
    this.update((d) => {
      note = apply(d, cmd);
    });
    return { note };
  }

  disconnect(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
  }

  // ── Prototype controls ────────────────────────────────────────────────────

  setSimulatedFailures(on: boolean): void {
    this.failAll = on;
  }

  simulateConnectionLoss(seconds: number): void {
    this.update((d) => (d.connection = { status: 'disconnected', since: Date.now() }));
    this.later(seconds * 1000, () => {
      this.update((d) => (d.connection = { status: 'reconnecting', since: Date.now() }));
      this.later(1600, () => {
        this.update((d) => {
          d.connection = { status: 'connected', since: Date.now() };
          refreshTimestamps(d);
        });
      });
    });
  }

  simulateMotion(cameraId: string): void {
    if (this.s.connection.status !== 'connected') return;
    [0, 2500, 5000].forEach((delay, i) =>
      this.later(delay, () => {
        const now = Date.now();
        this.update((d) => {
          d.security.events = [{ id: `ev-${now}-mo${i}`, cameraId, kind: 'motion', at: now }, ...d.security.events];
        });
      }),
    );
  }

  simulateCameraOffline(cameraId: string, seconds: number): void {
    const cam = this.s.security.cameras.find((c) => c.id === cameraId);
    if (!cam) return;
    const set = (a: 'online' | 'offline') =>
      this.update((d) => {
        const dev = d.devices.find((x) => x.id === cam.deviceId);
        if (dev) dev.availability = a;
      });
    set('offline');
    this.later(seconds * 1000, () => set('online'));
  }

  simulateIntegrationOutage(integrationId: string, seconds: number): void {
    const set = (status: 'connected' | 'disconnected') =>
      this.update((d) => {
        const i = d.integrations.find((x) => x.id === integrationId);
        if (i) {
          i.status = status;
          i.lastUpdated = Date.now();
        }
      });
    set('disconnected');
    this.later(seconds * 1000, () => set('connected'));
  }

  simulateDoorbellPress(cameraId?: string): void {
    if (this.s.connection.status !== 'connected') return;
    const cam = this.s.security.cameras.find((c) => c.id === cameraId) ?? this.s.security.cameras[0];
    if (!cam) return;
    const now = Date.now();
    this.update((d) => {
      d.security.events = [
        { id: `ev-${now}`, cameraId: cam.id, kind: 'ding', at: now },
        { id: `ev-${now}-m`, cameraId: cam.id, kind: 'motion', at: now - 8000 },
        ...d.security.events,
      ];
    });
  }

  reset(): void {
    this.disconnect();
    this.flakyAttempts = 0;
    this.s = createSampleSnapshot();
    void this.connect();
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private startTicking() {
    if (this.tick) return;
    this.tick = setInterval(() => {
      if (this.s.connection.status !== 'connected') return;
      this.update((d) => {
        simulatePhysics(d);
        refreshTimestamps(d);
      });
    }, 10_000);
  }

  /** Copy-on-write update, then notify listeners with the new snapshot. */
  private update(mutate: (draft: HomeSnapshot) => void) {
    // JSON copy instead of structuredClone, for older Safari (snapshot is plain data).
    const draft: HomeSnapshot = JSON.parse(JSON.stringify(this.s));
    mutate(draft);
    this.s = draft;
    this.emit();
  }

  private emit() {
    for (const l of this.listeners) l(this.s);
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }
}

// ── Command application ─────────────────────────────────────────────────────

function apply(d: HomeSnapshot, cmd: Command): string | undefined {
  const now = Date.now();
  const online = (deviceId: string) => d.devices.find((x) => x.id === deviceId)?.availability === 'online';
  const touch = (deviceId: string) => {
    const dev = d.devices.find((x) => x.id === deviceId);
    if (dev) dev.lastSeen = now;
  };

  switch (cmd.type) {
    case 'light.set': {
      const l = d.lights.find((x) => x.id === cmd.lightId)!;
      if (cmd.on !== undefined) l.on = cmd.on;
      if (cmd.brightness !== undefined) {
        l.brightness = cmd.brightness;
        l.on = true;
      }
      if (cmd.colorTempK !== undefined) l.colorTempK = cmd.colorTempK;
      l.lastChanged = now;
      touch(l.deviceId);
      return;
    }
    case 'fan.set': {
      const f = d.fans.find((x) => x.id === cmd.fanId)!;
      if (cmd.on !== undefined) f.on = cmd.on;
      if (cmd.speed !== undefined) {
        f.speed = cmd.speed;
        f.on = true;
      }
      f.lastChanged = now;
      touch(f.deviceId);
      return;
    }
    case 'exterior.set': {
      const x = d.exterior!;
      if (cmd.on !== undefined) x.on = cmd.on;
      if (cmd.color !== undefined) {
        x.color = cmd.color;
        x.zones.forEach((z) => (z.color = cmd.color!));
        x.on = true;
      }
      if (cmd.brightness !== undefined) x.brightness = cmd.brightness;
      if (cmd.effect !== undefined) x.effect = cmd.effect;
      if (cmd.speed !== undefined) x.speed = cmd.speed;
      if (cmd.on === undefined) x.activeDesignId = null;
      x.lastChanged = now;
      touch(x.deviceId);
      return;
    }
    case 'exterior.zone': {
      const x = d.exterior!;
      const z = x.zones.find((q) => q.id === cmd.zoneId)!;
      if (cmd.on !== undefined) z.on = cmd.on;
      if (cmd.color !== undefined) z.color = cmd.color;
      if (cmd.brightness !== undefined) z.brightness = cmd.brightness;
      if (cmd.color !== undefined) x.activeDesignId = null;
      x.lastChanged = now;
      touch(x.deviceId);
      return;
    }
    case 'exterior.design': {
      const x = d.exterior!;
      const des = x.designs.find((q) => q.id === cmd.designId)!;
      x.on = true;
      x.effect = des.effect;
      x.speed = des.speed;
      x.color = des.colors[0]!;
      x.zones.forEach((z, i) => (z.color = des.colors[i % des.colors.length]!));
      x.activeDesignId = des.id;
      x.recentDesignIds = [des.id, ...x.recentDesignIds.filter((r) => r !== des.id)].slice(0, 6);
      x.lastChanged = now;
      touch(x.deviceId);
      return;
    }
    case 'exterior.favorite': {
      d.exterior!.designs.find((q) => q.id === cmd.designId)!.favorite = cmd.favorite;
      return;
    }
    case 'exterior.timer': {
      d.exterior!.timers.find((q) => q.id === cmd.timerId)!.enabled = cmd.enabled;
      return;
    }
    case 'exterior.autopilot': {
      d.exterior!.autopilot.enabled = cmd.enabled;
      return;
    }
    case 'lights.setArea':
    case 'lights.allOff': {
      const targets = d.lights.filter((l) => (cmd.type === 'lights.allOff' ? true : l.areaId === cmd.areaId));
      const on = cmd.type === 'lights.setArea' ? cmd.on : false;
      const skipped: string[] = [];
      for (const l of targets) {
        if (!online(l.deviceId)) {
          skipped.push(l.name);
          continue;
        }
        l.on = on;
        l.lastChanged = now;
        touch(l.deviceId);
      }
      // "All off" also covers fans marked for it (the Master Bedroom fan is left alone).
      if (cmd.type === 'lights.allOff') {
        for (const f of d.fans.filter((x) => x.inAllOff)) {
          if (!online(f.deviceId)) {
            skipped.push(f.name);
            continue;
          }
          f.on = false;
          f.lastChanged = now;
          touch(f.deviceId);
        }
      }
      return skipped.length ? `Skipped ${skipped.length} unreachable: ${skipped.join(', ')}` : undefined;
    }
    case 'scene.activate': {
      const scene = d.scenes.find((x) => x.id === cmd.sceneId)!;
      const skipped: string[] = [];
      for (const [id, t] of Object.entries(scene.targets)) {
        // "exterior" = the Gemstone lights as a whole.
        if (id === 'exterior') {
          if (d.exterior && online(d.exterior.deviceId)) {
            d.exterior.on = t.on;
            d.exterior.lastChanged = now;
            touch(d.exterior.deviceId);
          } else if (d.exterior) skipped.push(d.exterior.name);
          continue;
        }
        const fan = d.fans.find((x) => x.id === id);
        if (fan) {
          if (!online(fan.deviceId)) skipped.push(fan.name);
          else {
            fan.on = t.on;
            fan.lastChanged = now;
            touch(fan.deviceId);
          }
          continue;
        }
        const l = d.lights.find((x) => x.id === id);
        if (!l) continue;
        if (!online(l.deviceId)) {
          skipped.push(l.name);
          continue;
        }
        l.on = t.on;
        if (t.brightness !== undefined && l.capabilities.brightness) l.brightness = t.brightness;
        if (t.colorTempK !== undefined && l.capabilities.colorTemp) l.colorTempK = t.colorTempK;
        l.lastChanged = now;
        touch(l.deviceId);
      }
      return skipped.length ? `Skipped unreachable: ${skipped.join(', ')}` : undefined;
    }
    case 'climate.setMode':
    case 'climate.setSetpoints':
    case 'climate.setFan':
    case 'climate.setPreset':
    case 'climate.resumeSchedule': {
      const zone = d.climate.flatMap((c) => c.zones).find((z) => z.id === cmd.zoneId)!;
      if (cmd.type === 'climate.setMode') zone.mode = cmd.mode;
      if (cmd.type === 'climate.setSetpoints') {
        if (cmd.heat !== undefined) zone.heatSetpoint = cmd.heat;
        if (cmd.cool !== undefined) zone.coolSetpoint = cmd.cool;
        zone.hold = true;
        zone.preset = 'manual';
      }
      if (cmd.type === 'climate.setFan') zone.fanMode = cmd.fan;
      if (cmd.type === 'climate.setPreset' && cmd.preset !== 'manual') {
        zone.preset = cmd.preset;
        zone.heatSetpoint = PRESETS[cmd.preset].heat;
        zone.coolSetpoint = PRESETS[cmd.preset].cool;
        zone.hold = true;
      }
      if (cmd.type === 'climate.resumeSchedule') {
        zone.preset = 'home';
        zone.heatSetpoint = PRESETS.home.heat;
        zone.coolSetpoint = PRESETS.home.cool;
        zone.hold = false;
      }
      zone.action = hvacAction(zone);
      zone.lastUpdated = now;
      return;
    }
    case 'pool.setHeater': {
      const body = d.pool!.bodies.find((b) => b.id === cmd.body)!;
      if (cmd.enabled !== undefined) body.heater.enabled = cmd.enabled;
      if (cmd.setpoint !== undefined) body.heater.setpoint = cmd.setpoint;
      recomputePool(d.pool!);
      body.lastUpdated = now;
      return;
    }
    case 'pool.setEquipment': {
      const eq = d.pool!.equipment.find((e) => e.id === cmd.equipmentId)!;
      if (cmd.on !== undefined) eq.on = cmd.on;
      if (cmd.speedPct !== undefined) {
        eq.speedPct = cmd.speedPct;
        eq.on = true;
      }
      if (cmd.outputPct !== undefined) eq.outputPct = cmd.outputPct;
      touch(eq.deviceId);
      recomputePool(d.pool!);
      return;
    }
    case 'pool.setLightShow': {
      const eq = d.pool!.equipment.find((e) => e.id === cmd.equipmentId)!;
      eq.show = cmd.show;
      eq.on = true;
      touch(eq.deviceId);
      return;
    }
    case 'pool.setSpaMode': {
      d.pool!.spaMode = cmd.on;
      recomputePool(d.pool!);
      return cmd.on ? 'Valves moved to spa; pool circulation paused' : 'Valves returned to pool';
    }
    case 'chime.setVolume': {
      const c = d.security.chimes.find((x) => x.id === cmd.chimeId)!;
      c.volume = cmd.volume;
      touch(c.deviceId);
      return;
    }
    case 'chime.test':
      return 'No sound played: prototype';
  }
}

function hvacAction(z: ClimateZone): ClimateZone['action'] {
  const needsHeat = z.currentTemp < z.heatSetpoint - 0.4;
  const needsCool = z.currentTemp > z.coolSetpoint + 0.4;
  switch (z.mode) {
    case 'heat':
      return needsHeat ? 'heating' : 'idle';
    case 'cool':
      return needsCool ? 'cooling' : 'idle';
    case 'auto':
      return needsHeat ? 'heating' : needsCool ? 'cooling' : 'idle';
    case 'fan_only':
      return 'fan';
    case 'off':
      return 'off';
  }
}

function recomputePool(p: PoolSystem) {
  const filter = p.equipment.find((e) => e.type === 'pump' && e.body === 'pool');
  const circulating = !!filter?.on;
  for (const b of p.bodies) {
    b.flow = circulating && (b.id === 'spa' ? p.spaMode : !p.spaMode);
    b.heater.state = heaterState(b);
  }
}

function heaterState(b: Body): Body['heater']['state'] {
  if (!b.heater.enabled) return 'off';
  if (!b.flow || b.waterTemp === null) return 'idle';
  return b.waterTemp < b.heater.setpoint - 0.5 ? 'heating' : 'idle';
}

/** Gentle, believable drift so the interface shows live changes. */
function simulatePhysics(d: HomeSnapshot) {
  for (const z of d.climate.flatMap((c) => c.zones)) {
    if (z.action === 'heating') z.currentTemp = round1(z.currentTemp + 0.1);
    else if (z.action === 'cooling') z.currentTemp = round1(z.currentTemp - 0.1);
    else if (z.mode !== 'off') z.currentTemp = round1(z.currentTemp + (Math.random() - 0.5) * 0.1);
    z.action = hvacAction(z);
  }
  if (d.pool) {
    for (const b of d.pool.bodies) {
      if (b.waterTemp === null) continue;
      if (b.heater.state === 'heating') b.waterTemp = round1(b.waterTemp + (b.id === 'spa' ? 0.3 : 0.05));
      else if (b.id === 'spa' && b.waterTemp > (d.pool.airTemp ?? 60) + 10) b.waterTemp = round1(b.waterTemp - 0.02);
    }
    recomputePool(d.pool);
  }
}

function refreshTimestamps(d: HomeSnapshot) {
  const now = Date.now();
  for (const dev of d.devices) if (dev.availability === 'online') dev.lastSeen = now - Math.random() * 20_000;
  for (const i of d.integrations) if (i.status !== 'not_configured') i.lastUpdated = now;
  for (const z of d.climate.flatMap((c) => c.zones)) z.lastUpdated = now;
  if (d.pool) for (const b of d.pool.bodies) b.lastUpdated = now;
}

function systemName(cmd: Command): string {
  if (cmd.type.startsWith('exterior')) return 'Gemstone';
  if (cmd.type.startsWith('light') || cmd.type.startsWith('scene') || cmd.type.startsWith('fan')) return 'SmartThings';
  if (cmd.type.startsWith('climate')) return 'Carrier';
  if (cmd.type.startsWith('pool')) return 'OmniLogic';
  return 'Ring';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const round1 = (n: number) => Math.round(n * 10) / 10;
