# 2D Top-Down Maps, Complete Character Pixel Sprites & Interactive Campaign Atlas

**Updated:** 2026-12-30  
**Playable Runtime Entry:** [`game/overworld.html`](../game/overworld.html) (also linked from [`game/index.html`](../game/index.html) and [`game/campaign.html`](../game/campaign.html))  
**Authoritative Topology Module:** [`game/content/campaign-atlas.mjs`](../game/content/campaign-atlas.mjs)  
**Imperial 48x48 Pixel Tileset Module:** [`game/imperial-tileset-v2.mjs`](../game/imperial-tileset-v2.mjs)  
**Roaming Dialogue Module:** [`game/content/roaming-dialogues.mjs`](../game/content/roaming-dialogues.mjs)  
**Deterministic Overworld Simulation:** [`game/overworld-runtime.mjs`](../game/overworld-runtime.mjs)

---

## 1. Architecture Overview

This deliverable unifies all **5 Acts + Epilogue**, **11 Chapters**, **48 2D top-down maps**, **all roaming character sprites & portraits**, **23 roaming-to-side-scrolling combat spawns**, and **12 Storyworld decision clusters** into a single playable JRPG overworld and interactive Campaign Atlas without mutating any canonical level, beat, or save-schema contract.

```
2D Top-Down Roaming Map (20x12 overworld.html)
  |-- Walk / Click-to-Walk (8-way + trailing party followers + Y-sorted depth)
  |-- Talk to Placed NPCs & Witness Interactables -> Classic JRPG Portrait Dialogue Box
  |-- Convene Storyworld Hearings In-Map -> 12 Clusters / 40 Scenes / 35 World Properties / 5 Causal Strands
  |-- Traverse Sequential & Branching Map Exits (Salt / Ash / Paper Roads, Local Forks, Homecomings, Ascent)
  `-- Confront Placed Enemy / Boss Sprites
        `-- Pre-Combat Confrontation Dialogue -> action-campaign-battle.html?encounter=<id>&mode=campaign&art=hd&return=overworld.html%3Fmap%3D<map>%26afterBattle%3D<id>
              `-- Side-Scrolling HD Action Combat -> Automatic Return Settlement -> Post-Victory Dialogue & Exit Unlock
