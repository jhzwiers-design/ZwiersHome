/**
 * Exterior Lighting — Gemstone Lights Hub2 (permanent RGB roofline lights).
 *
 *   Power + live preview of the current look
 *   Colour (presets + custom) and brightness
 *   Effect and animation speed
 *   Zones (each run on its own)
 *   Saved designs (one tap applies colours, effect and speed)
 *
 * Every change goes through the same command pipeline as everything else
 * (validated, pending → success/failure), so the Home Assistant data source can
 * replace the sample data without touching this screen.
 */
import { CalendarClock, Check, Clover, Egg, Flag, Flower2, Ghost, Heart, Leaf, Lightbulb, Palette, PartyPopper, Power, Search, Snowflake, Sparkles, Star, SwatchBook, TreePine, Trophy, Waypoints, Wheat, type LucideIcon } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { usePreferences } from '@/store/preferences';
import { RangeSlider, Toggle } from '@/components/controls';
import { Section } from '@/components/layout-parts';
import { cx, Spinner } from '@/components/primitives';
import { StatusIndicator } from '@/components/Status';
import type { DesignFolder, DesignIcon, ExteriorLighting as Ext, GemstoneDesign, GemstoneEffect, GemstoneTimer, HomeSnapshot } from '@/data/types';
import { useHome, usePendingKey } from '@/store/home';

const PRESETS: { name: string; hex: string }[] = [
  { name: 'Warm white', hex: '#ffb46b' },
  { name: 'Soft white', hex: '#ffe3b8' },
  { name: 'Cool white', hex: '#eef3ff' },
  { name: 'Red', hex: '#e02424' },
  { name: 'Orange', hex: '#ff7a00' },
  { name: 'Gold', hex: '#ffc83d' },
  { name: 'Green', hex: '#1f9d55' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Purple', hex: '#8b5cf6' },
  { name: 'Pink', hex: '#ff4d8d' },
];

export const EFFECTS: { id: GemstoneEffect; name: string; hint: string }[] = [
  { id: 'solid', name: 'Solid', hint: 'Steady colour' },
  { id: 'fade', name: 'Fade', hint: 'Breathes slowly' },
  { id: 'chase', name: 'Chase', hint: 'Colours run along' },
  { id: 'wave', name: 'Wave', hint: 'Rolling bands' },
  { id: 'twinkle', name: 'Twinkle', hint: 'Sparkles' },
  { id: 'rainbow', name: 'Rainbow', hint: 'Full spectrum' },
];

/** Animated strip that previews colours + effect (motion stops under reduce-motion). */
export function LightStrip({ colors, effect, speed, on, brightness, className }: { colors: string[]; effect: GemstoneEffect; speed: number; on: boolean; brightness: number; className?: string }) {
  const palette = effect === 'rainbow' ? ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#bf5af2', '#ff3b30'] : colors.length > 1 ? [...colors, colors[0]!] : [colors[0]!, colors[0]!];
  const dur = `${(110 - speed) / 18 + 0.8}s`;
  const style = {
    '--strip': `linear-gradient(90deg, ${palette.join(', ')})`,
    '--ext-dur': dur,
    opacity: on ? 0.35 + (brightness / 100) * 0.65 : 0.12,
  } as CSSProperties;
  return (
    <div aria-hidden className={cx('ext-strip relative h-3 overflow-hidden rounded-full', `ext-${effect}`, !on && 'grayscale', className)} style={style}>
      <div className="ext-strip-fill absolute inset-0" />
      <div className="ext-strip-bulbs absolute inset-0" />
    </div>
  );
}

export function ExteriorLightingPanel({ s }: { s: HomeSnapshot }) {
  const ext = s.exterior;
  if (!ext) {
    return (
      <Section title="Exterior lighting" icon={Sparkles}>
        <p className="text-body text-muted">No exterior lighting system is connected.</p>
      </Section>
    );
  }
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <Hero s={s} ext={ext} />
      <QuickJump />
      <Library s={s} ext={ext} />
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2">
        <div id="ext-colour" className="scroll-mt-28"><ColourCard s={s} ext={ext} /></div>
        <div id="ext-effect" className="scroll-mt-28"><EffectCard s={s} ext={ext} /></div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12">
        <Zones s={s} ext={ext} className="lg:col-span-5" />
        <div id="ext-schedule" className="scroll-mt-28 lg:col-span-7"><Schedule s={s} ext={ext} /></div>
      </div>
      <NowPlayingBar s={s} ext={ext} />
    </div>
  );
}

