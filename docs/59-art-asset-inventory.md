# Complete Art Asset Inventory & Gap Closure Ledger — Bells of the Black Chrysanthemum

**Generated:** 2026-12-30  
**Machine-readable ledger:** [`assets/art/art-inventory.json`](../assets/art/art-inventory.json)  
**Generator:** [`game/tools/generate-art-inventory.py`](../game/tools/generate-art-inventory.py)

## 1. Executive Summary

- **Source / production / review suites (`assets/`):** **52 suites**, **1060 files** (728 image/video assets), **462.18 MB**.
- **Shipped browser runtime suites (`game/assets/`):** **43 suites**, **638 files** (555 image assets), **155.71 MB**.
- **Default pixel-art runtime coverage:** **100% complete** across all 7 playable party members (`party-field-suite-v3`), 32 combat enemy/summon templates (`enemy-field-suite-v3`), 10 canonical roaming bosses (`boss-field-suite-v1`, 120 unique 64×80 frames), 20 civilian & named story NPC roles (`npc-field-suite-v2`, 240 unique 64×80 frames), 16 boss & named NPC pixel portraits (`boss-npc-portraits-v1`), **48×48 Imperial Pixel Tileset Suite v2** (`world-tileset-suite-v2`, `field-prop-suite-v2` 216 frames, `field-terrain-suite-v2` 19 overlays — 9× pixel density over legacy v1), 26 live items, 6 statuses, 9 delivery/essence VFX, 28 side-view objective kinds, 20 action battle stages, 19 tactical battle boards, 20 scene panoramas (60/60 beats), 48 normalized 20×12 2D top-down maps in the interactive Campaign Atlas (`game/overworld.html`), and 3 route maps.
- **HD painted 6-pose runtime coverage (`game/assets/art/hd-painted-v1/manifest.json`):** **19 actors committed in Git** — **7/7 playable party members** (`ren`, `aya`, `lise`/Nikola, `mateus`, `genta`, `kiku`, `miyo`), **10/10 canonical bosses** (the 7 named bosses + `mateus` + `tithe-hound` + 3-phase `kurozane`), and **3 core Chapter 1–2 enemies** (`cinder-hound`, `bell-moth`, `tithe-enforcer`), plus 62-character Gothic SVG cel motion rigs (`svg-cel-suite-v1`) and recovered July illustrations (`july-illustrations-v1`).

## 2. Gaps Closed in Recent Passes (2026-12-09 – 2026-12-30)

