/**
 * Settings — appearance, units, dashboard layout, wall display, connection
 * and integration status, plus prototype-only simulation tools.
 * Never shows tokens, passwords or other credentials.
 */
import { Segmented, Toggle } from '@/components/controls';
import { Bell, FlaskConical, Info, LayoutGrid, Link2, MonitorSmartphone, Palette, Plug } from 'lucide-react';
import { floorPlan } from '@/config/floorplan';
import { alertName, useNotifications } from '@/notifications/store';
import { KeyValueList, Note, PageHeader, Section, Stack } from '@/components/layout-parts';
import { Button, SampleTag } from '@/components/primitives';
import type { OverviewModule } from '@/config/schema';
import type { HomeSnapshot } from '@/data/types';
import { isPrototypeSource } from '@/data/source';
import { getSource, useHome } from '@/store/home';
import { usePreferences, type RouteId, type ThemePref } from '@/store/preferences';
import { NAV } from '@/layout/AppShell';
import type { ReactNode } from 'react';

const MODULE_LABEL: Record<OverviewModule, string> = {
  climate: 'Climate',
  pool: 'Pool & Spa',
  lighting: 'Lighting',
  security: 'Security',
  alerts: 'Alerts',
};

function SettingRow({ title, hint, children, htmlFor }: { title: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-rule py-4 last:border-b-0">
      <div className="min-w-0 basis-64">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-body text-fg">
            {title}
          </label>
        ) : (
          <p className="text-body text-fg">{title}</p>
        )}
        {hint && <p className="mt-0.5 text-label text-muted">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

export function Settings({ s }: { s: HomeSnapshot }) {
  const p = usePreferences();
  const config = useHome((st) => st.config)!;
  const notify = useHome((st) => st.notify);
  const source = getSource();
  const proto = source && isPrototypeSource(source) ? source : null;
  const connected = s.connection.status === 'connected';

  return (
    <Stack>
      <PageHeader title="Settings" summary="Preferences apply to this device only." />

      <Section title="Appearance" icon={Palette}>
        <SettingRow title="Theme" hint="Dark suits evenings and wall displays; light suits bright rooms.">
          <Segmented<ThemePref>
            label="Theme"
            size="sm"
            value={p.theme}
            onChange={(v) => p.set('theme', v)}
            options={[
              { value: 'system', label: 'System' },
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
          />
        </SettingRow>
        <SettingRow title="Temperature" hint="Equipment reports °F; °C is converted for display.">
          <Segmented
            label="Temperature unit"
            size="sm"
            value={p.tempUnit}
            onChange={(v) => p.set('tempUnit', v)}
            options={[
              { value: 'F', label: '°F' },
              { value: 'C', label: '°C' },
            ]}
          />
        </SettingRow>
        <SettingRow title="Clock">
          <Segmented
            label="Clock format"
            size="sm"
            value={p.clock}
            onChange={(v) => p.set('clock', v)}
            options={[
              { value: '12h', label: '12-hour' },
              { value: '24h', label: '24-hour' },
            ]}
          />
        </SettingRow>
      </Section>

      <Section title="Dashboard" icon={LayoutGrid}>
        <SettingRow title="Start page" hint="Shown when the dashboard opens." htmlFor="start-page">
          <select
            id="start-page"
            value={p.startPage}
            onChange={(e) => p.set('startPage', e.target.value as RouteId)}
            className="h-10 rounded-full border border-control bg-surface-2 px-4 text-body text-fg"
          >
            {NAV.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow title="Overview sections" hint="Choose what appears on the Overview. Order comes from the home configuration.">
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {config.overview.modules.map((m) => (
              <label key={m} className="flex items-center gap-2 text-body text-fg-2">
                <Toggle checked={!p.hiddenModules.includes(m)} onChange={() => p.toggleModule(m)} label={`Show ${MODULE_LABEL[m]} on Overview`} />
                {MODULE_LABEL[m]}
              </label>
            ))}
          </div>
        </SettingRow>
      </Section>

      <Section title="Wall display" icon={MonitorSmartphone} meta={<a href="#/wall" className="text-label text-accent-ink hover:underline">Open Home display</a>}>
        <SettingRow title="Use this device as a wall display" hint="Opens on the Home display with a simple dock. Best for the kitchen iPad. Turn off to get the full menu back.">
          <Toggle
            checked={p.wallMode}
            onChange={(v) => {
              p.set('wallMode', v);
              location.hash = v ? '#/wall' : '#/overview';
            }}
            label="Use this device as a wall display"
          />
        </SettingRow>
        <SettingRow title="Calm look" hint="Quieter colours on the Home display. Alerts always stay bright.">
          <Segmented
            label="Calm look"
            value={p.wall.ambient}
            onChange={(v) => p.setWall({ ambient: v as 'off' | 'idle' | 'always' })}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'idle', label: 'When idle' },
              { value: 'always', label: 'Always' },
            ]}
          />
        </SettingRow>
        <SettingRow title="Return to Home display" hint="After this long untouched, go back to the Home display. It only changes the screen — it never turns anything on or off.">
          <Segmented
            label="Return to Home display after"
            value={String(p.wall.idleMinutes)}
            onChange={(v) => p.setWall({ idleMinutes: Number(v) })}
            options={[
              { value: '0', label: 'Never' },
              { value: '1', label: '1 min' },
              { value: '2', label: '2 min' },
              { value: '5', label: '5 min' },
              { value: '10', label: '10 min' },
            ]}
          />
        </SettingRow>
        <SettingRow title="Dim at night" hint="Between these times the wall display switches to the dark theme and lowers its brightness. Alerts stay bright.">
          <Toggle checked={p.wall.dimAtNight} onChange={(v) => p.setWall({ dimAtNight: v })} label="Dim at night" />
          <label className="flex items-center gap-2 text-label text-muted">
            From
            <input
              type="time"
              value={p.wall.dimFrom}
              disabled={!p.wall.dimAtNight}
              onChange={(e) => p.setWall({ dimFrom: e.target.value })}
              className="h-10 rounded-full border border-control bg-surface-2 px-4 text-body text-fg disabled:opacity-40"
            />
          </label>
          <label className="flex items-center gap-2 text-label text-muted">
            Until
            <input
              type="time"
              value={p.wall.dimUntil}
              disabled={!p.wall.dimAtNight}
              onChange={(e) => p.setWall({ dimUntil: e.target.value })}
              className="h-10 rounded-full border border-control bg-surface-2 px-4 text-body text-fg disabled:opacity-40"
            />
          </label>
        </SettingRow>
        <SettingRow title="Quick controls" hint="Show scene buttons on the Home display.">
          <Toggle checked={p.wall.showControls} onChange={(v) => p.setWall({ showControls: v })} label="Show quick controls on wall display" />
        </SettingRow>
      </Section>

      <NotificationSettings s={s} />

      <Section title="Connection" icon={Link2}>
        <KeyValueList
          columns={1}
          items={[
            { k: 'Data source', v: <span className="inline-flex items-center gap-2">{s.source.label} <SampleTag /></span> },
            { k: 'Home Assistant address', v: <span className="text-muted">Not configured (Milestone 2)</span> },
            { k: 'Signed in as', v: <span className="text-muted">Not applicable in the prototype</span> },
            { k: 'Status', v: connected ? 'Connected to sample data' : s.connection.status },
          ]}
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button size="sm" variant="quiet" disabled>
            Sign out
          </Button>
          <span className="text-label text-muted">Available once Home Assistant sign-in is added.</span>
        </div>
        <Note className="mt-4">Sign-in tokens are never displayed here or stored in the dashboard's code. See discovery report §3.1a.</Note>
      </Section>

      <Section title="Integrations" icon={Plug}>
        <ul>
          {s.integrations.map((i) => (
            <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2.5 last:border-b-0">
              <span className="text-body text-fg">{i.name}</span>
              <span className="text-label text-muted">
                {i.support === 'built-in' ? 'Built-in' : 'Community'} · {i.transport} · {i.status.replace('_', ' ')}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-label text-muted">Integrations are added and removed in Home Assistant, not here.</p>
      </Section>

      {proto && (
        <Section title="Prototype tools" icon={FlaskConical} meta={<SampleTag>Prototype only</SampleTag>}>
          <SettingRow title="Simulate command failures" hint="Every command fails, to preview error handling.">
            <Toggle
              checked={p.prototype.simulateFailures}
              label="Simulate command failures"
              onChange={(v) => {
                usePreferences.setState({ prototype: { simulateFailures: v } });
                proto.setSimulatedFailures(v);
              }}
            />
          </SettingRow>
          <SettingRow title="Simulate connection loss" hint="Drops the connection for 8 seconds, then reconnects. Values dim and controls pause.">
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateConnectionLoss(8)}>
              Disconnect for 8 s
            </Button>
          </SettingRow>
          <SettingRow title="Simulate doorbell press" hint="Adds a doorbell event and shows the notification banner.">
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateDoorbellPress('cam-front')}>
              Front Door
            </Button>
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateDoorbellPress('cam-mandoor')}>
              Side Door
            </Button>
          </SettingRow>
          <SettingRow title="Simulate motion" hint="Three motion events a few seconds apart on the Backyard camera. They're grouped into one notification.">
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateMotion('cam-backyard')}>
              Motion burst
            </Button>
          </SettingRow>
          <SettingRow title="Simulate camera problems" hint="The Front Yard camera goes offline for 10 seconds, or the Ring connection drops for 10 seconds.">
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateCameraOffline('cam-frontyard', 10)}>
              Camera offline
            </Button>
            <Button size="sm" variant="quiet" disabled={!connected} onClick={() => proto.simulateIntegrationOutage('ring', 10)}>
              Ring disconnects
            </Button>
          </SettingRow>
          <SettingRow title="Reset sample data" hint="Restores every sample value and preference to its starting state.">
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                proto.reset();
                proto.setSimulatedFailures(false);
                p.reset();
                notify({ tone: 'info', title: 'Sample data reset' });
              }}
            >
              Reset
            </Button>
          </SettingRow>
          <Note className="mt-2">The Screen Porch light is deliberately unreliable (every other command fails) to demonstrate a real-world weak signal.</Note>
        </Section>
      )}

      <Section title="About" icon={Info}>
        <KeyValueList
          columns={1}
          items={[
            { k: 'Version', v: '0.1.0 · Milestone 1 prototype' },
            { k: 'Home', v: config.home.name },
          ]}
        />
      </Section>
    </Stack>
  );
}