function useExtState(s: HomeSnapshot, ext: Ext) {
  const run = useHome((st) => st.run);
  const device = s.devices.find((d) => d.id === ext.deviceId);
  const reachable = device?.availability === 'online';
  const disabled = !reachable || s.connection.status !== 'connected';
  return { run, device, reachable, disabled };
}

function Hero({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const { run, device, reachable, disabled } = useExtState(s, ext);
  const pending = usePendingKey('exterior:power');
  const design = ext.designs.find((d) => d.id === ext.activeDesignId);
  const zoneColors = ext.zones.filter((z) => z.on).map((z) => z.color);
  const effectName = EFFECTS.find((e) => e.id === ext.effect)?.name ?? ext.effect;
  const clock = usePreferences((p) => p.clock);
  const timer = ext.timers.find((t) => t.enabled && t.designId === ext.activeDesignId);
  const onZones = ext.zones.filter((z) => z.on).length;
  return (
    <Section
      title="Gemstone Lights"
      subtitle="Hub2 · permanent exterior lights"
      icon={Sparkles}
      iconActive={ext.on}
      meta={reachable ? <Toggle checked={ext.on} onChange={(on) => run({ type: 'exterior.set', on }, { pending: on ? 'Turning on…' : 'Turning off…', success: `Exterior lights ${on ? 'on' : 'off'}` })} disabled={disabled} pending={!!pending} label="Exterior lights" /> : <StatusIndicator status={device?.availability ?? 'unavailable'} />}
    >
      <div className="rounded-[18px] bg-[var(--video-bg)] p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-label text-[var(--video-muted)]">
              {ext.on ? 'Showing now' : 'Off'}
              {ext.on && timer && ` · timer until ${timeLabel(timer.end, clock)}`}
            </p>
            <p className="text-h2 font-semibold tracking-[-0.02em] text-[var(--video-fg)]">{ext.on ? (design?.name ?? 'Custom look') : 'Exterior lights are off'}</p>
          </div>
          {ext.on && (
            <p className="text-label text-[var(--video-muted)]">
              {effectName} · {ext.brightness}% · {onZones} of {ext.zones.length} zones
            </p>
          )}
        </div>
        <LightStrip className="mt-5 h-4" colors={zoneColors.length ? zoneColors : [ext.color]} effect={ext.effect} speed={ext.speed} on={ext.on} brightness={ext.brightness} />
      </div>
      <p className="mt-3 text-micro text-muted">Changes can take a second or two to reach the lights.</p>
    </Section>
  );
}

function ColourCard({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const { run, disabled } = useExtState(s, ext);
  const colorPending = usePendingKey('exterior:color');
  const brightPending = usePendingKey('exterior:brightness');
  const setColor = (hex: string, name?: string) => run({ type: 'exterior.set', color: hex }, { pending: 'Changing colour…', success: `Exterior lights: ${name ?? hex.toUpperCase()}` });
  const current = ext.color.toLowerCase();
  return (
    <Section title="Colour" subtitle={colorPending ?? 'Applies to every zone'} icon={Palette}>
      <div role="radiogroup" aria-label="Exterior light colour" className="flex flex-wrap gap-2.5">
        {PRESETS.map((p) => {
          const sel = current === p.hex;
          return (
            <button
              key={p.hex}
              type="button"
              role="radio"
              aria-checked={sel}
              aria-label={p.name}
              title={p.name}
              disabled={disabled}
              onClick={() => setColor(p.hex, p.name)}
              className={cx(
                'relative grid size-11 place-items-center rounded-full border border-black/10 transition-transform duration-[var(--dur)] active:scale-90 disabled:opacity-40',
                sel && 'ring-[3px] ring-accent ring-offset-2 ring-offset-[var(--surface)]',
              )}
              style={{ background: p.hex }}
            >
              {sel && <Check aria-hidden className="size-4 text-black/70" strokeWidth={3} />}
            </button>
          );
        })}
        <label
          className={cx('relative grid size-11 cursor-pointer place-items-center rounded-full border border-dashed border-control text-muted hover:text-fg', disabled && 'pointer-events-none opacity-40')}
          title="Custom colour"
        >
          <SwatchBook aria-hidden className="size-4" strokeWidth={1.8} />
          <span className="sr-only">Custom colour</span>
          <input type="color" value={ext.color} disabled={disabled} onChange={(e) => setColor(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
      <div className="mt-5">
        <p className="mb-1 text-label text-muted">Brightness{brightPending && <span className="text-accent-ink"> · {brightPending}</span>}</p>
        <RangeSlider
          label="Exterior lights brightness"
          value={ext.brightness}
          min={1}
          max={100}
          disabled={disabled}
          muted={!ext.on}
          format={(v) => `${v}%`}
          onCommit={(v) => run({ type: 'exterior.set', brightness: v }, { pending: 'Setting brightness…', success: `Exterior lights at ${v}%` })}
        />
      </div>
    </Section>
  );
}

function EffectCard({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const { run, disabled } = useExtState(s, ext);
  const pending = usePendingKey('exterior:effect');
  const colors = ext.zones.map((z) => z.color);
  return (
    <Section title="Effect" subtitle={pending ?? 'How the lights move'} icon={Waypoints}>
      <div role="radiogroup" aria-label="Exterior light effect" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {EFFECTS.map((e) => {
          const sel = ext.effect === e.id;
          return (
            <button
              key={e.id}
              type="button"
              role="radio"
              aria-checked={sel}
              disabled={disabled}
              onClick={() => run({ type: 'exterior.set', effect: e.id }, { pending: 'Changing effect…', success: `Effect: ${e.name}` })}
              className={cx(
                'flex min-h-16 flex-col gap-2 rounded-[16px] border p-3 text-left transition-[border-color,background-color,transform] duration-[var(--dur)] active:scale-[0.97] disabled:opacity-40',
                sel ? 'border-accent bg-accent-soft' : 'border-rule bg-surface-2 hover:border-rule-strong',
              )}
            >
              <span className="flex items-center justify-between">
                <span className={cx('text-body font-medium', sel ? 'text-accent-ink' : 'text-fg')}>{e.name}</span>
                {sel && <Check aria-hidden className="size-4 text-accent-ink" strokeWidth={2.6} />}
              </span>
              <LightStrip className="h-1.5" colors={colors} effect={e.id} speed={60} on brightness={90} />
              <span className="text-micro text-muted">{e.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-micro text-muted">A sample of 6. Your Hub2 has 29 built-in effects; the full list will come from the hub.</p>
      <div className="mt-5">
        <p className="mb-1 text-label text-muted">Animation speed{ext.effect === 'solid' && ' · not used by Solid'}</p>
        <RangeSlider
          label="Exterior lights animation speed"
          value={ext.speed}
          min={1}
          max={100}
          disabled={disabled || ext.effect === 'solid'}
          format={(v) => (v < 34 ? 'Slow' : v < 67 ? 'Medium' : 'Fast')}
          onCommit={(v) => run({ type: 'exterior.set', speed: v }, { pending: 'Setting speed…', success: 'Animation speed set' })}
        />
      </div>
    </Section>
  );
}

function Zones({ s, ext, className }: { s: HomeSnapshot; ext: Ext; className?: string }) {
  return (
    <Section title="Zones" subtitle={`${ext.zones.filter((z) => z.on).length} of ${ext.zones.length} on`} icon={Power} className={className}>
      <div>
        {ext.zones.map((z) => (
          <ZoneRow key={z.id} s={s} ext={ext} zoneId={z.id} />
        ))}
      </div>
      <p className="mt-3 text-micro text-muted">Zone names are samples until they're read from your Hub2.</p>
    </Section>
  );
}

function ZoneRow({ s, ext, zoneId }: { s: HomeSnapshot; ext: Ext; zoneId: string }) {
  const { run, disabled } = useExtState(s, ext);
  const z = ext.zones.find((q) => q.id === zoneId)!;
  const pending = usePendingKey(`exterior:zone:${z.id}`);
  return (
    <div className="border-b border-rule py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <label className={cx('relative size-9 shrink-0 cursor-pointer rounded-full border border-black/10', disabled && 'pointer-events-none opacity-40')} style={{ background: z.color }} title={`${z.name} colour`}>
          <span className="sr-only">{z.name} colour</span>
          <input
            type="color"
            value={z.color}
            disabled={disabled}
            onChange={(e) => run({ type: 'exterior.zone', zoneId: z.id, color: e.target.value }, { pending: 'Changing colour…', success: `${z.name}: new colour` })}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lead text-fg">{z.name}</p>
          <p className="flex items-center gap-1.5 text-label text-muted">{pending ? <><Spinner className="size-3" /> {pending}</> : z.on ? `On · ${z.brightness}%` : 'Off'}</p>
        </div>
        <Toggle checked={z.on} onChange={(on) => run({ type: 'exterior.zone', zoneId: z.id, on }, { pending: on ? 'Turning on…' : 'Turning off…', success: `${z.name} ${on ? 'on' : 'off'}` })} disabled={disabled} pending={!!pending} label={z.name} />
      </div>
      <RangeSlider
        className="mt-2"
        label={`${z.name} brightness`}
        value={z.brightness}
        min={1}
        max={100}
        disabled={disabled}
        muted={!z.on}
        format={(v) => `${v}%`}
        onCommit={(v) => run({ type: 'exterior.zone', zoneId: z.id, brightness: v }, { pending: 'Setting brightness…', success: `${z.name} at ${v}%` })}
      />
    </div>
  );
}

const ICONS: Record<DesignIcon, LucideIcon> = {
  bulb: Lightbulb, snow: Snowflake, leaf: Leaf, wheat: Wheat, tree: TreePine, sparkles: Sparkles, heart: Heart,
  clover: Clover, egg: Egg, flag: Flag, ghost: Ghost, party: PartyPopper, trophy: Trophy, flower: Flower2,
};
const FOLDER_NAME: Record<DesignFolder, string> = { everyday: 'Everyday', holidays: 'Holidays', seasons: 'Seasons', sports: 'Sports' };
type LibFilter = 'favorites' | 'recent' | DesignFolder | 'all';

/** Big entry buttons, like the Gemstone app's Colors / Music / Create row. */
function QuickJump() {
  const items: { id: string; label: string; icon: LucideIcon }[] = [
    { id: 'ext-library', label: 'Designs', icon: SwatchBook },
    { id: 'ext-colour', label: 'Colour', icon: Palette },
    { id: 'ext-effect', label: 'Effects', icon: Waypoints },
    { id: 'ext-schedule', label: 'Schedule', icon: CalendarClock },
  ];
  return (
    <nav aria-label="Exterior lighting sections" className="grid grid-cols-4 gap-2">
      {items.map((it) => {
        const Icon = it.icon;
        return (
          <button
            key={it.id}
            type="button"
            aria-controls={it.id}
            onClick={() => document.getElementById(it.id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}
            className="tile lift flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-[18px]! px-2 py-3 text-label font-medium text-fg-2 hover:text-fg active:scale-[0.97]"
          >
            <Icon aria-hidden className="size-5 text-[var(--tone-ink)]" strokeWidth={1.8} />
            {it.label}
          </button>
        );
      })}
    </nav>
  );
}

/** Design library: favourites, recently played, folders, search; one tap applies. */
function Library({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const [filter, setFilter] = useState<LibFilter>('favorites');
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const byQ = (d: GemstoneDesign) => !q || d.name.toLowerCase().includes(q.toLowerCase());
    if (q) return ext.designs.filter(byQ);
    if (filter === 'favorites') return ext.designs.filter((d) => d.favorite);
    if (filter === 'recent') return ext.recentDesignIds.map((id) => ext.designs.find((d) => d.id === id)!).filter(Boolean);
    if (filter === 'all') return ext.designs;
    return ext.designs.filter((d) => d.folder === filter);
  }, [ext.designs, ext.recentDesignIds, filter, q]);
  const chips: { id: LibFilter; label: string; icon?: LucideIcon }[] = [
    { id: 'favorites', label: 'Favourites', icon: Star },
    { id: 'recent', label: 'Recent', icon: CalendarClock },
    { id: 'holidays', label: 'Holidays' },
    { id: 'everyday', label: 'Everyday' },
    { id: 'seasons', label: 'Seasons' },
    { id: 'sports', label: 'Sports' },
    { id: 'all', label: 'All' },
  ];
  return (
    <div id="ext-library" className="scroll-mt-28">
      <Section title="Designs" subtitle="Sample designs · tap to play" icon={SwatchBook}>
        <div className="flex flex-col gap-3">
          <label className="relative block">
            <span className="sr-only">Search designs</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" strokeWidth={1.8} />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search designs"
              className="h-11 w-full rounded-full border border-rule bg-surface-2 pr-4 pl-10 text-body text-fg placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </label>
          {!q && (
            <div role="tablist" aria-label="Design folders" className="rail -mx-1 flex gap-2 px-1">
              {chips.map((c) => {
                const sel = filter === c.id;
                const Icon = c.icon;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={sel}
                    onClick={() => setFilter(c.id)}
                    className={cx(
                      'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-label font-medium transition-colors duration-[var(--dur)]',
                      sel ? 'border-accent bg-accent text-on-accent' : 'border-rule bg-surface-2 text-fg-2 hover:text-fg',
                    )}
                  >
                    {Icon && <Icon aria-hidden className="size-3.5" strokeWidth={2} />}
                    {c.label}
                  </button>
                );
              })}
            </div>
          )}
          <div key={q ? 'q' : filter} className="animate-zh-in grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {shown.length === 0 ? (
              <p className="col-span-full py-6 text-center text-body text-muted">{q ? 'No designs match.' : filter === 'favorites' ? 'Tap the star on any design to add it here.' : 'Nothing here yet.'}</p>
            ) : (
              shown.map((d) => <DesignTile key={d.id} s={s} ext={ext} design={d} />)
            )}
          </div>
          <p className="text-micro text-muted">Your saved designs and patterns from the Hub2 will replace these samples. Favourites and Recent are kept by Zwiers Home.</p>
        </div>
      </Section>
    </div>
  );
}

function DesignTile({ s, ext, design }: { s: HomeSnapshot; ext: Ext; design: GemstoneDesign }) {
  const { run, disabled } = useExtState(s, ext);
  const pending = usePendingKey(`exterior:design:${design.id}`);
  const favPending = usePendingKey(`exterior:fav:${design.id}`);
  const active = ext.on && ext.activeDesignId === design.id;
  const Icon = ICONS[design.icon];
  const effectName = EFFECTS.find((e) => e.id === design.effect)?.name ?? design.effect;
  return (
    <div className={cx('relative flex items-center gap-3 rounded-[18px] border p-2.5 pr-1.5 transition-[border-color,background-color] duration-[var(--dur)]', active ? 'border-accent bg-accent-soft' : 'border-rule bg-surface-2')}>
      <button
        type="button"
        disabled={disabled || !!pending}
        aria-pressed={active}
        aria-label={`Play ${design.name}`}
        onClick={() => run({ type: 'exterior.design', designId: design.id }, { pending: 'Applying design…', success: `${design.name} on` })}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left transition-transform duration-[var(--dur)] active:scale-[0.98] disabled:opacity-60"
      >
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px]" style={{ background: `color-mix(in srgb, ${design.colors[0]} 22%, transparent)` }}>
          {pending ? <Spinner className="size-4" /> : <Icon className="size-5" style={{ color: design.colors[0] === '#ffffff' || design.colors[0] === '#eef3ff' ? 'var(--fg-2)' : design.colors[0] }} strokeWidth={1.9} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={cx('truncate text-body font-medium', active ? 'text-accent-ink' : 'text-fg')}>{design.name}</span>
            {active && <Check aria-hidden className="size-4 shrink-0 text-accent-ink" strokeWidth={2.6} />}
          </span>
          <LightStrip className="mt-1.5 h-1.5" colors={design.colors} effect={design.effect} speed={design.speed} on brightness={100} />
          <span className="mt-1 block text-micro text-muted">
            {FOLDER_NAME[design.folder]} · {effectName}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-pressed={design.favorite}
        aria-label={design.favorite ? `Remove ${design.name} from favourites` : `Add ${design.name} to favourites`}
        disabled={!!favPending}
        onClick={() => run({ type: 'exterior.favorite', designId: design.id, favorite: !design.favorite }, { pending: 'Saving…', success: design.favorite ? `${design.name} removed from favourites` : `${design.name} added to favourites` })}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-transform hover:text-fg active:scale-90"
      >
        <Star aria-hidden className={cx('size-5', design.favorite && 'fill-[var(--map-lit)] text-[var(--map-lit)]')} strokeWidth={1.8} />
      </button>
    </div>
  );
}

function timeLabel(t: string, clock: '12h' | '24h') {
  const m = /^(sunset|sunrise)([+-]\d+)?$/.exec(t);
  if (m) {
    const n = m[2] ? Number(m[2]) : 0;
    const base = m[1] === 'sunset' ? 'Sunset' : 'Sunrise';
    return n ? `${base} ${n < 0 ? '−' : '+'} ${Math.abs(n)} min` : base;
  }
  if (clock === '24h') return t;
  const [h = 0, mm = 0] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Timers ("Sunset − 30 min → 11:59 PM") and Autopilot for holidays. */
function Schedule({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const clock = usePreferences((p) => p.clock);
  const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <Section title="Schedule" subtitle="Set in the Gemstone app" icon={CalendarClock}>
      <p className="mb-4 rounded-[14px] bg-surface-2 px-3.5 py-3 text-label text-fg-2">
        Timers and Autopilot are managed in the Gemstone app. They're shown here for reference: Home Assistant can't change them yet. Sample schedule shown.
      </p>
      <p className="mb-2 text-label font-medium text-muted">Timers</p>
      {ext.timers.map((t) => (
        <TimerRow key={t.id} s={s} ext={ext} timer={t} label={`${timeLabel(t.start, clock)} → ${timeLabel(t.end, clock)}`} />
      ))}
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-rule pt-4">
        <div>
          <p className="text-lead text-fg">Autopilot</p>
          <p className="text-label text-muted">Plays holiday designs on their dates.</p>
        </div>
        <StatePill on={ext.autopilot.enabled} />
      </div>
      <ul className={cx('mt-3 space-y-2 transition-opacity duration-[var(--dur)]', !ext.autopilot.enabled && 'opacity-55')} aria-label="Upcoming Autopilot designs">
        {ext.autopilot.upcoming.map((u) => {
          const d = ext.designs.find((x) => x.id === u.designId);
          return (
            <li key={u.id} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-2.5">
              <span className="w-14 shrink-0 text-label font-medium text-fg-2">{fmtDate(u.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-fg">{u.name}</span>
                {d && <LightStrip className="mt-1 h-1" colors={d.colors} effect={d.effect} speed={d.speed} on brightness={100} />}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function TimerRow({ ext, timer, label }: { s: HomeSnapshot; ext: Ext; timer: GemstoneTimer; label: string }) {
  const d = ext.designs.find((x) => x.id === timer.designId);
  return (
    <div className="flex items-center gap-3 rounded-[16px] border border-rule p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium text-fg">{d?.name ?? 'Design'}</p>
        <p className="text-label text-muted">{label} · every day</p>
        {d && <LightStrip className="mt-2 h-1.5" colors={d.colors} effect={d.effect} speed={d.speed} on={timer.enabled} brightness={100} />}
      </div>
      <StatePill on={timer.enabled} />
    </div>
  );
}

/** Phones: a compact "Now playing" bar that stays above the tab bar while scrolling Exterior. */
function NowPlayingBar({ s, ext }: { s: HomeSnapshot; ext: Ext }) {
  const { run, reachable, disabled } = useExtState(s, ext);
  const pending = usePendingKey('exterior:power');
  const design = ext.designs.find((d) => d.id === ext.activeDesignId);
  const colors = ext.zones.filter((z) => z.on).map((z) => z.color);
  if (!reachable) return null;
  return (
    <div className="sticky bottom-[calc(var(--bottom-nav-h)+20px)] z-10 md:hidden">
      <div className="flex items-center gap-3 rounded-[20px] border border-rule bg-[var(--video-bg)]/95 p-3 shadow-[var(--shadow)] backdrop-blur-xl">
        <div className="min-w-0 flex-1">
          <p className="text-micro font-semibold tracking-[0.08em] text-[var(--video-muted)] uppercase">{ext.on ? 'Now playing' : 'Exterior off'}</p>
          <p className="truncate text-body font-medium text-[var(--video-fg)]">{ext.on ? (design?.name ?? 'Custom look') : 'Gemstone Lights'}</p>
          <LightStrip className="mt-1.5 h-1.5" colors={colors.length ? colors : [ext.color]} effect={ext.effect} speed={ext.speed} on={ext.on} brightness={ext.brightness} />
        </div>
        <Toggle checked={ext.on} disabled={disabled} pending={!!pending} label="Exterior lights" onChange={(on) => run({ type: 'exterior.set', on }, { pending: on ? 'Turning on…' : 'Turning off…', success: `Exterior lights ${on ? 'on' : 'off'}` })} />
      </div>
    </div>
  );
}

/** Read-only on/off status for settings managed in the Gemstone app. */
function StatePill({ on }: { on: boolean }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-label font-medium', on ? 'bg-positive-soft text-fg' : 'bg-surface-2 text-muted')}>
      <span aria-hidden className={cx('size-1.5 rounded-full', on ? 'bg-positive' : 'border border-muted')} />
      {on ? 'On' : 'Off'}
    </span>
  );
}