| Gap ID | Deliverable | Location | Verification |
| --- | --- | --- | --- |
| `ART-001`–`ART-004` | P0 art-direction reference plates (palette/WCAG/CVD, materials/rain, UI/VFX/icon grammar, 7-party/8-family/10-boss silhouette board) | [`assets/art/art-direction-sheets-v1/`](../assets/art/art-direction-sheets-v1/manifest.json) | Deterministic builder `--check` byte-identical (4 plates) |
| `ILL-001`–`ILL-012` | All 12 journal/ledger spot illustrations + 4×3 contact sheet | [`assets/art/journal-illustrations-v1/`](../assets/art/journal-illustrations-v1/manifest.json) | 12× 768×512 PNGs + contact sheet + SHA-256 manifest |
| Remaining Boss HD VFX (4/4) | `tithe-hound`, `mateus`, `captain-kaji`, `kurozane` 12-frame windup/active RGBA strips + SVG sources + contact sheet (completes 10/10 canonical boss VFX alongside `hd-boss-vfx-v1`) | [`assets/art/hd-boss-vfx-remaining-v1/`](../assets/art/hd-boss-vfx-remaining-v1/manifest.json) | Deterministic builder `--check` byte-identical (8 strips / 96 unique 256×256 frames) |
| Merged PR Art & Motion Suites | PR #1 Voice Lab, PR #2 July recovered illustrations (`july-illustrations-v1`), PR #3 62-character Gothic SVG motion rigs (`svg-cel-suite-v1`), PR #4 HD motion gate, PR #18 perceptual boss motion audit, PR #32 late-boss coaching smoke | [`game/assets/art/july-illustrations-v1/`](../game/assets/art/july-illustrations-v1/) & [`game/assets/art/svg-cel-suite-v1/`](../game/assets/art/svg-cel-suite-v1/) | `jrpg-verifiers-v2` at **30/32 verified** (`0` optional-missing) |
| 12 Missing HD Painted Runtime Sheets | Nano Banana 6-pose painted sheets packed (`2304×384` RGBA) for all 7 party members (`ren`, `aya`, `lise`, `mateus`, `genta`, `kiku`, `miyo`), `tithe-hound`, 3-phase `kurozane`, and 3 core enemies (`cinder-hound`, `bell-moth`, `tithe-enforcer`) + review originals | [`game/assets/art/hd-painted-v1/manifest.json`](../game/assets/art/hd-painted-v1/manifest.json) & [`assets/art/hd-painted-cast-review-v1/`](../assets/art/hd-painted-cast-review-v1/) | Valley-split matte packer (`game/tools/pack-hd-painted-sheets.py`), visual check + SHA-256 manifest tests |
| `presentation.video-teaser` (v2 HD) | Rebuilt 24-second 1280×720 H.264/AAC internal visual teaser featuring HD painted party/boss/enemy sheets, 12-frame RGBA boss VFX, pixel-art action stages, July world art, and journal plates (zero blocky fallback sprites) | [`assets/production/jrpg-internal-teaser.mp4`](../assets/production/jrpg-internal-teaser.mp4) & [`docs/60-internal-teaser-shot-list.md`](60-internal-teaser-shot-list.md) | Frame-by-frame visual check + `jrpg-verifiers-v2` verified |
| Top-Down Overworld Sprite & Portrait Suites + 48-Map Campaign Atlas | Bespoke PlayStation-density 4-direction `64×80` top-down atlases for all **10 bosses** (`boss-field-suite-v1`, 120 frames) and **20 civilian/named NPC roles** (`npc-field-suite-v2`, 240 frames), **16 boss/NPC pixel portraits** (`boss-npc-portraits-v1`), unified 48-map `20×12` overworld & interactive Campaign Atlas (`game/overworld.html`) with 66 sequential/branching edges, 12 Storyworld hearings, and 23 roaming-to-side-scrolling HD combat spawns | [`game/assets/art/boss-field-suite-v1/`](../game/assets/art/boss-field-suite-v1/manifest.json), [`game/assets/art/npc-field-suite-v2/`](../game/assets/art/npc-field-suite-v2/manifest.json), [`game/assets/art/boss-npc-portraits-v1/`](../game/assets/art/boss-npc-portraits-v1/manifest.json) & [`docs/61-topdown-maps-and-campaign-atlas.md`](61-topdown-maps-and-campaign-atlas.md) | Automated atlas/topology/runtime tests (`9/9 PASS`) + live browser playtest (`0` console/network errors) |
| Imperial 48×48 Pixel Tileset Suite v2 (Suikoden II × Chrono Trigger) | Upgraded all **8 regional themes** (`768×384`), all **216 architectural buildings & props** (`768×1248`, including 8 bespoke regional landmarks), and all **19 terrain overlays** (`240×192`) to native `48×48` 32-bit pixel art (`9×` density) with 2D illumination equalization, seamless toroidal welding, directional architectural shadows, warm shoji/lantern bounce light, and gilded Edo `GATE` portals | [`game/assets/art/world-tileset-suite-v2/`](../game/assets/art/world-tileset-suite-v2/manifest.json), [`game/assets/art/field-prop-suite-v2/`](../game/assets/art/field-prop-suite-v2/manifest.json), [`game/assets/art/field-terrain-suite-v2/`](../game/assets/art/field-terrain-suite-v2/manifest.json) & [`game/imperial-tileset-v2.mjs`](../game/imperial-tileset-v2.mjs) | `imperial-tileset-v2.test.mjs` + all legacy v1 regression suites (`95/95 PASS`) + live multi-biome Chromium QA (`0` errors) |

## 3. Roster Keystone 62-Identity Coverage Matrix

| Kind | Identities | Pixel Baseline | Painted HD in Git | Painted HD in External ZIP | Source-Derived / NPC Motion in Git | Visual Approval Pending |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `party` | 7 | 7/7 | 0 | 7 | 0 | 7 |
| `regular-enemy` | 28 | 28/28 | 0 | 12 | 16 | 28 |
| `kurozane-form` | 4 | 4/4 | 0 | 4 | 0 | 4 |
| `named-boss` | 7 | 7/7 | 7 | 0 | 0 | 7 |
| `npc` | 16 | 16/16 | 0 | 0 | 16 | 16 |

