# Pre-integration refinement: audit and checklist

_Audit date 28 Nov 2026, before the Home Assistant Green arrives (14 Dec 2026)._

## How the audit was done
- **Automated pass:** a script drove headless Chrome across 9 screens × 3 sizes (iPhone 390 × 844, 11" iPad landscape 1180 × 820, desktop 1440 × 1000) × light and dark (54 runs). On each run it checked:
  - unlabelled controls
  - touch targets under 44 px
  - images without alt text
  - sideways scrolling
  - wall-display vertical scroll
  - console errors
- **Manual review:** every screen, the shared components, the command pipeline, the sample data, the public/private build split and the docs.

**Automated result:** 0 unlabelled controls, 0 images without alt, 0 sideways scrolling, no wall-display scroll, 0 console errors. All findings were touch-target sizes (listed in P2).

## Prioritised checklist

### P1: behaviour that could surprise the family
| # | Finding | Fix |
|---|---|---|
| 1 | **Thermostat dial jumps:** tapping anywhere on the ring moved the target there, and the whole dial blocked page scrolling on touch. A scrolling thumb could change the temperature. | Only the handle starts a drag (with a generous grab zone). The ring no longer jumps, and the page scrolls normally over the dial. Keyboard and the −/+ buttons are unchanged. |
| 2 | **"All Off" is ambiguous:** it turns off every light *and* the Upstairs Fan, but not the Master fan or the exterior lights. | Rename and separate: **Lights Off** (interior lights + Upstairs Fan; Master fan untouched), **Goodnight** (existing), **Whole Home Off** (interior lights, Upstairs Fan and exterior lights; Master fan untouched). Each description says exactly what it does. |
| 3 | **Gemstone controls imply capabilities the integration doesn't have:** timers and Autopilot are app-only, only 6 sample effects are shown (the hub has 29), and zones and designs are samples. | Keep the controls, but mark each one honestly in the app ("Set in the Gemstone app", "Sample") and keep a capability matrix (see [07-integration-readiness.md](07-integration-readiness.md)). |
| 4 | **Climate hides which zones share equipment:** three zone cards look like three independent systems. | Group the zones by physical thermostat ("West Wing thermostat · heat pump · 2 zones"), and explain Auto in plain words ("Heats below 68°, cools above 72°"). |

### P2: polish and consistency
| # | Finding | Fix |
|---|---|---|
| 5 | **Touch targets under 44 px:** switches (48 × 28), the map layer/view buttons (36 high), pool steppers (36), theme buttons (32–36 visual). | Add an invisible 44 px hit area to switches; make the map buttons and steppers 44 px. |
| 6 | **Phone tab bar:** the selected pill slides, but it's a faint 8 % tint and easy to miss. | Stronger tint with a soft ring; same spring motion. |
| 7 | **Wall display:** the lights tile ignores the exterior lights. | Show "Outside: Thanksgiving" (or off) on the lights tile. |
| 8 | **Pool & Spa:** sample equipment names and pump models read as fact. | One clear "sample equipment" note, plus a "Sample" tag in device details. |
| 9 | **Exterior:** the Gemstone controller is slow to accept rapid commands (the integration spaces them out). | Pending states already cover this. Add a note on the Exterior page that changes can take a second or two. |

### P3: technical
| # | Finding | Fix |
|---|---|---|
| 10 | **One 560 kB JavaScript bundle:** every screen loads up front. | Lazy-load screens (code split per page). |
| 11 | **Repository history contains household details** (family names in sample data, the traced floor plan, and the "made by john" files from one push). The repository is private and nothing private reaches the public site. | Document it. Rewriting history needs the owner's approval. |
| 12 | **Integration readiness** is spread across docs. | One readiness doc: the Home Assistant data-source plan, entity mapping, the capability matrix and what to confirm on 14 Dec. |

### Already good (left alone)
- Light and dark tokens, contrast and the red-for-interactive rule.
- Page transitions, sliding navigation, dialogs, toasts, reduced motion.
- Command pipeline states (idle → pending → success / failure, offline / last known).
- Wall layout: no scroll in either orientation, night dark theme, the idle timer never sends commands.
- Public build: generic names, demo map, no photos.
