# Yggdrasil Unicorn Forest — Rust WASM Micro-Voxel Simulation

A **100% keyboard-driven** micro-voxel photorealistic unicorn ecosystem, Minecraft-style builder, ocean-surfing, genetics, and diet simulation built in **Rust** compiled to **WebAssembly (`wasm32-unknown-unknown`)** with a zero-copy **WebGL2 HDR** browser renderer — ready for direct **GitHub Pages** hosting & `<iframe>` embedding (zero Three.js, zero npm runtime dependencies).

## Highlights

- **✨ Lumina — Voxely Feminine Tutorial Fairy Guide & Simplified Kid-Friendly Controls**:
  - **Articulated 3D Micro-Voxel Fairy Companion (`Lumina`)**: Hovers beside your unicorn with a scalloped 6-petal lavender-pink dress, flowing wavy golden-lilac hair, sparkling tiara, glowing star-tipped wand, rapid-fluttering translucent butterfly wings, and trailing pink/purple fairy dust.
  - **7-Step Auto-Advancing Guide & Clickable Bottom Dock**: Guides kids naturally through running & jumping, eating treats, Minecraft-style poop-building, collecting Castle Magic Candies, opening the Magic Map / surfing Magic Turtles, constructing the Nuclear Plant & AI Data Center, and battling the AI Unicorn Final Boss. Simplified 9-button bottom dock works with both keyboard and trackpad/mouse, with an expandable **`🧚 More`** drawer for all advanced powers.
- **Chromebook-Ready Pure Rust → WebAssembly + WebGL2 Engine (`0` External CDNs, `0` npm deps)**:
  - **Rust 6-Plane Camera & Shadow Frustum Culling (`chunk_vis_buf`)**: Culls off-screen and out-of-shadow chunks directly in Rust linear memory every frame, cutting GPU triangle draw load by ~60–75%.
  - **Adaptive Chromebook Performance Profiles**: Automatically detects ChromeOS (`CrOS`) and low-core/integrated GPUs (`⚡ Chromebook Fast` — `1024` shadow map, `1.0×` DPR cap, occlusion-pass skip, `11`-column streaming radius) with live HUD switching to `✨ Balanced` or `💎 Ultra`.
- **Purple Sparkles, 5 Thematic Micro-Voxel Castles, Magic Candies, Nuclear Power Plant, AI Data Center & AI Unicorn Final Boss**:
  - **5 Walkable Thematic Castles** framing Central Yggdrasil (plus procedural castle keeps on outer islands, all charted with `🏰` icons on the Magic Map for instant Sky-Beacon or Bifrost Warp!): **Peppermint Candy Citadel** (red-and-white spiral candy-cane towers), **Rainbow Prism Palace** (prismatic stained glass), **Purple Sparkle Amethyst Keep** (swirling purple sparkles!), **Cocoa Truffle Fortress**, and **Aurora Frost Crystal Palace**.
  - **Magic Candies → Poop Uranium-235 & AI Cores**: Collect **Peppermint Swirl Candies**, **Purple Sparkle Fizz Stars**, **Rainbow Prism Gummies**, and **Sour Uranium Isotope Pops** inside & around every castle to stock **☢️ Uranium-235** & **🖥️ AI Silicon**.
  - **Build a Nuclear Power Plant & Hyperscale AI Data Center (`I` key or `6→5` Poop-Build)**: Cycle `6` to poop individual glowing **☢️ Uranium-235 Fuel Rod Blocks** & **🖥️ AI Server Racks** (`5`/`K`), OR press **`I`** to poop-construct full-scale 3-stage micro-voxel mega-structures — *Uranium Containment Dome → Hyperbolic Cooling Tower → 1.21 GW Twin-Core Reactor* + *GPU Server Hall → Liquid-Cooled Tensor Tower → Neural Singularity Spire*!
  - **Final Boss: 👑 OMEGA-PRISM, THE AI UNICORN**: Completing both Stage 3/3 facilities awakens a giant articulated cyber-mecha AI Unicorn boss (`1000 HP`, 3 phases, plasma orb barrages, purple sparkles & uranium reactor chest). Battle it with **`4` (Rainbow-Purple Horn Beam)**, **`6→5` (Uranium Poop Overload Bomb!)**, **`Y` (Crystal Spire)**, and **`V`/`9` (Coolant Short-Circuit Wave/Tsunami)** to win a friendly playable Baby Cyber-AI Unicorn (`Omega-Mini`) into your herd!