> **Honest remaining post-Alpha art gates (not generated placeholders):**
> 1. **Additional regular enemy HD painted sets:** All 7 playable party members, all 10 canonical bosses (including 3-phase `kurozane`), and 3 core Chapter 1–2 enemies (`cinder-hound`, `bell-moth`, `tithe-enforcer`) now have committed `2304×384` HD painted runtime sheets in `game/assets/art/hd-painted-v1/sheets/`. Remaining mid/late-game regular enemy variants currently fall back to `svg-cel-suite-v1` and pixel animations.
> 2. **Premium hand-painted civilian NPCs:** All 16 civilian roles have shipped pixel sprites + 96 pixel-derived WebP motion strips in Git (`npc-motion-v1`) + SVG cel rigs (`svg-cel-suite-v1`), while hand-painted HD NPC portraits/bodies remain post-Alpha.
> 3. **Human visual & cultural sign-off:** Manual visual approval (`visualApproval`), external historical/cultural review (`docs/24-external-cultural-review-packet.md`), matte/halo cleanup on provisional boss candidates, and reduced-horror Kurohana fixture variants remain human review gates.

## 4. Shipped Browser Runtime Suites (`game/assets/`)

| Suite | Files | Media | Size (MB) | Formats | Sample Dimensions |
| --- | ---: | ---: | ---: | --- | --- |
| `game/assets/art/action-objective-suite-v1` | 1 | 1 | 0.03 | .png:1 | action-objective-atlas-v1.png (320x2240) |
| `game/assets/art/action-stage-backdrop-suite-v1` | 21 | 21 | 0.12 | .png:21 | action-stage-surface-tiles.png (96x320); c1-flooded-cedars.png (480x270) |
| `game/assets/art/battle-vfx-suite` | 1 | 1 | 0.00 | .png:1 | battle-vfx-suite-atlas.png (384x576) |
| `game/assets/art/boss-animation-suite-v2` | 20 | 10 | 3.11 | .json:10, .png:10 | bell-warden-chiyo.png (4091x607); captain-kaji.png (4091x479) |
| `game/assets/art/boss-combat-suite` | 1 | 1 | 0.05 | .png:1 | boss-combat-atlas.png (784x1280) |
| `game/assets/art/boss-field-suite-v1` | 2 | 1 | 0.29 | .json:1, .png:1 | boss-field-atlas-v1.png (768x800) |
| `game/assets/art/boss-npc-portraits-v1` | 2 | 1 | 0.11 | .json:1, .png:1 | boss-npc-portraits-v1.png (512x128) |
| `game/assets/art/combat-character-field-animation-v1` | 1 | 1 | 0.36 | .png:1 | combat-character-field-animation-atlas-v1.png (960x1536) |
| `game/assets/art/edo-route-map-v1` | 2 | 2 | 0.01 | .png:2 | edo-route-icon-atlas-v1.png (128x16); edo-route-map-base-v1.png (320x180) |
| `game/assets/art/enemy-combat-animation-runtime-v1` | 1 | 1 | 13.19 | .png:1 | enemy-combat-animation-atlas-v1.png (3840x5280) |
| `game/assets/art/enemy-combat-suite` | 1 | 1 | 0.02 | .png:1 | enemy-combat-atlas.png (448x640) |
| `game/assets/art/enemy-field-suite-v3` | 2 | 2 | 1.71 | .png:2 | enemy-encounter-trigger-atlas-v3.png (960x2560); enemy-field-atlas-v3.png (3040x2560) |
| `game/assets/art/field-prop-suite-v1` | 1 | 1 | 0.04 | .png:1 | field-prop-atlas.png (256x416) |
| `game/assets/art/field-prop-suite-v2` | 2 | 1 | 0.97 | .json:1, .png:1 | imperial-field-props-v2.png (768x1248) |
| `game/assets/art/field-terrain-suite` | 1 | 1 | 0.00 | .png:1 | field-terrain-atlas.png (80x64) |
| `game/assets/art/field-terrain-suite-v2` | 2 | 1 | 0.05 | .json:1, .png:1 | imperial-field-terrain-v2.png (240x192) |
| `game/assets/art/hd-boss-vfx-v1` | 26 | 24 | 5.35 | .json:2, .png:12, .svg:12 | bell-warden-chiyo-active.png (3072x256); bell-warden-chiyo-windup.png (3072x256) |
| `game/assets/art/hd-painted-v1` | 274 | 267 | 100.00 | .json:5, .md:2, .png:35, .webp:232 | active.webp (2304x384); defeat.webp (2304x384) |
| `game/assets/art/item-icon-suite` | 1 | 1 | 0.00 | .png:1 | item-icon-atlas.png (80x96) |
| `game/assets/art/july-illustrations-v1` | 8 | 8 | 9.65 | .png:8 | kurozane-original-v3.png (1536x1024); kurozane-runtime-contact-v1.png (1920x1450) |
| `game/assets/art/kyoto-route-junction-v1` | 2 | 2 | 0.01 | .png:2 | kyoto-route-junction-base-v1.png (320x180); kyoto-route-junction-party-atlas-v1.png (128x24) |
| `game/assets/art/npc-field-suite` | 1 | 1 | 0.01 | .png:1 | npc-field-atlas.png (512x96) |
| `game/assets/art/npc-field-suite-v2` | 2 | 1 | 0.42 | .json:1, .png:1 | npc-field-atlas-v2.png (768x1600) |
| `game/assets/art/npc-motion-v1` | 97 | 96 | 7.47 | .json:1, .webp:96 | idle.webp (1536x384); leave.webp (1536x384) |
| `game/assets/art/party-animation-suite-v2` | 1 | 1 | 0.27 | .png:1 | party-animation-atlas-v2.png (1440x4480) |
| `game/assets/art/party-combat-suite` | 1 | 1 | 0.02 | .png:1 | party-combat-actions.png (480x448) |
| `game/assets/art/party-field-suite` | 1 | 1 | 0.01 | .png:1 | party-field-foundation.png (448x336) |
| `game/assets/art/party-field-suite-v2` | 1 | 1 | 0.03 | .png:1 | party-field-atlas-v2.png (880x392) |
| `game/assets/art/party-field-suite-v3` | 1 | 1 | 0.17 | .png:1 | party-field-atlas-v3.png (2432x560) |
| `game/assets/art/party-portrait-suite` | 1 | 1 | 0.01 | .png:1 | party-portrait-expressions.png (512x448) |
| `game/assets/art/party-portrait-suite-v2` | 1 | 1 | 0.43 | .png:1 | party-portrait-expressions-v2.png (768x672) |
| `game/assets/art/party-roster-suite` | 1 | 1 | 0.03 | .png:1 | party-roster-key-art.png (1440x900) |
| `game/assets/art/regional-battle-stages` | 18 | 18 | 0.07 | .png:18 | c1-flooded-cedars-board-v01.png (384x224); c1-tax-storehouse-board-v01.png (384x224) |
| `game/assets/art/roster-animation-runtime-v1` | 2 | 2 | 0.21 | .png:2 | enemy-encounter-trigger-atlas-v1.png (576x1536); party-combat-animation-atlas-v1.png (1920x448) |
| `game/assets/art/scene-backdrop-suite` | 1 | 1 | 0.02 | .png:1 | scene-backdrop-atlas.png (1600x720) |
| `game/assets/art/southern-japan-route-map-v2` | 2 | 2 | 0.02 | .png:2 | southern-japan-route-icon-atlas-v2.png (240x24); southern-japan-route-map-base-v2.png (480x270) |
| `game/assets/art/status-vfx-suite` | 1 | 1 | 0.00 | .png:1 | status-vfx-atlas.png (96x192) |
| `game/assets/art/svg-cel-suite-v1` | 71 | 69 | 2.12 | .json:2, .svg:69 | — |
| `game/assets/art/takamine-bell-chamber` | 1 | 1 | 0.01 | .png:1 | takamine-bell-chamber-board.png (384x224) |
| `game/assets/art/world-tileset-suite-v1` | 2 | 2 | 0.02 | .png:2 | side-view-regional-tiles-v1.png (512x256); top-down-regional-tiles-v1.png (256x128) |
| `game/assets/art/world-tileset-suite-v2` | 2 | 1 | 0.32 | .json:1, .png:1 | imperial-topdown-tiles-v2.png (768x384) |
| `game/assets/audio` | 55 | 0 | 2.09 | .json:1, .ogg:54 | — |
| `game/assets/production` | 3 | 3 | 6.90 | .png:3 | bells-enemy-bosses-v1.png (1448x1086); bells-party-roster-v1.png (1448x1086) |