/** Which alerts this device shows, and where notifications are delivered. */
function NotificationSettings({ s }: { s: HomeSnapshot }) {
  const prefs = useNotifications((n) => n.prefs);
  const targets = useNotifications((n) => n.targets);
  const setCameraPref = useNotifications((n) => n.setCameraPref);
  const setPrefs = useNotifications((n) => n.setPrefs);
  const planned = floorPlan.cameras.filter((c) => c.planned);
  return (
    <Section title="Notifications" icon={Bell} subtitle="Sample events only. Nothing is sent to phones yet.">
      {s.security.cameras.map((cam) => {
        const p = prefs.cameras[cam.id] ?? { doorbell: true, motion: true };
        return (
          <SettingRow key={cam.id} title={alertName(cam)} hint={cam.kind === 'doorbell' ? 'Doorbell presses are high priority.' : 'Motion only.'}>
            {cam.kind === 'doorbell' && (
              <label className="flex items-center gap-2 text-label text-fg-2">
                Doorbell
                <Toggle checked={p.doorbell} onChange={(v) => setCameraPref(cam.id, 'doorbell', v)} label={`${alertName(cam)} doorbell alerts`} />
              </label>
            )}
            <label className="flex items-center gap-2 text-label text-fg-2">
              Motion
              <Toggle checked={p.motion} onChange={(v) => setCameraPref(cam.id, 'motion', v)} label={`${alertName(cam)} motion alerts`} />
            </label>
          </SettingRow>
        );
      })}
      {planned.map((c) => (
        <SettingRow key={c.cameraId} title={`${c.planned!.name} Camera`} hint="Planned, not installed yet. Alerts will appear here once it's added.">
          <span className="rounded-full border border-dashed border-control px-3 py-1 text-label text-muted">Not installed</span>
        </SettingRow>
      ))}
      <SettingRow title="System alerts" hint="A camera going offline, or losing the connection to Ring.">
        <Toggle checked={prefs.system} onChange={(v) => setPrefs({ system: v })} label="System alerts" />
      </SettingRow>
      <SettingRow title="Group repeated motion" hint="Motion from the same camera within this time becomes one notification. Every event is still recorded.">
        <Segmented
          label="Group repeated motion"
          value={String(prefs.motionCooldownMin)}
          onChange={(v) => setPrefs({ motionCooldownMin: Number(v) })}
          options={[
            { value: '1', label: '1 min' },
            { value: '3', label: '3 min' },
            { value: '5', label: '5 min' },
            { value: '10', label: '10 min' },
          ]}
        />
      </SettingRow>
      <SettingRow title="Banners on this screen" hint="A small banner at the edge of the screen, never full screen. The bell always shows the full history.">
        <Segmented
          label="Banners on this screen"
          value={prefs.banners}
          onChange={(v) => setPrefs({ banners: v as 'doorbell' | 'all' | 'none' })}
          options={[
            { value: 'doorbell', label: 'Doorbell only' },
            { value: 'all', label: 'Everything' },
            { value: 'none', label: 'None' },
          ]}
        />
      </SettingRow>
      <div className="mt-2">
        <p className="mb-2 text-label font-medium text-muted">Where notifications go</p>
        <ul className="divide-y divide-rule rounded-[16px] border border-rule">
          {targets.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="block text-body text-fg">{t.name}</span>
                <span className="block text-label text-muted">{t.channel === 'push' ? 'Phone notification (needs the Home Assistant Companion app)' : 'Inside Zwiers Home while it is open'}</span>
              </span>
              <span className={t.ready ? 'rounded-full bg-positive-soft px-3 py-1 text-label text-fg' : 'rounded-full border border-dashed border-control px-3 py-1 text-label text-muted'}>
                {t.ready ? 'Active' : t.channel === 'push' ? 'Not set up yet' : 'Not installed yet'}
              </span>
            </li>
          ))}
        </ul>
        <Note className="mt-3">Your Ring app notifications stay on. Zwiers Home will only replace them after its own alerts have been tested on your phones.</Note>
      </div>
    </Section>
  );
}
