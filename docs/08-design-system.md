# Zwiers Home design system

The rules every screen follows. The tokens live in `dashboard/src/styles/tokens.css` (colours, map, video) and `index.css` (type, motion, utilities). Components never use raw colour values.

## Principles
- **Red means "you can touch this".** Crimson `#A71930` in light mode, electric red `#FF303B` in dark mode, used only for interactive and selected things. Everything else is neutral.
- **Status by shape and words, never colour alone.**
  - **On:** filled dot.
  - **Off:** hollow ring.
  - **Offline:** amber, with a warning icon and the word "Offline".
  - **Unavailable:** dashed ring with "Unavailable".
  - **Last known:** greyed value with "Last known · time".
- **Category colours are identity, not controls.** Lighting gold, climate coral, pool sky, spa teal, security violet appear on icons and faint tints only.
- **Plain language.** No integration jargon in everyday screens. The technical detail lives in Devices and Settings.
- **Honest data.** Anything that's sample or unverified says so ("Sample", "Sample photo, not live", "Set in the Gemstone app").

## Type
- The Apple system font (SF Pro) on Apple devices, Inter elsewhere. Tabular figures for numbers.
- **Scale:** display (wall clock), h1 40 px, h2 24 px, group headings 19 px, lead 17 px, body 15 px, label 13 px, micro 11 px.
- **Weights:** 600 for titles and names, 500 for controls, 300 for large temperatures.

## Shape and space
- **Radii:** tiles 20 px, dialogs 22 px, cards inside tiles 14–18 px, pills fully round.
- **Spacing:** 4 px base; tiles pad 20–24 px; gaps of 16 px on phones, 20 px from tablet up.
- **Nesting:** at most one level of card inside a tile, with no borders on borders.

## Controls
| Control | Rule |
|---|---|
| Buttons | Primary = red fill; quiet = outline; icon buttons ≥ 44 px tap area (visual can be smaller via the `hit-44` utility) |
| Switches | 48 × 28 visual with a 44 px tap area; red when on, filled grey track with a white knob when off (light mode) |
| Segmented / tabs | A sliding pill marks the selection; red for primary choices (Interior / Exterior, filters) and fg-on-bg for view toggles (3D / 2D, Lights / Cameras) |
| Sliders | Red fill and a round thumb; muted when the device is off; snap back if the command fails |
| Thermostat dial | Handle-only drag, keyboard slider, −/+ buttons; target = red arc + big number, room temperature = small tick |
| Dialogs | Only for consequential actions. They say what will happen, then Confirm/Cancel |
| Toasts | Success = green tick; failure = "That didn't work: nothing changed" plus a plain reason |

## Motion
- **Tokens:**
  - `--dur` 200 ms (controls)
  - `--dur-page` 240 ms (pages)
  - `--ease-out` for movement
  - `--ease-spring` (a slight overshoot) for selections
- **Used for:**
  - The sliding navigation indicators (side pill, phone tab bar, wall dock, Interior / Exterior switch).
  - Page cross-fades.
  - Dialogs scaling in.
  - Toasts sliding.
  - Success ticks.
  - The dial following the finger.
  - Exterior light previews (CSS-only animation).
- **Never:** constant decorative motion, large bounces, or animating layout on every update.
- **`prefers-reduced-motion`:** all of the above becomes instant or static.

## Map
The map has its own tokens (`--map-*`) for floor, room, walls, labels, the lit glow (warm amber) and cameras (violet). It has two layers:
- **Lights:** rooms glow when lit.
- **Cameras:** rooms are neutral, cones show coverage, names are shown, a pulse marks motion in the last hour, and planned cameras are dashed.

## Themes
Light and dark are both first-class and remembered per device. The wall display switches to dark during night hours.

## Accessibility targets
- WCAG 2.2 AA: text ≥ 4.5:1, non-text ≥ 3:1, targets ≥ 24 px (primary controls ≥ 44 px).
- Every control has a name.
- Visible focus rings.
- A skip link.
- Focus moves to the page on navigation.
- An automated check runs across 9 screens × 3 sizes × 2 themes (see `docs/06-refinement-audit.md`).
