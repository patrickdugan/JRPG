# Yggdrasil Unicorn Forest — Rust WASM Micro-Voxel Simulation

A **100% keyboard-driven** micro-voxel photorealistic unicorn ecosystem, genetics, and diet simulation built in **Rust** compiled to **WebAssembly (`wasm32-unknown-unknown`)** with a zero-copy **WebGL2 HDR** browser renderer — ready for direct **GitHub Pages** hosting & `<iframe>` embedding (zero Three.js, zero npm runtime dependencies).

## Highlights

- **Expanded Randomized Chunked Micro-Voxel Archipelago (`44,957,696` micro-voxels at `0.22m` across `1,372` `32³` chunks)**:
  - **5 Randomized World Themes** (`N` key or `?seed=12345`): *Emerald Yggdrasil Spire*, *Sakura Blossom Archipelago*, *Amethyst Crystal Caldera*, *Aurora Frost-Peak Sanctuary*, and *Cocoa-Prism Root Atoll*.
  - Towering braided **Yggdrasil World-Tree** with glowing sap veins, walkable Hollow Heart Sanctuary Arch, 6 massive root buttresses + walkable root bridges out to **outer satellite sea-stack islets**, carved subterranean **Crystal Grottos**, coastal crystal sea-arch, **1–3 randomized waterfalls**, and geothermal rainbow springs.
- **Real-Time Hoof Digging, Water Flow & World Transforms (`< 2ms` incremental Rust chunk re-meshing)**:
  - **`X` (Hoof Dig)**: Animated front-hoof pawing carves real micro-voxel craters/trenches, unearths buried **Cocoa Puff truffles**, **Rainbow Cereal pearls**, and **Crystal Geodes**, and triggers automatic seawater seepage near the coast.
  - **`U` (Water Spring)**: Conjures cellular flowing rainbow-turquoise water that runs downhill, fills hoof-dug trenches, and cascades off cliffs into sparkling waterfalls.
  - **`Y` (Raise Spire)**: Hoof stomp erupts a sculpted crystal-and-root pillar (build ocean bridges or ramps).
  - **`O` (Diet Flora Bloom)**: Grows live micro-voxel Cocoa Puff shrubs, Rainbow Cereal crystal basins, or glowing bioluminescent mushrooms matching your active diet.
  - **Interactive Water Effects**: Expanding concentric rainbow splash ripple rings in the ocean shader + animated water flow streaks + spray particles whenever unicorns wade, jump, dig, or summon springs.
- **Scroll & Explore**: Mouse wheel / trackpad **scroll zooms smoothly** (`2.4m` macro close-up to `66m` archipelago overview), optional drag-orbit alongside 100% keyboard controls, plus a **Free Explore Camera (`C`)**.
- **Photorealistic WebGL2 HDR Lighting**:
  - Physically-motivated Rayleigh & Mie atmospheric sky, solar corona, drifting sunlit clouds, stars, and **Aurora Borealis** ribbons.
  - `2048×2048` 16-tap rotated Poisson PCF soft shadows, 4-corner baked voxel ambient occlusion, per-micro-voxel chamfered bevel edge catchlights, backlit canopy subsurface scattering, 16 real-time dynamic point lights, underwater rainbow caustics, volumetric crepuscular god-rays, multi-pass HDR bloom, and ACES filmic tone mapping.
- **5 Distinct Diets (including Cocoa Puffs & Rainbow Cereal)**:
  - **Cocoa Puffs**: Bumpy chocolate micro-voxel puff clusters -> *Cocoa Zoomies* stamina surge, warm cocoa-gold coat adaptation, chocolate crumb bursts.
  - **Rainbow Cereal**: Hollow frosted 6-color micro-voxel torus O-rings -> *Rainbow Sugar-Rush* top gallop speed, air-lift jump boost, iridescent shimmer, washes ashore during Rainbow Wave surges.
  - **Starlight Moss**, **Yggdrasil Golden Apples** (awakens rare genetic mutations!), and **Prism Kelp** (*Wave-Stride* surf agility).
