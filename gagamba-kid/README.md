# Gagamba Kid: Kalye Skyline

A standalone **WebGL2** 3D open-world web-swinging action game imitating **Treyarch's Spider-Man PS2 classics (*Spider-Man 2*, 2004 / *Ultimate Spider-Man*, 2005)** — starring **Toto "Gagamba Kid" Santos**, a nimble little brown Filipino kid swinging across a vibrant New Manila skyline with zero external runtime dependencies.

## Highlights

- **Protagonist — Toto "Gagamba Kid" Santos**:
  - Articulated 3D kid rig (`1.34m` tall) with warm *kayumanggi* brown skin, expressive face and grin, tousled spiky jet-black hair, DIY silver wrist web-shooters, and live cloth-physics fluttering red bandana tails.
  - **3 Switchable Outfits (`O` key)**:
    1. **Homemade Web-Hoodie** (red-and-royal-blue sleeveless hoodie with golden Philippine sun-spider emblem, shorts, high-top sneakers)
    2. **Barangay Sando & Tsinelas** (white barangay basketball *sando*, bare arms/legs, classic blue rubber *tsinelas* flip-flops)
    3. **Classic Gagamba Street Suit** (red-and-blue homemade hero suit with forehead goggles and open spiky hair)
- **Authentic Treyarch Spider-Man 2 Mechanics**:
  - **1-at-a-Time, 2-Limit Mutual-Anchoring Web-Slinging (`Shift` / `RMB` for Web 1, `K` / `WEB` mid-swing for Web 2)**: Auto-targets real skyscraper corners/cornices with Hooke's-law spring-damper spider-silk (`2-substep` integration). Firing a 3rd web detaches the oldest web cleanly (strict 2-web cap), and mutually anchored corners compute real vector-sum tension.
  - **Unscripted Angle-Based Wall Faceplants**: Purely derived from real impact angle & normal velocity (`cosθ` & `v⊥`) — grazing wall contact cleanly enters **Upright Vertical Wall-Climb / Wall-Run**, while bad mutual-web angles slamming head-on into glass *SPLATTER* Toto face-first with dizzy stars (`Space` to recover).
  - **Mid-Swing Web-Boost (`Space` while swinging)** & **Dive-Bomb Slingshot (`C` / `Ctrl` mid-air)**.
  - **Charge Jump (`Hold Space` on ground or wall)** + **Upright Vertical Wall-Climb, Wall-Run, Rooftop Vault, Charged Wall-Jump & Mid-Air Alley Wall-Kick Chains (`Space` near any skyscraper wall)**.
  - **One-Arm Car & Jeepney Catch + Crash (`F5` or step into traffic)**: Toto plants in a braced hero stance, thrusts his arm out against the bumper, skids dark marks & blazing sparks across the asphalt, and **crashes/crumples** the vehicle with flying 3D debris (`+250 HERO PTS`).
  - **El Berdugo — Staged Villain Build-Up & Rooftop Chase Showdown (`F6` or organic over time)**: Builds up across 3 organic stages (**Skyline Rumors** -> **Avenue NPC Predation Prowl** -> **City-Wide Rooftop Chase** — never a raw drop-in!). El Berdugo **climbs skyscrapers upright & swings on black/crimson symbiote tendrils**, **predates on street NPCs to heal & gain Temporary Invincibility**, and relentlessly gives chase — pull **chase distance UP ON ROOFTOPS** away from civilians to rapidly burn out his invincibility shield, shatter his armor, and brawl him with **4-Hit Fist Combos (`J`)**, **Heavy Haymakers (`X`)**, **Web-Blinds (`K`)**, and **Gagamba-Sense Dodges (`L`)**!
  - **Anino — The Kalye Skinwalker (`F7` or organic after El Berdugo)**: Shapeshifting urban-legend cryptid that **disguises itself as a Barangay pedestrian** (copying nearby NPC clothes & skin) with eerie head-twitches, phosphorescent green eye glints, and **Gagamba-Sense tingles**. Spot the imposter and hit **`[K]` Web-Shot** or trigger **`[V]` Gagamba-Reflex Slo-Mo** to **UNMASK** him into his towering **3.1m antlered skull-stag True Form** — he skitters straight up skyscraper walls on all fours, shadow-leaps across avenues, unleashes spectral **Howl Shockwaves**, sheds his skin back into crowds, and spawns **Phase 2 Mimic Decoy clones**!
  - **Alien Invasion & Web-Shootable Flying-Saucer UFOs (`F8` + Free-Roam Skyline UFO Fleet)**: 5 gleaming metallic Flying Saucers with spinning neon rim lights, cockpit Grey pilots, and green tractor beams glide across the New Manila skyline — **web-shoot (`[Shift]`/`[RMB]` or mutual `[K]`) right onto moving UFOs** (dynamic moving-anchor Hooke's-law tether physics!), **Web-Zip (`[E]`) straight onto a saucer's deck to surf across the skyline**, or launch **Alien Invasion (`F8`)** to brawl **Alien Grey Plasma Troopers** & a **Hover-Jet Alien Commander** while sabotaging low-flying Invasion UFOs!
  - **Caustic Black Web-Shooter Powerup (`F9` or 6 World Caustic Cartridge Pods)**: Pick up glowing obsidian-black & toxic-lime Caustic Pods across New Manila (or press **`F9`** / **`🧪 Caustic [F9]`**) to upgrade Toto's wrist web-shooters for `25s` — firing **pitch-black caustic webs wrapped in sizzling acid-lime glow** with `+15%` release whip, splattering **bubbling Caustic Acid Puddles**, applying continuous **`14–16 DPS` corrosive acid-burn DoT**, directly **melting El Berdugo's Invincibility Shield**, unmasking Anino, and corroding Alien UFO hulls!
  - **Unified Controls & Packaged Mobile App (iPhone + Android)**: Seamless Keyboard/Mouse + Gamepad + Multi-Touch Mobile Overlay (left analog thumbstick, right-half camera drag, tactile `SWING/JUMP/PUNCH/WEB/DODGE/ZIP/DIVE/SLO-MO` cluster, `📱 Touch` toggle), installable offline **PWA (`manifest.webmanifest`, `sw.js`, PNG app icons)**, **Capacitor iOS/Android project** (`mobile/`), and packaged bundle (`dist/gagamba-kid-mobile-app.zip`).
- **New Manila / Kalye Skyline Open World**:
  - `7 × 7` vertical skyline (`70+` textured buildings, `118m` Kalye Clock & Radio Spire, Barangay Central Plaza & Basketball Court, Tita's Pandesal Bakery, Lola's Halo-Halo Corner, water towers, tropical palms, billboards).
  - Living streets with **14 festive Philippine Jeepneys** cruising avenue loops and **28 cheering neighborhood pedestrians**.
  - **4 Classic PS2 Signature Missions** + **18 Hidden Skyscraper Tokens**:
    1. **Balloon Rescue (`F1`)** — *"MY BALLOON!!"* homage: catch a kid's runaway red balloon high above the skyline and return it to the Plaza.
    2. **Tita's Pandesal Express (`F2`)** — *"Pizza Delivery"* homage with fast-tempo rondalla/tarantella theme and bag-freshness integrity bar.
    3. **Skyline Ring Race (`F3`)** — 9-ring aerial swing gauntlet weaving around avenues and the Kalye Spire.
    4. **Barangay Street Patrol (`F4`)** — fight street thugs and scrap-drones with Gagamba-Sense dodge rings and web-cocoons.
- **2004 PS2 Visuals & Procedural Audio**:
  - Custom WebGL2 renderer with `2048×2048` directional PCF shadows, 4 lighting presets (`T`: Manila Golden Sunset, Tropical Midday, Neon Twilight, Midnight Metro) with automatic dusk/night glowing skyscraper windows, toggleable **PS2 Retro CRT/15-bit dither filter (`P`)**, and full procedural Web Audio (*THWIP!*, speed-scaled wind rush, heroic groove, Pandesal Express theme).

## Controls

| Input | Action |
|---|---|
| `W A S D` / `Arrow Up/Down` | Run / Steer / Wall-Crawl |
| `Shift` / `Right-Click` (`R2`) | Hold to Web-Swing (real building anchors) / Sprint / Wall-Run |
| `Space` (`A`/`Cross`) | Hold on ground/wall to **Charge Jump** • Tap mid-swing for **Web-Boost** |
| `E` / `F` (`L1`) | **Web-Zip** to highlighted rooftop/spire perch |
| `C` / `Ctrl` (`L2`) | **Dive-Bomb** straight down into street slingshot |
| `1` / `2` / `3` / `4` (in air) | **Air Tricks** (Backflip, Corkscrew 720, Cannonball, Gagamba Glide) |
| `Left-Click` / `J` (`X`/`Square`) | Acrobatic 3-Hit Combo Strike |
| `K` / `R` (`Y`/`Triangle`) | Web-Shot / Web-Wrap Cocoon |
| `L` / `Alt` (`B`/`Circle`) | Gagamba-Sense Flip Dodge |
| `V` / `Tab` (`R1`) | Toggle **Gagamba-Reflex** Slow-Mo |
| `Mouse Drag` / `Dbl-Click Lock` / `Q`/`Z` / `←`/`→` | Orbit Camera |
| `O` / `T` / `P` / `U` / `H` | Outfit / Time of Day / PS2 CRT Filter / Mute Audio / Hide Controls |
| `F1`–`F9` / `M` | Launch Missions / Car Catch / El Berdugo / Skinwalker / Alien Invasion / Caustic Black Web Powerup |

## Rust + WebAssembly Engine, Chromebook Mode & GitHub Pages
- **Zero-GC Rust WASM Kernel (`src/lib.rs` -> `site/gagamba_kid_wasm.wasm`)**: Compiled to `wasm32-unknown-unknown` with `opt-level = "z"` and LTO. Accelerates skyscraper corner web-anchor searches, viscoelastic web tension solving, spatial AABB raycasting, zero-GC particle/car-debris simulation, camera frustum + LOD culling, and shared linear-memory 4×4 TRS matrices natively in WebAssembly.
- **Chromebook Auto-Optimization (`⚡ Fast [F10]`)**: Auto-detects ChromeOS (`CrOS`), SwiftShader, low-power Intel UHD / ARM Mali GPUs, and `<=4` core devices to disable the heavy `2048px` shadow pass, enable Early-Z Sky Dome occlusion, apply vehicle/pedestrian distance LOD, throttle 2D minimap uploads (`12 Hz`), and run Adaptive Dynamic Resolution Scaling. Press **`F10`** anytime to cycle `Fast` / `Med` / `High`.
- **GitHub Pages CI/CD**: `.github/workflows/gagamba-kid-pages.yml` compiles Rust -> WASM, runs `cargo test --release` & `node gagamba-kid/tests/sim.test.mjs`, and deploys `gagamba-kid/site` directly to GitHub Pages.

## Run Locally & Verify

```powershell
# Compile Rust WASM kernel & run native Rust tests
cd gagamba-kid && cargo test --release && cargo build --release --target wasm32-unknown-unknown
copy target\wasm32-unknown-unknown\release\gagamba_kid_wasm.wasm site\gagamba_kid_wasm.wasm

# Run automated physics, mission & WASM tests (Node 22+)
node gagamba-kid/tests/sim.test.mjs

# Launch locally in browser (or double-click PLAY_GAGAMBA_KID.cmd at repo root)
python gagamba-kid/launch.py
```
