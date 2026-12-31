# HULK: ULTIMATE SMASH

A standalone **WebGL2** 3D open-world destruction sandbox imitating **Radical Entertainment's *The Incredible Hulk: Ultimate Destruction* (PS2, 2005)** — zero external runtime dependencies, desktop + mobile multi-touch + gamepad ready!

## Signature Hulk Mechanics
- **65m+ Super-Charged Hulk Leaps (`Hold SPACE`)** & **Atomic Air Drops (`C` / `Ctrl` mid-air)** that stamp ground craters and send nearby cars, tanks, and buildings flying.
- **Skyscraper Wall-Running & Wall-Kicks (`Hold SHIFT` into any building)** — scale towering steel skyscrapers and launch between rooftops.
- **Grab & Hurl Vehicles (`E` -> `J`/`LMB`)** — hoist sedans, taxis, and city buses overhead and hurl them with auto-target ballistic arcs to **swat Army Apache Gunships out of the sky**.
- **Iconic *Ultimate Destruction* Steel Boxing Gloves (`E` -> `X` or `F5`)** — rip a car in half and wear crumpled car halves on Hulk's fists for `2x` mega-smash combos!
- **Gamma Thunderclap (`K` / `RMB`)** — directional sonic blast that flips traffic, vaporizes incoming rockets, and damages towers.
- **Critical Mass Atomic Devastator (`V` / `R` at 100% Rage or `F6`)** — `40m` radioactive gamma blast obliterating entire Army squads.
- **12 Live Destructible Military Relay Towers & Gamma Fuel Silos** that crack and collapse into flying rubble.
- **Escalating Military Threat Levels 1–5**: Humvees, M1 Abrams Tanks, Apache Gunships, and the towering **4.4m IRON GUARDIAN MK-IV Hulkbuster Boss (`F4`)**.
- **3 Switchable Skins (`O`)**: Savage Gamma Green, Joe Fixit Gray, and Red Rage Titan; **4 Lighting Presets (`T`)**; optional **PS2 CRT Filter (`P`)**.

## Run & Verify
```powershell
# Run automated simulation tests (Node 22+)
node hulk-smash/tests/sim.test.mjs

# Play locally (or double-click PLAY_HULK_SMASH.cmd at repo root)
python hulk-smash/launch.py 8125 --lan
```
