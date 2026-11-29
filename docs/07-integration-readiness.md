# Integration readiness

_Prepared 28 Nov 2026 for the Home Assistant Green + Connect ZWA-2 arriving **14 Dec 2026**. Nothing here has been connected._

## 1. How the dashboard will talk to Home Assistant
The app already reads everything through one `DataSource` interface (`src/data/source.ts`). Today that's `SampleDataSource`; Milestone 2 adds a `HomeAssistantSource` behind the same interface. The screens don't change.

| Concern | Plan |
|---|---|
| **Sign-in** | Home Assistant's own login (OAuth2 authorisation-code flow against the Green). The browser keeps a short-lived access token (~30 min) and a refresh token. No token is ever in the source code or the public build. Each device signs in separately; the wall iPad gets its own Home Assistant user. |
| **Where it runs** | Served from the Green on the home network. The public site (home.johnzwiers.com) stays a demo with no route to the house. Remote access is a later, separate decision: Home Assistant's own options or a secure tunnel, approved first. |
| **Live state** | One WebSocket: `subscribe_entities` for state, plus the area, device and entity registries at start-up. |
| **Mapping** | By **Home Assistant Area**: each room on the map is an Area ID, so a light assigned to "Living Room" appears there automatically. A small mapping file covers anything that isn't room-based (thermostat zones, pool bodies, Gemstone controller). |
| **Commands** | The existing command types (`light.set`, `fan.set`, `climate.setSetpoints`, `exterior.design`…) map to Home Assistant service calls. `validateCommand` keeps running first, so the safety limits stay in force. |
| **Availability** | Home Assistant's `unavailable` / `unknown` → the app's "Unavailable" (dashed). A device reported offline by its integration → "Offline" (amber). Switched off → "Off" (hollow). These stay three distinct states. |
| **Freshness** | Each device type already has a "stale after" time. A reading older than that is shown as "Last known · time". |
| **Reconnection** | On drop: banner, dimmed values marked "last known", controls paused. On reconnect, re-fetch the full state, then resume the subscription. Already modelled with Settings → Prototype tools → Disconnect. |
| **Command pacing** | Some controllers (Gemstone, Carrier cloud) need time between commands. The pending state is already shown; a per-device queue keeps only the latest value while one is in flight (as the thermostat dial already does). |

## 2. Device-by-device plan and capability matrix
Legend:
- ✅ Documented by the integration.
- 🧪 In the prototype on sample data.
- ❓ Not yet verified on the real hardware.
- 🛠 Needs extra integration work, or isn't available.

### Lights and fans (SmartThings now; Z-Wave via the ZWA-2 later)
| Capability | Status |
|---|---|
| On/off, dimming (all 12 lights) | 🧪, ❓ dimming per light confirmed by you |
| Master Bedroom fan: Low/Medium/High | 🧪, Honeywell Z-Wave fan control confirmed |
| Upstairs Fan speeds | 🧪 on/off only, ❓ speeds unknown |
| Living Room dimmer, Master fan control (Honeywell Z-Wave) | Move to the ZWA-2 one at a time, with approval (see `05-setup-green-and-zwa2.md`) |
| The other 10 switches | ❓ protocol unknown. Use the SmartThings cloud integration until each is identified |

### Climate (Carrier: 2 thermostats, 3 zones)
| Capability | Status |
|---|---|
| Zone temperature, humidity, mode, heat/cool targets, Auto "keep" range | 🧪, ❓ via the community `ha_carrier` (cloud) |
| Fan mode, comfort presets, resume schedule | 🧪, ❓ |
| Equipment readings (filter, airflow, blower, stage) | 🧪 sample only, 🛠 depends on what the integration exposes |
| Which thermostat runs which zones | West Wing (garage side): downstairs + upstairs, one heat-pump system. East Wing: downstairs. ❓ please confirm (see the note in PROJECT_STATUS) |

