# Notifications: architecture and Home Assistant plan

_Prepared 28 Nov 2026. **Simulated only:** no real notifications are sent and Ring isn't connected. The Ring app keeps sending its own alerts until Zwiers Home's are tested._

## 1. How it works

```
Data source (sample today, Home Assistant later)
   │  snapshot changes
   ▼
notifyFromSnapshots()          src/notifications/store.ts
   │  HomeEvent { id, kind, sourceId, sourceName, at }
   ▼
ingest()                       src/notifications/engine.ts  (pure, unit-tested)
   │  preferences · grouping · delivery status per target
   ▼
Notification history  ──►  bell badge, notification center, banner on this screen
```

- **Event kinds:** `ding` (doorbell), `motion`, `camera_offline` / `camera_online`, `integration_down` / `integration_up`.
- **Categories and priorities:**
  - Doorbell → **high** (banner by default).
  - Motion → **normal**.
  - Camera / connection problems → **system** (amber, with a warning icon).
- **Names:** every alert names the device: Front Door Doorbell, Side Door Doorbell, Front Yard Camera, Backyard Camera. The Pool House Camera is listed in Settings as "Not installed".
- **Nothing is dropped silently:**
  - A muted category is still recorded (marked "Muted", no badge, no banner).
  - Continuous motion from one camera within the grouping window (1/3/5/10 min, default 3) folds into the previous alert ("Motion detected · 3 times"), and every event id is kept.
  - A quick double doorbell press (15 s) folds too.
- **Two times per alert:** when it **happened** (`eventAt`) and when it was **shown** (`deliveredAt`). A gap over a minute is marked "Arrived late".
- **Delivery status per device:**
  - **Shown:** delivered.
  - **Shown late:** delayed.
  - **Not available:** device registered but not reachable, or not installed.
  - **Not set up yet:** push needs the Companion app.
  - **Muted.**
- **No home control in notifications.** The only actions are "View camera" and "Mark read". If an actionable notification ever offers something consequential (unlocking, turning things off), it must open a confirmation screen in the app first. It never acts straight from the notification.

## 2. Where notifications appear
| Device | Channel | Today |
|---|---|---|
| Any open Zwiers Home screen | **In-app:** bell, history, small banner | Working (sample events) |
| Kitchen iPad (wall display) | In-app; banner at the top edge, never full screen. Tapping an alert expands it in place, and "View camera" is one more tap | Working in the prototype; the iPad isn't installed yet |
| iPhone(s) | **Native push** via the Home Assistant Companion app | Not set up (needs Home Assistant) |

Browser notifications alone are **not** relied on: an iPad or iPhone browser can't deliver reliably in the background. Native push comes from the Companion app.

The wall display never sends a command or changes the home when an alert arrives. It only updates the badge and shows a banner.

## 3. Prototype rules
- History is rebuilt from the sample events each time the page loads (24 h, items older than 30 min count as read). Preferences persist on each device.
- Settings → Prototype tools can simulate:
  - a Front Door or Side Door doorbell press
  - a motion burst (Backyard)
  - a camera going offline (Front Yard, 10 s)
  - Ring disconnecting (10 s)
- Previews are labelled "Sample photo"/"Illustration". No live clip or recording is promised.

## 4. Home Assistant mapping (to verify on the hardware)
| Zwiers Home | Home Assistant source (expected) | Verify |
|---|---|---|
| `ding` | Ring integration **event entity** for each doorbell (event type "ding") | Entity names, latency |
| `motion` | Ring event entity (event type "motion") for each camera and doorbell | Whether Spotlight Cam (2nd Gen) motion arrives, how often, and with what latency |
| `camera_offline` / `camera_online` | Each Ring device's availability (`unavailable` state) | How quickly offline is detected |
| `integration_down` / `up` | Ring config entry state (e.g. needs re-auth after a password change) | How it surfaces |
| Thumbnail | Camera snapshot or "last recording" entity | **Recordings need Ring Protect** (no subscriptions); snapshots may not be available without it |
| Native push | `notify.mobile_app_<device>` service from the Companion app (one per registered iPhone/iPad) | Each family phone must install the Companion app and sign in |
| Push priority | iOS `interruption-level: time-sensitive` for the doorbell; normal for motion | Behaviour with Focus modes |
| Tap → camera | Notification `url` opening Zwiers Home at `#/security?camera=…` | Works when Zwiers Home is served from the Green |
| Actions | Companion app actionable notifications → `mobile_app_notification_action` event | Only "View camera"; never home control without in-app confirmation |

The `HomeAssistantSource` will produce the same `HomeEvent`s, so the engine, history, preferences and screens stay unchanged. Push sending would be a Home Assistant automation (or the dashboard calling `notify.*`) that uses the same grouping rules, so phones aren't flooded.

## 5. Needs live hardware to verify
- [ ] Ring event entities exist for all 4 devices, with the expected names and event types.
- [ ] Motion frequency and latency per camera, to tune the grouping window.
- [ ] Doorbell-press latency end to end (Ring → Home Assistant → iPhone push).
- [ ] Whether snapshots or thumbnails are available without Ring Protect.
- [ ] Companion app registration on each iPhone, and whether the kitchen iPad gets push or in-app only.
- [ ] Time-sensitive delivery under Focus / Do Not Disturb.
- [ ] Behaviour when Ring needs re-authentication (system alert wording).
- [ ] Turning off Ring app notifications only after a full week of parallel testing (your decision).