- **Infinite Streaming Micro-Voxel World (Central Yggdrasil `(0, 0)`, Zero Barriers, Zero End-of-World Fall-Off, `32×224×32` dynamic chunks at `0.25m`)**:
  - **Central Yggdrasil Sanctuary (`(0, 0)`) across 7 Home Themes** (`N` key, HUD dice button, or `?seed=12345`): Yggdrasil Mountain & World-Tree stay permanently anchored dead-center at `(0, 0)` across *Emerald Yggdrasil Spire*, *Sakura Blossom Archipelago*, *Amethyst Crystal Caldera*, *Aurora Frost-Peak Sanctuary*, *Cocoa-Prism Root Atoll*, *Obsidian Twin-Peaks Volcano*, and *Sunken Rainbow Coral Reefs*, encircled by randomized home sea-stacks and floating sky-islets.
  - **Deep Island Generation Randomizations (10 Archetypes × 5 Macro-Shapes)**: Every random seed generates an endless surrounding archipelago combining **10 distinct archetypes** (*Cocoa Volcano Atoll*, *Rainbow Cereal Coral Isle*, *Sakura Blossom Isle*, *Amethyst Crystal Isle*, *Aurora Frost Glacier Isle*, *Ancient Meta-Ruin Isle*, *Floating Sky-Crown Atoll*, *Twin-Spire Canyon Mesa*, *Giant Shroom Grotto Isle*, and *Golden Apple Orchard Isle*) × **5 distinct procedural island silhouettes** (*Volcanic Cone*, *Crescent Lagoon Atoll*, *Twin-Peak Saddle*, *Terraced Ziggurat Mesa*, and *Star Peninsula*) with randomized rotation, elongation, lobes, crater lagoons, and hovering crystal sky-crowns!
  - **Interactive Magic Map (`M` Key + Live Arcane Mini-Map)**:
    - **Live Arcane Mini-Map** always visible on the HUD showing Central Yggdrasil `(0, 0)` golden star, nearby randomized islands, Magic Sea Turtles, active Waypoint, and live directional unicorn chevron.
    - **Full Interactive Magic World Atlas (`M`)**: Zero-copy Rust terrain rasterizer rendering Central Yggdrasil `(0, 0)`, every randomized Archipelago Island silhouette & archetype color, the Randomly Generated Continent, player-built structures, herd unicorns, active Rainbow Surges, and live 7m Mega-Tsunamis. Includes keyboard & mouse zoom/pan, **Sky-Beacon Waypoints (`Enter` / click)** spawning a towering 3D rainbow pillar in the world & locking the HUD Compass, and **Bifrost Horn-Warp (`Space` / double-click)** for instant travel to Yggdrasil Center or any island/continent!
  - **Randomly Generated Continent (`~380m × 300m` primary discovery continent + infinite far continents)**: Every seed places a sprawling multi-biome continent across the Rainbow Ocean with golden beaches, emerald wildlands, cocoa savannahs, sakura highlands, inland rivers/lakes, 40m crystal/snow mountain ranges, wild exotic unicorns, and live HUD compass tracking (`🧭 Compass`).
- **Minecraft-Style Poop-to-Build Concrete, Meta-Alloy Metal & Rainbow-Puff Bricks**:
  - Eating **Cocoa Puffs** (`1` -> `F`) stocks **Cocoa Concrete (+5)** & **Meta-Alloy Metal (+3)**; eating **Rainbow Cereal** (`2` -> `F`) stocks **Rainbow-Puff Bricks (+5)** & **Metal (+2)**; digging Crystal Geodes yields **+4 Meta-Metal**.
  - **`5` / `K` (Poop Build)**: Tail-lift squat drops a sculpted `4×4×4` micro-voxel (`1.0m`) Minecraft block with bevelled trim snapped cleanly to the 1m build grid behind your unicorn, auto-stacking upward to build forts, piers, ramps, and dams!
  - **`6` (Cycle Material)**: Switch between **Cocoa Concrete**, **Meta-Alloy Metal**, and **Rainbow-Puff Brick**.
  - **`7` (Blueprint Stamp)**: Instantly extrude rotating cardinal-aligned structures: *Tsunami-Breaker Seawall (5×3)*, *Ocean Arch Bridge Span (5×3 with downward foundation pillars)*, and *Prism Beacon Watchtower (3×3 hollow tower with doorway & glowing prism roof)*.
- **Magic Sea Turtle Ocean Surfing (`8` / `J`)**:
  - 3 articulated iridescent micro-voxel **Magic Sea Turtles** patrol the Rainbow Ocean (with one waiting off the South Surf Pier).
  - Press **`8` / `J`** to mount (or summon) a Magic Turtle, ride exact 3D wave height & pitch/roll normals, catch downhill wave-face speed boosts up to **28 m/s** on Mega-Tsunamis, press **`Space`** for aerial wave-crest launches, and leave expanding rainbow wake rings!
- **Dynamic Storms, Lightning, Waves & Occasional 7-Meter Mega-Tsunamis**:
  - **`L` (Weather Cycle)** & automatic weather shifts: *Sunlit Breeze* -> *Rainbow Squall* -> *Electric Rainbow Storm* (darkened rain-slick PBR materials, slanting rainbow rain micro-voxels, thunderheads, sky lightning bolts, and rolling thunder SFX).
  - **`V` (Rainbow Wave Surge)** & **`9` (Mega-Tsunami)** plus occasional natural tsunami events: colossal **6.8m** directional rainbow wave walls with realistic leading drawdown troughs, crest spray curtains, and shore food wash-ups.
