# Yggdrasil Unicorn Forest — Rust WASM Micro-Voxel Simulation

A **100% keyboard-driven** micro-voxel photorealistic unicorn ecosystem, genetics, and diet simulation built in **Rust** compiled to **WebAssembly (`wasm32-unknown-unknown`)** with a zero-copy **WebGL2 HDR** browser renderer — ready for direct **GitHub Pages** hosting & `<iframe>` embedding (zero Three.js, zero npm runtime dependencies).

## Highlights

- **Ultra-Fine Micro-Voxel Yggdrasil Mountain (`18,022,400` micro-voxels at `0.25m` terrain / `0.058m` unicorn & `0.044m` food scale)**:
  - Towering braided **Yggdrasil World-Tree** with spiraling luminous golden sap veins, walkable Hollow Heart Sanctuary Arch, 6 massive walkable root buttresses plunging into the sea, and a multi-tier aurora canopy.
  - Terraced enchanted mountain forest with Sylvan Pines, Unicorn Cherry-Blossom trees, bioluminescent giant mushrooms, Prismatic Waterfall cascade, **Cocoa Puff Meadow**, and **Rainbow Cereal Dew-Glade**.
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
| `Q` / `E` (or `J` / `L`) | Smoothly orbit camera left / right |
| `R` / `Z` (or `I` / `K`) | Tilt camera pitch up / down |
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
