/**
 * Lights & fans — every light and fan grouped by area (from Home Assistant
 * Areas), scenes, area-level light on/off and filters.
 */
import { useEffect, useRef, useState } from 'react';
import { ExteriorLightingPanel, LightStrip } from '@/components/domain/ExteriorLighting';
import { useSlidingIndicator } from '@/hooks/useSlidingIndicator';
import { usePreferences } from '@/store/preferences';
import { cx } from '@/components/primitives';
import { FanRow } from '@/components/domain/FanRow';
import { CameraView } from '@/components/domain/SecurityParts';
import { LightRow } from '@/components/domain/LightRow';
import { Segmented } from '@/components/controls';
import { ArrowRight, House, Lightbulb, Map, Sparkles, Video, Waves } from 'lucide-react';
import { HomeMap, roomStats } from '@/components/domain/HomeMap';
import { floorPlan } from '@/config/floorplan';
import { PageHeader, Section, Stack } from '@/components/layout-parts';
import { Button } from '@/components/primitives';
import type { Fan, HomeSnapshot } from '@/data/types';
import { availabilityOf, fanSummary, lightingSummary, sortAreas } from '@/lib/selectors';
import { useHome, usePendingKey } from '@/store/home';
import { SceneButton } from '@/components/domain/Scenes';

type Filter = 'all' | 'on' | 'unreachable';

type LightingSection = 'interior' | 'exterior';

/** Section from the address (#/lighting?view=exterior), so it can be linked and survives reloads. */
function sectionFromHash(): LightingSection | null {
  const v = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('view');
  return v === 'interior' || v === 'exterior' ? v : null;
}

/**
 * Lighting — one destination, two systems:
 *   Interior  SmartThings lights and fans by room, with the home map
 *   Exterior  Gemstone Lights Hub2 (colours, effects, zones, saved designs)
 */