### Pool & Spa (Hayward OmniLogic)
| Capability | Status |
|---|---|
| Water temps, heaters, pumps, chlorinator, spa mode, lights | 🧪, ❓ equipment list and pump type not provided |
| Local vs cloud integration | ❓ decide after seeing the controller model and firmware |

### Security (Ring)
| Capability | Status |
|---|---|
| Doorbell presses and motion events, device health | ✅ official Ring integration, ❓ on your account |
| Live view | ✅ (no two-way audio), ❓ to test |
| Recorded clips | 🛠 need a Ring Protect subscription, which conflicts with "no subscriptions". The app never promises recordings |
| Camera previews | 🧪 sample photos (private build) and line drawings (public); always labelled "Sample photo, not live" |

### Exterior lights (Gemstone Lights Hub2: firmware 1.1.5, driver 1.2.1, Wi-Fi 3.3.9)
Integration: [xagon0/ha-gemstone-lights](https://github.com/xagon0/ha-gemstone-lights), v1.8.2. It's local-first and verified on Hub2 firmware 1.1.5 (yours). It needs Home Assistant 2026.9.1 or later, and "Allow Local Commands" switched on in the Gemstone app (an unauthenticated LAN service), or account import. Not affiliated with Gemstone, and it uses undocumented interfaces.

| Capability | Integration | Prototype |
|---|---|---|
| Main power | ✅ light entity | 🧪 |
| Colour (RGB) | ✅ | 🧪 presets + custom |
| Brightness | ✅ (separate from colour over LAN) | 🧪 |
| Effects | ✅ **29** built-in effects | 🧪 6 shown, labelled "a sample of 6" |
| Animation speed | ✅ speed slider | 🧪 |
| Individual zones | ✅ zone lights with colour and effect; names come from the Gemstone app automatically | 🧪 3 sample zones, labelled sample ❓ real Zone Manager setup not provided |
| Saved designs / patterns | ✅ design and pattern selects; official library (~1,700 patterns) | 🧪 16 sample designs |
| Favourites | 🛠 not in the integration | 🧪 kept by Zwiers Home itself |
| Recently used | 🛠 not in the integration | 🧪 kept by Zwiers Home itself |
| Timers | 🛠 native timers not supported (Home Assistant blueprints for schedules instead) | 🧪 shown read-only, "set in the Gemstone app" |
| Autopilot | 🛠 not mentioned | 🧪 shown read-only, "set in the Gemstone app" |
| Music mode | 🛠 unimplemented | not shown |
| Update timing | Polls every 30 s and after commands; spaces rapid commands (1–2 s) | Pending states shown; "can take a second or two" note |

## 3. Information still needed
- Confirmation of the climate wing names (the latest spec and the latest correction disagree; see PROJECT_STATUS).
- Gemstone Zone Manager: real zone names and pixel ranges, and your saved designs.
- Protocols of the 10 unidentified SmartThings switches; the Upstairs Fan's speeds.
- OmniLogic model, firmware, equipment list and pump type.
- Ring Protect plan (yes or no).
- The actual pool layout (for the map).

## 4. Prioritised plan for 14 December
1. **You:** set up the Green and ZWA-2 (guide steps 1–2). Save the Z-Wave keys. Create a second Home Assistant user for the wall iPad.
2. **Together:** add the **SmartThings** integration (cloud) first, so everything appears in Home Assistant without re-pairing anything. Assign Areas to match the map.
3. **Me (code only):** build `HomeAssistantSource` against your real instance in read-only mode. Show live states with no commands, and compare them with what you see in each app.
4. **Together, with approval:** enable commands for lights and fans. Then move the two Honeywell Z-Wave devices to the ZWA-2, one at a time.
5. **Gemstone:** you switch on "Allow Local Commands" (or use account import). Add the integration and replace sample zones and designs with the real ones.
6. **Ring** (official integration), then **Carrier** and **OmniLogic**: one at a time, read-only first.
7. Install on the wall iPad (Home Screen app, Auto-Lock Never, optional Guided Access). Then family testing.