```

---

## 2. Complete Top-Down Pixel Sprite & Portrait Atlases

Every actor visible on the 2D top-down roaming canvas now renders with crisp PlayStation-density (`64x80`, 4-direction, 3-frame) pixel sprites and `64x64` dialogue portraits, eliminating uniform boxy placeholders across bosses and civilian NPCs.

| Atlas Suite | Dimensions & Layout | Coverage | SHA-256 Prefix | Runtime Module & Manifest |
| --- | --- | --- | --- | --- |
| **Party Field Atlas v3** (existing) | `768x560` (`12x7` of `64x80`) | All **7** playable party members (`ren`, `aya`, `nikola`/`lise`, `mateus`, `genta`, `kiku`, `miyo`) | — | [`game/party-field-atlas.mjs`](../game/party-field-atlas.mjs) |
| **Enemy Field Atlas v3** (existing) | `192x2560` (`3x32` of `64x80`) | All **32** combat enemies, summons & demon-mode templates | — | [`game/enemy-field-atlas.mjs`](../game/enemy-field-atlas.mjs) |
| **Boss Field Atlas v1** (new) | `768x800` (`12x10` of `64x80`, 120 unique frames) | All **10** canonical roaming bosses (`ashen-bailiff`, `tithe-hound`, `captain-kaji`, `widow-of-fog`, `furnace-abbot`, `ujiro`, `bell-warden-chiyo`, `lady-enma`, `yearless-bell`, `kurozane`) | `5ffd24b6de89fc22` | [`game/boss-field-atlas.mjs`](../game/boss-field-atlas.mjs) · [`manifest.json`](../game/assets/art/boss-field-suite-v1/manifest.json) |
| **NPC Field Atlas v2** (new) | `768x1600` (`12x20` of `64x80`, 240 unique frames) | All **16** canonical civilian roles (`speaker`, `interviewee`, `confined-person`, `courier`, `dock-worker`, `ferry-captain`, `market-seller`, `trade-broker`, `print-organizer`/Sayo, `port-clerk`, `physician`, `resident`, `former-retainer`, `caretaker`, `net-mender`, `post-keeper`) + **4** named story speakers (`headman`, `collector`, `clerk`, `network-elder`) | `74a5298fec0e6f5f` | [`game/npc-field-atlas-v2.mjs`](../game/npc-field-atlas-v2.mjs) · [`manifest.json`](../game/assets/art/npc-field-suite-v2/manifest.json) |
| **Boss & NPC Pixel Portraits v1** (new) | `512x128` (`8x2` of `64x64`) | **16** expressive pixel portraits matching `party-portrait-expressions-v2.png` (all 10 bosses + `sayo`, `headman`, `collector`, `clerk`, `network-elder`, `witness`) | `b351b47733615c91` | [`game/boss-npc-portraits.mjs`](../game/boss-npc-portraits.mjs) · [`manifest.json`](../game/assets/art/boss-npc-portraits-v1/manifest.json) |

- **Packer & QA Pipeline:** [`game/tools/pack-topdown-pixel-sprites.py`](../game/tools/pack-topdown-pixel-sprites.py) performs white-backdrop flood-fill matting, valley splitting across multi-pose turnaround sheets, seamless lower-leg stride / gesture animation synthesis, and deterministic SHA-256 manifest emission.
- **Backward Compatibility:** Legacy `game/assets/art/npc-field-suite/npc-field-atlas.png` remains byte-identical to preserve all existing contract tests; [`game/campaign.js`](../game/campaign.js) upgrades live rendering to prefer `npc-field-atlas-v2.png` and `boss-field-atlas-v1.png` with automatic fallback.

---

## 2B. 48x48 Suikoden II / Chrono Trigger Imperial Pixel Tileset Suite v2

All 8 regional tileset themes, all 216 architectural & prop frames, and all 19 terrain overlays are upgraded from legacy `16x16` cells to **native `48x48` 32-bit pixel art (`3x` per axis = `9x` pixel density)** matching the rich Japanese imperial aesthetic of the headline keyframes (`bells-takamine-keyframe-v1.png`, `world-story-july-source-v1.png`):

| v2 Atlas Suite | Dimensions & Layout | Coverage | SHA-256 Prefix | Runtime Module & Manifest |
| --- | --- | --- | --- | --- |
| **Imperial Top-Down Tileset v2** | `768x384` (`16x8` of `48x48` RGBA) | All **8 regional themes** (`takamine-rain-village`, `hoshigawa-river-ward`, `sodegaura-relay-road`, `kagura-ash-pass`, `kurohana-black-castle`, `hidden-archive-chapel`, `oni-forge`, `black-bell-engine`) × 16 roles with 2D illumination equalization, toroidal seamless welding, soft RGBA directional cast-shadow borders, and carved stone thresholds | `ebbbc042235b63ae` | [`game/imperial-tileset-v2.mjs`](../game/imperial-tileset-v2.mjs) · [`manifest.json`](../game/assets/art/world-tileset-suite-v2/manifest.json) |
| **Imperial Field Props & Architecture v2** | `768x1248` (`16x26` of `48x48` RGBA) | All **216** building strips (`strip1`, `strip2`), perimeter walls, side-winged `block-3x2` halls, `block-3x3` regional landmarks (Takamine Sanmon gatehouse, Hoshigawa machiya, Sodegaura hatago inn, Kagura basalt guardhouse, Kurohana gilded imperial keep, mossy coastal chapel, Oni Forge foundry, Black Bell celestial dome), 32 isolated Edo props, and 8 tall `48x96` landmarks | `c350802d7d5dd391` | [`game/imperial-tileset-v2.mjs`](../game/imperial-tileset-v2.mjs) · [`manifest.json`](../game/assets/art/field-prop-suite-v2/manifest.json) |
| **Imperial Field Terrain Overlays v2** | `240x192` (`5x4` of `48x48` RGBA) | All **19** authored terrain tags (`wet-stone`, `shallow-puddle`, `paper-litter`, `cracked-board`, `water`, `storm-water`, `cold-pool`, `ash-field`, `ember-ash`, `umbral-ash`, `bell-node`, `furnace-grate`, `legal-seal`, `flowing-water`, `high-gallery`, `archive-floor`, `dry-lantern`, etc.) | `54a680291fc9c588` | [`game/imperial-tileset-v2.mjs`](../game/imperial-tileset-v2.mjs) · [`manifest.json`](../game/assets/art/field-terrain-suite-v2/manifest.json) |

- **Compiler Pipeline:** [`game/tools/build-imperial-tileset-v2.py`](../game/tools/build-imperial-tileset-v2.py) performs white-backdrop flood-fill matting, low-frequency 2D illumination equalization + cross-variant mean harmonization (eliminating floor checkerboard seams across large courtyards), toroidal seamless blending, 32-bit palette quantization, and SHA-256 manifest emission.
- **Atmospheric Compositor (`overworld.js` & `campaign.js`):** Renders native `1:1` (`48x48`) tilemaps with directional south-east building cast shadows, warm amber shoji light spill onto rain-slicked flagstones, animated water caustics & raindrop splash rings, flickering lantern halos across all placed stone/lacquer lanterns, gilded Edo `GATE` threshold plaques, and full fallback to byte-identical legacy v1 atlases.

---

## 3. All 48 2D Top-Down Maps & Sequential / Branching Campaign Topology

[`game/content/campaign-atlas.mjs`](../game/content/campaign-atlas.mjs) indexes all **48** maps across **6 acts (5 Acts + Epilogue)** and **10 geographic regions**, normalizing every map onto a full explorable `20x12` overworld tile grid:
- All **29** canonical `20x12` field maps keep their exact authored tile geometry, exits, NPCs, and interactables.
- All **19** canonical `12x7` battle/confrontation arenas are architecturally expanded onto `20x12` (`dx = 4, dy = 2`) with region-appropriate approach corridors, lantern lighting, perimeter framing, and explicit return/advance portals — while leaving `game/content/levels.mjs` untouched.

### Act-by-Act Flow & Branching Graph (`66` Directed Edges)

| Act | Regions | Maps | Combat Spawns | Storyworld Clusters | Topology Highlights |
| --- | --- | ---: | ---: | ---: | --- |
| **Act I — The Hidden Shore** (`prologue`, `chapter-1`) | Hoshigawa River Ward | 7 | 4 (`prologue-ashen-bailiff`, `c1-cinder-hounds`, `c1-ash-wisps`, `c1-tithe-hound`) | 2 (`hoshigawa-river-warning`, `hoshigawa-river-ledger`) | Night census escape -> river patrol & flooded cedar track -> Storehouse Tithe Hound showdown |
| **Act II — The Bishop Beneath the Bell** (`chapter-2`) | Takamine Mountain Shrine | 6 | 3 (`fp1-cedar-path`, `fp1-flooded-archive`, `fp1-mateus`) | 2 (`takamine-chapel-approach`, `takamine-mateus-aftermath`) | Local shrine stealth/patrol fork -> Flooded Archive -> Mateus duel & Cell-Block testimony |
| **Act III — The Three-Road War** (`chapter-3`–`chapter-7`) | Sodegaura Lantern Port, Nagi Storm Coast, Kagura Ash Pass, Kozui Print City, Hushroad Aqueduct | 21 | 10 (`c3-dock-patrol`, `c3-captain-kaji`, `c4-widow-of-fog`, `c5-ash-raiders`, `c5-furnace-abbot`, `c6-ink-censors`, `c6-ujiro`, `c7-hushroad-gate`, `c7-bell-warden-chiyo`, `c7-chiyo-last-ring`) | 5 (`sodegaura-war-table`, `nagi-fog-bell-treaty`, `kagura-furnace-oath`, `kozui-press-charter`, `hushroad-resonance-hearing`) | **3-Way Coalition Branch** from Sodegaura War Table across **Salt Road** (Nagi / Widow of Fog), **Ash Road** (Kagura / Furnace Abbot), and **Paper Road** (Kozui / Magistrate Ujiro), converging onto **Hushroad Aqueduct** (Bell-Warden Chiyo) |
| **Act IV — The Black Gate** (`chapter-8`) | Black Gate Approach | 5 | 2 (`c8-outer-ward`, `c8-lady-enma`) | 2 (`act4-homecoming-hearing`, `black-gate-enma-terms`) | Route-specific homecoming maps (**Salt** / **Ash** / **Paper**) converging on Black Gate Outer Ward & Lady Enma's Three Terms |
| **Act V — The Living Castle** (`chapter-9`) | Kurohana Living Castle | 6 | 4 (`c9-archive-defenders`, `c9-tower-gauntlet`, `c9-yearless-bell`, `c9-kurozane`) | 1 (`kurohana-last-command`) | Living Castle ascent -> Archive Defenders & Tower Gauntlet -> Yearless Bell & Shogun Kurozane -> Evacuation descent |
| **Epilogue — Names at Daybreak** (`epilogue`) | Daybreak Provinces | 3 | 0 | 0 | Open Archive Hall, Province Repair Yard, and Takamine Bell Tower reflecting the active political ending |
| **Total** | **10 Regions** | **48** | **23 Encounters** | **12 Clusters (40 scenes)** | **66 directed edges** (sequential, Salt/Ash/Paper branches, local forks, route-specific homecomings, evacuation return) |

### Live Storyworld Dynamics Mapping

The 2D overworld HUD and full-screen interactive Campaign Atlas (`[M]`) project the live **5 Causal Strands** from `storyworld-runtime.mjs` (`deriveStoryworldProjection`) directly onto map nodes, route badges, and reactive NPC dialogues:
1. **Proof Integrity** — public archival legibility and witness custody.
2. **Network Consent** — Japanese civic organizer authority and civilian solidarity.
3. **Oni Disruption** — dismantling of Kurozane's resonance bells and tithe network.
4. **Kurozane Pride** — imperial escalation and propaganda pressure.
5. **Shogunate Fracture** — internal defection and collapse of central enforcement.

Decisions made inside any of the 12 in-map Storyworld hearings immediately persist to the shared campaign state, highlight the chosen Act III primary theater (`Salt` / `Ash` / `Paper`), unlock corresponding route-specific Act IV homecomings, and shift NPC commentary via `buildStoryworldFlavorLines`.

---

## 4. Roaming-to-Side-Scrolling Combat & Dialogue Loop

- **Pre-Combat & Post-Victory Authored Dialogues:** [`game/content/roaming-dialogues.mjs`](../game/content/roaming-dialogues.mjs) provides authored pre-combat confrontation lines and post-victory aftermath lines for all **23/23** encounters, **38** map-specific NPC conversations across the **62** placed roaming NPCs, and dynamic Storyworld-reactive commentary.
- **Seamless Side-Scrolling Handoff:** Walking up to (or clicking) an undefeated enemy/boss sprite on the 2D top-down map triggers its portrait confrontation dialogue and launches:
  ```
  action-campaign-battle.html?encounter=<encounterId>&mode=campaign&art=hd&return=overworld.html%3Fmap%3D<mapId>%26afterBattle%3D<encounterId>
  ```
- **Automatic Return Settlement:** Upon returning from the side-scrolling battle, `handleOverworldBattleReturn` records the cleared encounter, updates the live objective/HUD counters, unlocks gated exits, and opens the encounter's post-victory dialogue automatically.
- **Dual Integration:** Both the dedicated full-viewport `overworld.html` and the existing Campaign Deck (`campaign.html` / `campaign.js`) share the same save state, HD battle handoff, and upgraded v2 NPC / v1 Boss sprite atlases.

---

## 5. Verification Summary

- **Automated Test Suites (all passing):**
  - New suites: `game/tests/boss-field-atlas.test.mjs`, `game/tests/npc-field-atlas-v2.test.mjs`, `game/tests/campaign-atlas.test.mjs`, `game/tests/overworld-runtime.test.mjs` (**9/9 PASS**).
  - Core regression suites: `action-campaign-routing`, `accessibility-current-build`, `art-asset-inventory`, `field-runtime`, `hd-painted-animation`, `npc-field-atlas`, `npc-field-campaign-integration`, `storyworld-campaign-integration`, `world-integrity` (**54/54 PASS**).
  - Integrity & static checks: `npm run check` (syntax + full validation), `python game/tools/static-delivery.py`, and `jrpg-verifiers-v2`.
- **Live Browser Verification (headless Chromium on local static server):**
  - Verified `index.html` -> `2D World & Atlas` -> `overworld.html` with `0` console errors and `0` failed network requests (`50/50` HTTP 200).
  - Verified all 4 sprite atlases loaded cleanly (`party`, `boss`, `npc-v2`, `enemy`).
  - Verified Hoshigawa River Lane walking, Headman pixel portrait dialogue box, interactive 48-map Campaign Atlas & 5 Causal Strands, Act III Sodegaura War Table Storyworld decision (`Salt Road`), Tithe Hound roaming confrontation -> live HD side-scrolling combat (`action-campaign-battle.html?encounter=c1-tithe-hound&mode=campaign&art=hd`), and unobstructed Act V Kurohana Throne Observatory with Yearless Bell, Shogun Kurozane, and Storyworld petal marker.
