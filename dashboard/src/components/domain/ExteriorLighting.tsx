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
import { Check, Palette, Power, Sparkles, SwatchBook, Waypoints } from 'lucide-react';
import type { CSSProperties } from 'react';
import { RangeSlider, Toggle } from '@/components/controls';
import { Section } from '@/components/layout-parts';
import { cx, Spinner } from '@/components/primitives';
import { StatusIndicator } from '@/components/Status';
import type { ExteriorLighting as Ext, GemstoneDesign, GemstoneEffect, HomeSnapshot } from '@/data/types';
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
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-2">
        <ColourCard s={s} ext={ext} />
        <EffectCard s={s} ext={ext} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12">
        <Zones s={s} ext={ext} className="lg:col-span-5" />
        <Designs s={s} ext={ext} className="lg:col-span-7" />
      </div>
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
            <p className="text-label text-[var(--video-muted)]">{ext.on ? 'Showing now' : 'Off'}</p>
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

function Designs({ s, ext, className }: { s: HomeSnapshot; ext: Ext; className?: string }) {
  return (
    <Section title="Saved designs" subtitle="One tap sets colours, effect and speed" icon={SwatchBook} className={className}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {ext.designs.map((d) => (
          <DesignButton key={d.id} s={s} ext={ext} design={d} />
        ))}
      </div>
    </Section>
  );
}

function DesignButton({ s, ext, design }: { s: HomeSnapshot; ext: Ext; design: GemstoneDesign }) {
  const { run, disabled } = useExtState(s, ext);
  const pending = usePendingKey(`exterior:design:${design.id}`);
  const active = ext.on && ext.activeDesignId === design.id;
  const effectName = EFFECTS.find((e) => e.id === design.effect)?.name ?? design.effect;
  return (
    <button
      type="button"
      disabled={disabled || !!pending}
      aria-pressed={active}
      onClick={() => run({ type: 'exterior.design', designId: design.id }, { pending: 'Applying design…', success: `${design.name} on` })}
      className={cx(
        'flex min-h-16 flex-col gap-2.5 rounded-[18px] border p-3.5 text-left transition-[border-color,background-color,transform] duration-[var(--dur)] active:scale-[0.98] disabled:opacity-60',
        active ? 'border-accent bg-accent-soft' : 'border-rule bg-surface-2 hover:border-rule-strong',
      )}
    >
      <LightStrip className="h-2" colors={design.colors} effect={design.effect} speed={design.speed} on brightness={100} />
      <span className="flex items-center justify-between gap-2">
        <span className={cx('text-body font-medium', active ? 'text-accent-ink' : 'text-fg')}>{design.name}</span>
        {pending ? <Spinner className="size-3.5" /> : active ? <Check aria-hidden className="size-4 text-accent-ink" strokeWidth={2.6} /> : <span className="text-micro text-muted">{effectName}</span>}
      </span>
    </button>
  );
}
