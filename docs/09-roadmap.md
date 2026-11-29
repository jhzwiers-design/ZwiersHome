# Roadmap

| When | Milestone | Status |
|---|---|---|
| Nov 2026 | **M1: Design system and interactive prototype** (sample data, public demo, wall display, camera map, exterior lighting) | Done |
| 28 Nov – 13 Dec | **Pre-integration refinement** (audit, interaction fixes, honest capability labelling, docs) | Done; see `06-refinement-audit.md` |
| 14 Dec | Hardware arrives: Home Assistant Green + Connect ZWA-2 | Waiting |
| From 14 Dec | **M2: Home Assistant data source**, read-only first, then commands one system at a time | Plan in `07-integration-readiness.md` |
| After M2 | **M3: Z-Wave migration** of the two Honeywell devices (with approval), then the remaining switches as they're identified | Not started |
| After M3 | **M4: Wall iPad install** and family testing (Home Screen app, Auto-Lock Never, optional Guided Access) | Not started |
| Spring 2027 | **Showcase:** case study, process book, demo video, AI-use disclosure | Archive kept locally in `process/` |

## Decisions waiting until 14 December or later
- Remote access approach (none, Home Assistant's own options, or a secure tunnel).
- Gemstone: local commands vs account import.
- Which integrations go live first after SmartThings (suggested: Ring, then Gemstone, then Carrier, then OmniLogic).
- Ring Protect: keep "live view only" (no subscription) or not.