- **Diploid Mendelian + Polygenic Unicorn Genetics (10 Loci)**:
  - Heritable Coat Pigmentation, Coat Patterns, Iridescent Sheen, 6 sculpted micro-voxel Horn geometries, Mane/Tail Chromatics, 3 articulated Wing morphologies, Stature, Horn Light Hue, Bioluminescence, and Diet Affinity.
  - Breed Gen-2+ foals live (`B` key) and inspect full chromosomes, allele codes, lineage, and diet composition (`G` key).
- **Infinite Rainbow Ocean & Rainbow Wave Surges**:
  - Shared Rust/GLSL Gerstner iridescent ocean waves with prismatic Fresnel reflections, coastal surf foam, and sweeping **Rainbow Wave Surges** (`V` key or automatic tide cycle) that wash fresh **Rainbow Cereal** onto the Yggdrasil beaches.

## 100% Keyboard Controls

| Key | Action |
|---|---|
| `WASD` / `Arrow Keys` | Run & steer across Yggdrasil mountain, root bridges, and rainbow surf |
| `Shift` | Gallop / Sprint (diet-infused hoof spark trails) |
| `Space` | Jump (hold midair to Wing-Glide or Rainbow Cereal Sugar-Float) |
| `Q` / `E` (or `J` / `L`) / Drag | Smoothly orbit camera left / right |
| `Scroll` / `-` `=` (`[` `]`) | Smooth zoom from `2.4m` close-up to `66m` archipelago overview |
| `R` / `Z` (or `I` / `K`) | Tilt camera pitch up / down |
| `X` | **Hoof Dig** — carve real micro-voxel pits/trenches, unearth treasures & seawater seepage |
| `U` | **Water Spring** — summon cellular flowing water that fills trenches & cascades off cliffs |
| `Y` | **Raise Spire** — hoof stomp raising a sculpted crystal & root pillar |
| `O` | **Diet Flora Bloom** — sprout Cocoa Puff shrubs, Rainbow Cereal basins, or glowing mushrooms |
| `N` | **Randomize World** — instantly generate a brand-new Yggdrasil archipelago seed & theme |
| `F` / `Enter` | Eat nearby Cocoa Puffs, Rainbow Cereal, Moss, Golden Apples, or Kelp |
| `1` | Scatter **Cocoa Puffs** in front of your unicorn |
| `2` | Scatter **Rainbow Cereal** rings in front of your unicorn |
| `3` | **Herd Call** — sing to gather & bond nearby unicorns |
| `4` | **Horn Magic Burst** — diet-infused radial magic pulse |
| `B` | **Court & Breed** with a nearby adult unicorn -> spawns a diploid Gen-2+ foal! |
| `Tab` | Switch active playable unicorn (possess any herd member or bred foal) |
| `V` | Summon a **Rainbow Wave Surge** across the Rainbow Ocean |
| `G` | Open keyboard-navigable **Diploid Genetics & Herd Lineage Inspector** (`↑`/`↓`, `Enter`, `Esc`) |
| `T` | Cycle photorealistic lighting (`Golden Sunbeams`, `Dawn Mist`, `Midday Crystal`, `Prism Sunset`, `Aurora Midnight`, `Live Cycle`) |
| `C` | Cycle camera preset (`Cinematic Follow`, `Close-Up`, `Yggdrasil Vista`, `Orbital Showcase`) |
| `H` | Toggle HUD for pure photorealistic photo mode |
| `M` / `N` | Mute / unmute procedural Web Audio soundscape |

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

The self-contained static bundle lives in `unicorn-yggdrasil/site/` (`index.html`, `styles.css`, `app.js`, `renderer.js`, `shaders.js`, `audio.js`, `unicorn_yggdrasil.wasm`) and can be deployed directly via `.github/workflows/unicorn-yggdrasil-pages.yml` or embedded in any webpage:

```html
<iframe src="https://patrickdugan.github.io/JRPG/" width="1280" height="720" style="border:0;" allowfullscreen></iframe>
```