## 5. Source, Concept, Production & Review Suites (`assets/`)

| Suite | Files | Media | Size (MB) | Formats | Sample Dimensions |
| --- | ---: | ---: | ---: | --- | --- |
| `assets/art/action-objective-suite-v1` | 7 | 2 | 0.27 | .json:2, .md:1, .png:2, .py:1, .txt:1 | action-objective-atlas-v1.png (320x2240); action-objective-review-sheet-v1.png (1380x2638) |
| `assets/art/action-stage-backdrop-suite-v1` | 26 | 22 | 0.40 | .json:1, .md:1, .png:22, .py:1, .txt:1 | action-stage-backdrop-review-sheet.png (1960x1478); action-stage-surface-tiles.png (96x320) |
| `assets/art/art-direction-sheets-v1` | 6 | 4 | 0.25 | .json:1, .png:4, .py:1 | ART-001-palette-contrast-sheet.png (1280x760); ART-002-material-rain-style-sheet.png (1280x760) |
| `assets/art/battle-vfx-suite` | 5 | 2 | 0.13 | .json:2, .png:2, .py:1 | battle-vfx-suite-atlas.png (384x576); battle-vfx-suite-contact-sheet.png (822x864) |
| `assets/art/boss-animation-suite-v2` | 46 | 27 | 5.81 | .gif:9, .json:11, .md:1, .png:18, .py:7 | bell-warden-chiyo.png (4091x607); captain-kaji.png (4091x479) |
| `assets/art/boss-combat-suite` | 6 | 2 | 0.25 | .json:2, .md:1, .png:2, .py:1 | boss-combat-atlas.png (784x1280); boss-combat-contact-sheet.png (838x1528) |
| `assets/art/combat-character-coverage-v1` | 120 | 113 | 27.08 | .json:3, .md:1, .png:113, .py:2, .txt:1 | combat-character-coverage-contact-sheet-v1.png (2000x1104); ash-wisp-field-four-view-v1.png (192x48) |
| `assets/art/combat-character-field-animation-v1` | 41 | 35 | 2.43 | .gif:1, .json:2, .md:1, .png:34, .py:2, .txt:1 | ash-wisp-field-animation-v1.png (960x48); ashen-banner-guard-field-animation-v1.png (960x48) |
| `assets/art/concepts` | 45 | 39 | 46.62 | .gif:15, .json:5, .png:24, .py:1 | ash-furnace-all-actions-v1.gif (256x256); ash-furnace-animation-sheet-v1.png (1536x1024) |
| `assets/art/edo-route-map-v1` | 11 | 4 | 0.06 | .json:3, .md:1, .png:4, .py:2, .txt:1 | edo-route-icon-atlas-v1.png (128x16); edo-route-map-all-routes-v1.png (320x180) |
| `assets/art/enemy-animation-suite-v2` | 55 | 49 | 47.31 | .gif:12, .json:2, .md:1, .png:37, .py:1, .txt:1, <none>:1 | ash-wisp-all-actions-v2.gif (320x320); ash-wisp-atlas-v2.png (960x640) |
| `assets/art/enemy-animation-suite-v3` | 70 | 65 | 62.99 | .gif:16, .json:2, .md:1, .png:49, .py:1, .txt:1 | black-chrysanthemum-nest-woman-all-actions-v3.gif (320x320); black-chrysanthemum-nest-woman-atlas-v3.png (960x640) |
| `assets/art/enemy-animation-suite-v4` | 16 | 11 | 1.04 | .json:2, .md:1, .png:11, .py:1, .txt:1 | blood-ward-east-atlas-v4.png (960x640); blood-ward-east-review-3x-v4.png (2880x2022) |
| `assets/art/enemy-combat-animation-runtime-v1` | 5 | 1 | 13.22 | .json:1, .md:1, .png:1, .py:1, .txt:1 | enemy-combat-animation-atlas-v1.png (3840x5280) |
| `assets/art/enemy-combat-suite` | 6 | 2 | 0.21 | .json:2, .md:1, .png:2, .py:1 | enemy-combat-atlas.png (448x640); enemy-combat-contact-sheet.png (968x1500) |
| `assets/art/enemy-field-suite-v3` | 10 | 5 | 8.81 | .gif:2, .json:2, .md:1, .png:3, .py:1, .txt:1 | enemy-encounter-trigger-atlas-v3.png (960x2560); enemy-encounter-trigger-preview-v3.gif (1280x640) |
| `assets/art/field-prop-suite-v1` | 8 | 2 | 0.41 | .json:2, .md:1, .png:2, .py:2, .txt:1 | field-prop-atlas.png (256x416); field-prop-contact-sheet.png (1180x3252) |
| `assets/art/field-terrain-suite` | 6 | 2 | 0.03 | .json:2, .md:1, .png:2, .py:1 | field-terrain-atlas.png (80x64); field-terrain-contact-sheet.png (552x518) |
| `assets/art/hd-boss-binary-import-v1` | 28 | 0 | 34.93 | .bin:26, .json:1, .md:1 | — |
| `assets/art/hd-boss-binary-import-v2` | 32 | 0 | 41.90 | .bin:31, .json:1 | — |
| `assets/art/hd-boss-vfx-remaining-v1` | 19 | 17 | 4.64 | .json:1, .png:9, .py:1, .svg:8 | captain-kaji-active.png (3072x256); captain-kaji-windup.png (3072x256) |
| `assets/art/hd-missing-enemies-v1` | 5 | 1 | 0.48 | .jpg:1, .md:1, .py:3 | source-derived-roster.jpg (1860x1920) |
| `assets/art/hd-painted-boss-review-v1` | 16 | 8 | 19.89 | .json:7, .md:1, .png:8 | bell-warden-chiyo-six-poses-original.png (1536x1024); captain-kaji-six-poses-original.png (1536x1024) |
| `assets/art/hd-painted-cast-review-v1` | 11 | 11 | 16.49 | .png:11 | aya-six-poses-original.png (1536x1024); bell-moth-six-poses-original.png (1536x1024) |
| `assets/art/item-icon-suite` | 6 | 2 | 0.06 | .json:2, .md:1, .png:2, .py:1 | item-icon-atlas.png (80x96); item-icon-contact-sheet.png (644x900) |
| `assets/art/journal-illustrations-v1` | 14 | 13 | 10.44 | .json:1, .png:13 | contact-sheet.png (1320x760); ILL-001-night-census-ledger.png (768x512) |
| `assets/art/kurozane-boss-clips-v2` | 8 | 3 | 3.98 | .gif:1, .json:3, .md:1, .png:2, .py:1 | kurozane.png (4095x1149); kurozane-contact.png (2558x4942) |
| `assets/art/kurozane-final-battle-v1` | 19 | 14 | 11.01 | .gif:6, .json:2, .md:1, .png:8, .py:1, .txt:1 | kurozane-black-chrysanthemum-defeat-v1.gif (480x480); kurozane-blood-eclipse-transform-v1.gif (480x480) |
| `assets/art/kurozane-oni-attack-suite-v1` | 19 | 14 | 12.38 | .gif:6, .json:2, .md:1, .png:8, .py:1, .txt:1 | kurozane-oni-all-attacks-v1.gif (480x480); kurozane-oni-attack-atlas-v1.png (960x960) |
| `assets/art/kyoto-route-junction-v1` | 10 | 4 | 0.05 | .json:2, .md:1, .png:4, .py:2, .txt:1 | kyoto-route-junction-all-exits-v1.png (320x180); kyoto-route-junction-base-v1.png (320x180) |
| `assets/art/late-snes-roster-suite-v1` | 95 | 89 | 19.46 | .json:2, .md:1, .png:89, .py:2, .txt:1 | late-snes-roster-contact-sheet-v1.png (1608x2262); ash-wisp-four-pose-preview-v1.png (1024x256) |
| `assets/art/npc-field-suite` | 6 | 2 | 0.08 | .json:2, .md:1, .png:2, .py:1 | npc-field-atlas.png (512x96); npc-field-contact-sheet.png (1072x928) |
| `assets/art/party-animation-suite-v2` | 7 | 2 | 0.76 | .json:1, .md:1, .png:2, .py:3 | party-animation-atlas-v2.png (1440x4480); party-animation-tired-contact-sheet-v2.png (2880x896) |
| `assets/art/party-combat-suite` | 6 | 2 | 0.16 | .json:2, .md:1, .png:2, .py:1 | party-combat-actions-contact-sheet.png (1556x1414); party-combat-actions.png (480x448) |
| `assets/art/party-field-suite` | 7 | 2 | 0.14 | .json:3, .md:1, .png:2, .py:1 | party-field-foundation-contact-sheet.png (1888x1402); party-field-foundation.png (448x336) |
| `assets/art/party-field-suite-v2` | 8 | 3 | 0.70 | .gif:1, .json:2, .md:1, .png:2, .py:1, .txt:1 | party-field-atlas-v2.png (880x392); party-field-contact-sheet-v2.png (2032x1218) |
| `assets/art/party-field-suite-v3` | 17 | 11 | 15.18 | .gif:1, .json:2, .md:2, .png:10, .py:1, .txt:1 | party-field-atlas-v3.png (2432x560); party-field-contact-sheet-v3.png (2144x1158) |
| `assets/art/party-portrait-suite` | 6 | 2 | 0.13 | .json:2, .md:1, .png:2, .py:1 | party-portrait-expressions-contact-sheet.png (1648x1412); party-portrait-expressions.png (512x448) |
| `assets/art/party-portrait-suite-v2` | 13 | 9 | 11.90 | .json:2, .md:1, .png:9, .py:1 | party-portrait-expressions-v2-contact-sheet.png (1648x1412); party-portrait-expressions-v2.png (768x672) |
| `assets/art/party-roster-suite` | 5 | 1 | 0.04 | .json:2, .md:1, .png:1, .py:1 | party-roster-key-art.png (1440x900) |
| `assets/art/regional-battle-stages` | 24 | 20 | 0.22 | .json:2, .md:1, .png:20, .py:1 | c1-flooded-cedars-board-v01.png (384x224); c1-tax-storehouse-board-v01.png (384x224) |
| `assets/art/roster-animation-runtime-v1` | 21 | 14 | 2.53 | .gif:8, .json:3, .md:1, .png:6, .py:2, .txt:1 | enemy-encounter-trigger-atlas-v1.png (576x1536); enemy-encounter-trigger-contact-sheet-v1.png (960x736) |
| `assets/art/roster-keystone` | 9 | 0 | 0.10 | .json:8, .md:1 | — |
| `assets/art/scene-backdrop-suite` | 6 | 2 | 0.09 | .json:2, .md:1, .png:2, .py:1 | scene-backdrop-atlas.png (1600x720); scene-backdrop-contact-sheet.png (800x440) |
| `assets/art/southern-japan-route-map-v2` | 11 | 4 | 0.14 | .json:3, .md:1, .png:4, .py:2, .txt:1 | southern-japan-route-icon-atlas-v2.png (240x24); southern-japan-route-map-all-routes-v2.png (480x270) |
| `assets/art/status-vfx-suite` | 6 | 2 | 0.06 | .json:2, .md:1, .png:2, .py:1 | status-vfx-atlas.png (96x192); status-vfx-contact-sheet.png (424x964) |
| `assets/art/svg-cel-suite-v1` | 76 | 69 | 2.16 | .json:2, .md:1, .py:4, .svg:69 | — |
| `assets/art/takamine-bell-chamber` | 10 | 6 | 0.09 | .json:2, .md:1, .png:3, .py:1, .svg:3 | occupancy-reference.png (192x112); palette-modules.png (384x128) |
| `assets/art/world-tileset-suite-v1` | 11 | 4 | 0.23 | .json:3, .md:1, .png:4, .py:2, .txt:1 | side-view-regional-tiles-contact-sheet-v1.png (1048x818); side-view-regional-tiles-v1.png (512x256) |
| `assets/audio` | 27 | 0 | 11.29 | .json:5, .md:1, .py:1, .wav:20 | — |
| `assets/concepts` | 4 | 3 | 7.69 | .md:1, .png:3 | bells-battle-target-v1.png (1448x1086); bells-takamine-registry-court-target-v1.png (1672x941) |
| `assets/production` | 9 | 7 | 15.45 | .md:1, .mp4:1, .png:6, .py:1 | bells-community-npc-roster-v1.png (1448x1086); bells-enemy-bosses-v1.png (1448x1086) |