export function Lighting({ s }: { s: HomeSnapshot }) {
  const remembered = usePreferences((p) => p.lightingSection);
  const setPref = usePreferences((p) => p.set);
  const [section, setSection] = useState<LightingSection>(() => sectionFromHash() ?? remembered);
  useEffect(() => {
    const onHash = () => {
      const v = sectionFromHash();
      if (v) setSection(v);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const choose = (v: LightingSection) => {
    setSection(v);
    setPref('lightingSection', v);
    // Update the address without a navigation (no scroll jump, no remount).
    window.history.replaceState(null, '', `#/lighting?view=${v}`);
  };
  const sum = lightingSummary(s);
  const ext = s.exterior;

  return (
    <Stack tone="lighting">
      <PageHeader
        title="Lighting"
        summary={
          <>
            Inside <span className="num text-fg">{sum.on}</span> of {sum.total} on
            {ext && (
              <>
                {' · '}Outside <span className="text-fg">{ext.on ? (ext.designs.find((d) => d.id === ext.activeDesignId)?.name ?? 'Custom') : 'off'}</span>
              </>
            )}
          </>
        }
      />
      <SectionSwitch s={s} value={section} onChange={choose} />
      <div key={section} id="lighting-panel" role="tabpanel" aria-label={section === 'interior' ? 'Interior lighting' : 'Exterior lighting'} className="animate-zh-page">
        {section === 'interior' ? <InteriorLighting s={s} /> : <ExteriorLightingPanel s={s} />}
      </div>
    </Stack>
  );
}

/** Interior / Exterior switch: big, obvious, sticky under the top bar on phones. */
function SectionSwitch({ s, value, onChange }: { s: HomeSnapshot; value: LightingSection; onChange: (v: LightingSection) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { style } = useSlidingIndicator(ref, '[aria-selected="true"]', value);
  const sum = lightingSummary(s);
  const fans = fanSummary(s);
  const ext = s.exterior;
  const extName = ext ? (ext.on ? (ext.designs.find((d) => d.id === ext.activeDesignId)?.name ?? 'Custom') : 'Off') : 'Not connected';
  const items: { id: LightingSection; title: string; sub: string; short: string; icon: typeof House }[] = [
    { id: 'interior', title: 'Interior', sub: `${sum.on} of ${sum.total} lights${fans.total ? ` · ${fans.on} fan${fans.on === 1 ? '' : 's'} on` : ''}`, short: `${sum.on} of ${sum.total} on`, icon: House },
    { id: 'exterior', title: 'Exterior', sub: ext ? `Gemstone · ${extName}` : 'Not connected', short: extName, icon: Sparkles },
  ];
  return (
    <div className="sticky top-[calc(max(env(safe-area-inset-top),12px)+52px)] z-10 -mx-1 bg-bg/80 px-1 py-1 backdrop-blur-xl md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
      <div ref={ref} role="tablist" aria-label="Lighting area" className="tile relative grid grid-cols-2 gap-1 rounded-[20px]! p-1.5">
        <span aria-hidden className="pointer-events-none absolute top-0 left-0 rounded-[15px] bg-accent shadow-[var(--accent-glow)]" style={style} />
        {items.map((it) => {
          const sel = value === it.id;
          const Icon = it.icon;
          return (
            <button
              key={it.id}
              type="button"
              role="tab"
              aria-selected={sel}
              aria-controls="lighting-panel"
              onClick={() => onChange(it.id)}
              className={cx(
                'relative flex min-h-14 items-center gap-3 rounded-[15px] px-3 text-left transition-colors duration-[var(--dur)] sm:px-4',
                sel ? 'text-on-accent' : 'text-fg-2 hover:bg-surface-2',
              )}
            >
              <span className={cx('grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-[var(--dur)]', sel ? 'bg-white/20' : 'bg-surface-2')}>
                <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold">{it.title}</span>
                <span className={cx('block truncate text-micro', sel ? 'text-on-accent/85' : 'text-muted')}>
                  <span className="sm:hidden">{it.short}</span>
                  <span className="hidden sm:inline">{it.sub}</span>
                </span>
              </span>
              {it.id === 'exterior' && ext?.on && (
                <LightStrip className="ml-auto hidden h-1.5 w-16 sm:block" colors={ext.zones.filter((z) => z.on).map((z) => z.color)} effect={ext.effect} speed={ext.speed} on brightness={ext.brightness} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Interior: SmartThings lights and fans by room, with the home map. */
function InteriorLighting({ s }: { s: HomeSnapshot }) {
  const config = useHome((st) => st.config)!;
  const [filter, setFilter] = useState<Filter>('all');
  const [room, setRoom] = useState<string | null>(
    () => floorPlan.rooms.find((r) => roomStats(s, r.areaId).on > 0)?.areaId ?? floorPlan.rooms[0]?.areaId ?? null,
  );
  const sum = lightingSummary(s);
  const fans = fanSummary(s);
  const connected = s.connection.status === 'connected';

  const keep = (x: { on: boolean; deviceId: string }) => {
    const reachable = availabilityOf(s, x.deviceId) === 'online';
    if (filter === 'on') return x.on && reachable;
    if (filter === 'unreachable') return !reachable;
    return true;
  };
  const groups = sortAreas(s.areas, config.areaOrder)
    .map((area) => ({
      area,
      allLights: s.lights.filter((l) => l.areaId === area.id),
      lights: s.lights.filter((l) => l.areaId === area.id && keep(l)),
      fans: s.fans.filter((f) => f.areaId === area.id && keep(f)),
    }))
    .filter((g) => g.lights.length + g.fans.length > 0);

  return (
    <Stack tone="lighting">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-muted">
          <span className="num text-fg">{sum.on}</span> of {sum.total} lights on
          {fans.total > 0 && (
            <>
              {' · '}
              <span className="num text-fg">{fans.on}</span> of {fans.total} fans on
            </>
          )}
          {sum.unreachable > 0 && <span className="text-danger"> · {sum.unreachable} unreachable</span>}
        </p>
        <Segmented<Filter>
          label="Filter lights and fans"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'on', label: 'On' },
            { value: 'unreachable', label: 'Unreachable' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12">
        <Section title="Home map" subtitle="Select a room" icon={Map} className="lg:col-span-8">
          <HomeMap s={s} selected={room} onSelect={setRoom} />
        </Section>
        <RoomPanel s={s} areaId={room} className="lg:col-span-4" />
      </div>

      <Section title="Scenes" subtitle="One tap sets several lights" icon={Sparkles}>
        <div className="rail sm:grid sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
          {s.scenes.map((sc) => (
            <SceneButton key={sc.id} scene={sc} disabled={!connected} showDescription size="lg" />
          ))}
        </div>
      </Section>

      {groups.length === 0 && <p className="tile p-8 text-center text-body text-muted">Nothing matches this filter.</p>}

      <h2 className="mt-2 text-h2 font-medium tracking-[-0.02em] text-fg">All rooms</h2>
      <div className="grid grid-cols-1 gap-4 md:gap-5 xl:grid-cols-2">
        {groups.map(({ area, allLights, lights, fans: roomFans }) => {
          const on = allLights.filter((l) => l.on && availabilityOf(s, l.deviceId) === 'online').length;
          return (
            <Section
              key={area.id}
              title={area.name}
              subtitle={roomSubtitle(on, allLights.length, s.fans.filter((f) => f.areaId === area.id))}
              icon={Lightbulb}
              iconActive={on > 0}
              meta={allLights.length > 0 && <AreaActions areaId={area.id} areaName={area.name} s={s} />}
            >
              <div>
                {lights.map((l) => (
                  <LightRow key={l.id} light={l} />
                ))}
                {roomFans.map((f) => (
                  <FanRow key={f.id} fan={f} />
                ))}
              </div>
            </Section>
          );
        })}
      </div>
    </Stack>
  );
}

function AreaActions({ areaId, areaName, s }: { areaId: string; areaName: string; s: HomeSnapshot }) {
  const run = useHome((st) => st.run);
  const pending = usePendingKey(`area:${areaId}`);
  const lights = s.lights.filter((l) => l.areaId === areaId && availabilityOf(s, l.deviceId) === 'online');
  const anyOn = lights.some((l) => l.on);
  const disabled = s.connection.status !== 'connected' || lights.length === 0;
  return (
    <Button
      size="sm"
      variant="quiet"
      pending={!!pending}
      disabled={disabled}
      aria-label={`Turn ${anyOn ? 'off' : 'on'} all ${areaName} lights`}
      onClick={() =>
        run({ type: 'lights.setArea', areaId, on: !anyOn }, { pending: 'Sending…', success: `${areaName} ${anyOn ? 'off' : 'on'}` })
      }
    >
      {anyOn ? 'All off' : 'All on'}
    </Button>
  );
}

/** Lights for the room selected on the map. */
function RoomPanel({ s, areaId, className }: { s: HomeSnapshot; areaId: string | null; className?: string }) {
  const area = s.areas.find((a) => a.id === areaId);
  if (!area) {
    return (
      <Section title="Room" icon={Lightbulb} className={className}>
        <p className="text-body text-muted">Select a room on the map.</p>
      </Section>
    );
  }
  const lights = s.lights.filter((l) => l.areaId === area.id);
  const roomFans = s.fans.filter((f) => f.areaId === area.id);
  const roomCams = s.security.cameras.filter((c) => c.areaId === area.id);
  const plannedCams = floorPlan.cameras.filter((c) => c.planned?.areaId === area.id);
  const isPool = !!s.pool && s.devices.find((d) => d.id === s.pool!.controllerDeviceId)?.areaId === area.id;
  const st = roomStats(s, area.id);
  return (
    <Section
      title={area.name}
      subtitle={
        lights.length || roomFans.length
          ? `${roomSubtitle(st.on, lights.length, roomFans)}${st.unreachable ? ` · ${st.unreachable} unreachable` : ''}`
          : roomCams.length
            ? `${roomCams.length === 1 ? 'Camera' : `${roomCams.length} cameras`} · no lights`
            : isPool
              ? 'Pool, spa and patio'
              : 'No lights'
      }
      icon={Lightbulb}
      iconActive={st.on > 0}
      meta={lights.length > 0 && <AreaActions areaId={area.id} areaName={area.name} s={s} />}
      className={className}
    >
      <div aria-live="polite">
        {/* Camera preview first, then the room's lights and fans. */}
        {roomCams.length > 0 && (
          <div key={area.id} className="animate-zh-in mb-3 space-y-3">
            {roomCams.map((c) => (
              <CameraView key={c.id} camera={c} compact />
            ))}
          </div>
        )}
        {plannedCams.map((c) => (
          <div key={c.cameraId} className="mb-3 flex items-center gap-3 rounded-[18px] border border-dashed border-rule-strong p-4">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
              <Video className="size-5" strokeWidth={1.75} />
            </span>
            <span>
              <span className="block text-body font-medium text-fg">{c.planned!.name} camera</span>
              <span className="block text-label text-muted">Planned, not installed yet. Its view will appear here.</span>
            </span>
          </div>
        ))}
        {isPool && (
          <a href="#/pool" className="lift mb-3 flex min-h-12 items-center gap-3 rounded-[18px] bg-surface-2 p-4 text-body text-fg hover:bg-surface-3">
            <Waves aria-hidden className="size-5 text-[var(--pool-ink)]" strokeWidth={1.75} />
            <span className="flex-1">Pool &amp; Spa controls</span>
            <ArrowRight aria-hidden className="size-4 text-muted" strokeWidth={1.75} />
          </a>
        )}
        {lights.length + roomFans.length === 0 ? (
          roomCams.length || plannedCams.length || isPool ? null : (
          <p className="text-body text-muted">No lights are assigned to this room yet. In Home Assistant, assign a light to the “{area.name}” area and it will appear here.</p>
          )
        ) : (
          <>
            {lights.map((l) => (
              <LightRow key={l.id} light={l} />
            ))}
            {roomFans.map((f) => (
              <FanRow key={f.id} fan={f} />
            ))}
          </>
        )}
      </div>
    </Section>
  );
}

/** "1 of 2 lights on · fan on" */
function roomSubtitle(on: number, total: number, fans: Fan[]) {
  const parts: string[] = [];
  if (total) parts.push(`${on} of ${total} ${total === 1 ? 'light' : 'lights'} on`);
  if (fans.length === 1) parts.push(`fan ${fans[0]!.on ? 'on' : 'off'}`);
  else if (fans.length > 1) parts.push(`${fans.filter((f) => f.on).length} of ${fans.length} fans on`);
  return parts.join(' · ');
}
