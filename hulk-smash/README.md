# HULK: ULTIMATE SMASH

A standalone **WebGL2** 3D open-world destruction sandbox imitating **Radical Entertainment's *The Incredible Hulk: Ultimate Destruction* (PS2, 2005)** — zero external runtime dependencies, desktop + mobile multi-touch + gamepad ready!

## Signature Hulk Mechanics
- **65m+ Super-Charged Hulk Leaps (`Hold SPACE`)** & **Atomic Air Drops (`C` / `Ctrl` mid-air)** that stamp ground craters and send nearby cars, tanks, and buildings flying.
- **Skyscraper Wall-Running & Wall-Kicks (`Hold SHIFT` into any building)** — scale towering steel skyscrapers and launch between rooftops.
- **Grab & Hurl Vehicles (`E` -> `J`/`LMB`)** — hoist sedans, taxis, and city buses overhead and hurl them with auto-target ballistic arcs to **swat Army Apache Gunships out of the sky**.
- **Iconic *Ultimate Destruction* Steel Boxing Gloves (`E` -> `X` or `F5`)** — rip a car in half and wear crumpled car halves on Hulk's fists for `2x` mega-smash combos!
- **Giant Gamma Hulk Hammer Special (`G` or `F8`)** — summon Hulk's colossal 3.6m titanium-concrete **Gamma War-Hammer**, unleash a **360° Whirlwind Spin-Slam** (`26m` shockwave shattering tanks, cars & towers), and wield 5 extended-reach Hammer swings!
- **Gamma Thunderclap (`K` / `RMB`)** — directional sonic blast that flips traffic, vaporizes incoming rockets, and damages towers.
- **Critical Mass Atomic Devastator (`V` / `R` at 100% Rage or `F6`)** — `40m` radioactive gamma blast obliterating entire Army squads.
- **12 Live Destructible Military Relay Towers & Gamma Fuel Silos** that crack and collapse into flying rubble.
- **Escalating Military Threat Levels 1–5**: Humvees, M1 Abrams Tanks, Apache Gunships, and the towering **4.4m IRON GUARDIAN MK-IV Hulkbuster Boss (`F4`)**.
- **3 Switchable Skins (`O`)**: Savage Gamma Green, Joe Fixit Gray, and Red Rage Titan; **4 Lighting Presets (`T`)**; optional **PS2 CRT Filter (`P`)**.

## Playable Iron Man MK-85 Mode (`[I]` / `F7`)
Swap seamlessly between **THE HULK** and **IRON MAN** anytime (or launch straight into Iron Man Mode from the title screen):
- **3D Repulsor Flight & Supersonic Mach Afterburner (`SPACE` Ascend, `C`/`Ctrl` Descend, `WASD` + `SHIFT` Mach ~245 KPH)** with banking jet pose, glowing boot/palm plasma jets, and translucent Mach shock cone.
- **Dual Palm Repulsor Blasts (`LMB` / `J`)** with magnetic auto-lock onto ground armor, gunships, and destructible towers.
- **6x Homing Shoulder Micro-Missile Salvo (`RMB` / `K`)** that arcs out and tracks circling Apache Gunships and military units.
- **3-Point Iron Man Superhero Landing Dive-Slam (`E` / `F` mid-air)** that crashes downward with a cyan/gold shockwave crater.
- **Arc Reactor Chest Unibeam Mega-Laser (`V` / `R` at 100% Arc Reactor or `F6`)** — continuous piercing plasma beam that slices through towers and bosses.
- **Iron Man vs. Savage Hulk Boss Showdown (`F4` in Iron Man Mode)** — face a leaping, boulder-hurling **3.6m Rampaging Savage Hulk** boss across two rage phases!
- **3 Switchable Armors (`O`)**: MK-85 Crimson & Gold, War Machine Gunmetal, and Stealth Midnight Cobalt + full **J.A.R.V.I.S.** cyan/gold HUD theme.

## Rust + WebAssembly Engine, Chromebook Mode & GitHub Pages
- **Zero-GC Rust WASM Kernel (`src/lib.rs` -> `site/hulk_smash_wasm.wasm`)**: Compiled to `wasm32-unknown-unknown` with `opt-level = "z"` and LTO. Runs spatial AABB raycasting, rooftop queries, zero-GC particle/rubble simulation, camera frustum + LOD culling, and shared linear-memory 4×4 TRS matrices natively in WebAssembly.
- **Chromebook Auto-Optimization (`⚡ Fast [F10]`)**: Auto-detects ChromeOS (`CrOS`), SwiftShader, low-power Intel UHD / ARM Mali GPUs, and `<=4` core devices to disable the heavy `2048px` shadow pass, enable Early-Z Sky Dome occlusion, cap DPR + enable Adaptive Dynamic Resolution Scaling, throttle 2D minimap uploads (`12 Hz`), and use 8-triangle spark geometry. Press **`F10`** anytime to cycle `Fast` / `Med` / `High`.
- **GitHub Pages CI/CD**: `.github/workflows/hulk-smash-pages.yml` compiles Rust -> WASM, runs `cargo test --release` & `node hulk-smash/tests/sim.test.mjs`, and deploys `hulk-smash/site` directly to GitHub Pages.

## Run & Verify
```powershell
# Compile Rust WASM kernel & run native Rust tests
cd hulk-smash && cargo test --release && cargo build --release --target wasm32-unknown-unknown
copy target\wasm32-unknown-unknown\release\hulk_smash_wasm.wasm site\hulk_smash_wasm.wasm

# Run automated JS + WASM simulation tests (Node 22+)
node hulk-smash/tests/sim.test.mjs

# Play locally (or double-click PLAY_HULK_SMASH.cmd at repo root)
python hulk-smash/launch.py 8125 --lan
```
