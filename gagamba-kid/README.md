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
  - **Realistic Viscoelastic Building Web-Swinging & Dual-Web Slingshot (`Shift` / `RMB`, plus `K` mid-swing for a second elastic web)**: Hooke's-law spring-damper spider-silk (`2-substep` integration) + real quadratic air drag strictly anchored to unobstructed skyscraper walls (never thin air!), with rapid two-web elastic overlap transitions.
  - **Unscripted Angle-Based Wall Faceplants**: Purely derived from real impact angle & normal velocity (`cosθ` & `v⊥`) — grazing wall contact cleanly enters **Upright Vertical Wall-Climb / Wall-Run**, while getting whipped head-on at a bad elastic angle between two web-shots *SPLATTERS* Toto face-first against the glass with dizzy stars before sliding down (`Space` to backflip recover)!
  - **Mid-Swing Web-Boost (`Space` while swinging)** & **Dive-Bomb Slingshot (`C` / `Ctrl` mid-air)**.
  - **Charge Jump (`Hold Space` on ground or wall)** + **Upright Vertical Wall-Climb, Wall-Run, Rooftop Vault, Charged Wall-Jump & Mid-Air Alley Wall-Kick Chains (`Space` near any skyscraper wall)**.
  - **One-Arm Car & Jeepney Catch + Crash (`F5` or step into traffic)**: Toto plants in a braced hero stance, thrusts his arm out against the bumper, skids dark marks & blazing sparks across the asphalt, and **crashes/crumples** the vehicle with flying 3D debris (`+250 HERO PTS`).
  - **El Berdugo — Iron-Fist Symbiote Boss Fight (`F6`)**: Towering `2.6m` strongman-Venom PS2 boss in shredded checkered polo-barong sleeves & writhing symbiote tendrils! Battle him in real-time **4-Hit Fist-Fight Combos (`J`/`LMB`) + Heavy Haymaker (`X`)**, jump over his **Iron-Fist Ground Crusher** shockwaves, **Web-Blind (`K`)** his Iron Guard, and trigger **Gagamba-Sense Perfect Dodges (`L`)** across 2 phases!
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
| `F1`–`F4` / `M` | Launch Balloon / Pandesal / Ring Race / Patrol Mission |

## Run Locally & Verify

```powershell
# Run automated physics & mission tests (Node 22+)
node gagamba-kid/tests/sim.test.mjs

# Launch locally in browser (or double-click PLAY_GAGAMBA_KID.cmd at repo root)
python gagamba-kid/launch.py
```