- **Real-Time Hoof Digging, Breachable Water Physics & World Transforms (`< 2ms` incremental Rust chunk re-meshing)**:
  - **`X` (Hoof Dig)**: Carves craters/trenches, unearths buried **Cocoa Puffs**, **Rainbow Cereal**, and **Crystal Geodes**, and wakes up nearby water to breach mountain lakes or player-built Concrete dams!
  - **`U` (Water Spring)**, **`Y` (Raise Spire)**, **`O` (Diet Flora Bloom)**.
- **5 Distinct Diets & Diploid 10-Locus Unicorn Genetics**:
  - Sculpted micro-voxel **Cocoa Puffs**, hollow 6-color torus **Rainbow Cereal**, **Starlight Moss**, **Yggdrasil Golden Apples**, and **Prism Kelp**.
  - Breed Gen-2+ foals live (`B`) and inspect full chromosomes, allele codes, lineage, and diet composition (`G`).

## 100% Keyboard Controls

| Key | Action |
|---|---|
| `WASD` / `Arrow Keys` | Run freely across Yggdrasil or carve waves while surfing the Magic Turtle |
| `Shift` | Gallop / Surf Turbo Boost |
| `Space` | Jump / Wing-Glide / Magic Turtle Wave-Crest Aerial Launch |
| `I` | **Build Nuclear Plant / AI Data Center / Summon AI Boss** — poop-construct next mega-stage (requires 4 ☢️ Uranium or 4 🖥️ AI Cores from Magic Candies!) |
| `5` / `K` | **Poop Build** — place a `1m` (`4×4×4`) Concrete, Meta-Metal, Rainbow Brick, **☢️ Uranium-235 Rod**, or **🖥️ AI Server Rack** (Uranium near Boss = Critical Overload!) |
| `6` | Cycle build material (**Cocoa Concrete** / **Meta-Alloy Metal** / **Rainbow-Puff Brick** / **☢️ Uranium-235 Rod** / **🖥️ AI Server Rack**) |
| `7` | **Blueprint Stamp** — build Seawall, Ocean Arch Bridge, or Prism Watchtower |
| `8` / `J` | **Surf Magic Sea Turtle** — mount, summon, or dismount |
| `L` | Cycle Weather (*Sunlit Breeze* / *Rainbow Squall* / *Electric Rainbow Storm*) |
| `9` | Trigger a **7-Meter Rainbow Mega-Tsunami** |
| `V` | Summon a radial **Rainbow Wave Surge** |
| `X` | **Hoof Dig** — carve trenches, unearth treasures, and breach lakes/dams |
| `U` | **Water Spring** — summon pressurized flowing water that fills trenches & cascades off cliffs |
| `Y` | **Raise Spire** — hoof stomp raising a sculpted crystal & root pillar |
| `O` | **Diet Flora Bloom** — sprout Cocoa Puff shrubs, Rainbow Cereal basins, or glowing mushrooms |
| `M` | **Magic Map** — open the Interactive Magic World Atlas (select realms, set Sky-Beacon `Enter`, Bifrost Warp `Space`, zoom/pan) |
| `N` | **Randomize World** — generate a brand-new random seed (keeps Yggdrasil central at `(0,0)` & randomizes surrounding islands & Continent!) |
| `F` / `Enter` | Eat nearby Cocoa Puffs, Rainbow Cereal, Moss, Golden Apples, or Kelp (restocks build materials!) |
| `1` / `2` | Scatter **Cocoa Puffs** (`1`) or **Rainbow Cereal** (`2`) in front of your unicorn |
| `3` / `4` | **Herd Call** (`3`) / **Horn Magic Burst** (`4`) |
| `B` / `Tab` / `G` | **Breed Foal** (`B`) / **Switch Unicorn** (`Tab`) / **Diploid Genetics Inspector** (`G`) |
| `Q` / `E` / `R` / `Z` / Drag | Smoothly orbit and tilt camera |
| `Scroll` / `-` `=` | Smooth zoom from `2.8m` close-up to `78m` archipelago vista |
| `T` / `C` / `P` / `H` / `0` | Lighting Preset (`T`) / Camera Preset (`C`) / Snap-Center (`P`) / Photo Mode (`H`) / Mute Audio (`0`) |

## Build & Run Locally

```powershell
# Run Rust unit tests & rebuild site/unicorn_yggdrasil.wasm
cd unicorn-yggdrasil
cargo test --release
.\build-wasm.ps1

# Launch in browser (or double-click PLAY_UNICORN_FOREST.cmd at repo root)
python launch.py
```

## GitHub Pages Embed

The self-contained static bundle lives in `unicorn-yggdrasil/site/` (`index.html`, `styles.css`, `app.js`, `renderer.js`, `shaders.js`, `audio.js`, `unicorn_yggdrasil.wasm`) and deploys directly via `.github/workflows/unicorn-yggdrasil-pages.yml`:

```html
<iframe src="https://patrickdugan.github.io/JRPG/" width="1280" height="720" style="border:0;" allowfullscreen></iframe>
```
