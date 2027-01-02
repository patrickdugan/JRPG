# Journey to the Center of Arcanum (1935 High-Steam CRPG Sequel)

A spruced-up, painterly isometric CRPG fangame sequel to Troika Games' ***Arcanum: Of Steamworks and Magick Obscura*** — inspired by Troika's unproduced *Journey to the Centre of Arcanum* pitch and set **50 years after the crash of the IFS *Zephyr* (1935, Gilded-Age 1870s High-Steam era)** with moored **Vendigrothian Airships**, dynamic **Pneumatic Telegraph Contracts**, and a clean-room **GOG Arcanum `.DAT`/`.MES` Importer** bridge.

## Highlights

- **Spruced-Up Painterly HD Art (Zero External Runtime Deps)**:
  - **21 Custom WebP Assets (~700 KB total)**: Widescreen 1870s Tarant Borehole key art, **12 oil-painted Victorian CRPG portraits** (Human, Elf, Dwarf, Half-Orc Gentleman, Gnome, Franklin Payne, Lady Samantha Payne, Brother Aldous, Foreman Thorek, Mireille of Qintarra, Unit VII *"Pendulum"*, Arch-Inquisitor Vaelen), **4 subterranean biome banners**, and **4 seamless top-down painterly terrain textures** pre-baked into beveled high-DPI isometric diamonds.
  - **Dynamic Gaslamp & Bioluminescent Lighting**: Flickering amber gaslamps, glowing cyan mycelium spores, crackling Voltaic pylons, animated subterranean rivers, moored **Vendigrothian Airship (*V.A.S. Concord*)**, wrecked *Aether-Mole Mk. IV* drill, and the floating Concordium Planetary Heart.
- **Authentic *Arcanum* Systems — Smoothed for Modern Play**:
  - **6 Playable Races & 6 Backgrounds** (including *Beat with an Ugly Stick*, *Tarant University Alumnus*, *Disgraced Tulla Acolyte*, *Bates Factory Mechanic*, *Charlatan's Protégé*, *Heir of Caladon*) with genuine dialogue reactivity.
  - **Magick ↔ Technology Aptitude Meter (`-100` to `+100`)**: Amplifies spells or firearms/gadgets, causes arcane firearm misfires in strongly magickal hands, weakens magic on technological targets, and unlocks `[Magick]`, `[Tech]`, and `[Harmonic]` choices.
  - **Dual Combat Modes (`Space`)**: Switch seamlessly between **Real-Time with Pause (RTwP)** and classic **Tactical Turn-Based AP** combat.
  - **7 Spells & 8 Craftable Tech Schematics**: Cast *Harm*, *Minor Heal*, *Fireflash*, *Bolt of Lightning*, *Entangle*, *Shield of Force*, *Disintegrate* — or craft *Herbal Healing Salve*, *Molotov Cocktail*, *Balanced Sword*, *Fine Revolver*, *Voltaic Stun Grenade*, *Tesla Rod*, *Clockwork Arachnid*, and the *Vendigroth Null-Resonator*.
  - **3 Recruitable Companions**: *Brother Aldous* (pupil of Virgil), *Foreman Thorek Ironvein*, and *Unit VII "Pendulum"* (sentient Vendigrothian automaton).
  - **5 Interconnected Subterranean Strata & 3 Endings with Epilogue Slides**: *Tarant Borehole Outpost (0.2 mi)* → *Bioluminescent Mycelial Caverns (2.4 mi)* → *Sunken Vendigrothian Foundry (5.8 mi)* → *The Hollow Sea & Primeval Canopy (9.1 mi)* → *The Crucible of the Core (12.6 mi)*.
  - **1935 Pneumatic Telegraph Dynamic Contract Generator & *Tarantian Times* Broadsheet**: Pull multi-faction contracts that pay gold, shift aptitude, drop gear, and print live newspaper headlines.
  - **Procedural Victorian String Quartet Audio (`M`)**: Web Audio cello, viola, and violin chamber soundtrack shifting by subterranean biome.
- **Clean-Room GOG Arcanum `.DAT` / `.MES` Importer (`tools/gog_arcanum_importer.py`)**:
  - Rather than fighting Troika's brittle 2001 DirectDraw executable, this clean-room engine ships with an OpenMW-style `.DAT` (`1TAD`) and `.MES` parser so you can point it at your legally owned GOG *Arcanum* install and import classic world/lore tables as the foundation for the 1935 (+50yr) world & New Continent airship expansion.

## Controls

| Input | Action |
|---|---|
| `Left-Click` | Walk (A* pathfinding), talk to NPCs, loot chests, inspect setpieces, attack foes |
| `W A S D` / `Arrows` | Direct isometric movement |
| `Space` | Toggle **Real-Time (RTwP)** ↔ **Turn-Based AP** combat |
| `P` / `E` | Tactical Pause (`P`) • End Turn in Turn-Based Mode (`E`) |
| `1` – `6` | Quickbar Spells, Healing Salves, Grenades & Clockwork Arachnid |
| `C` / `I` / `J` | Character & Level-Up (`C`) • Pack & Schematics Workbench (`I`) • Journal, Telegraph & Airship Atlas (`J`) |
| `Scroll` / `+` `−` | Smooth camera zoom |
| `M` / `F5` | Toggle Victorian String Quartet (`M`) • Quick-Save (`F5`) |

## Run & Verify Locally

```powershell
# Run automated simulation, pathfinding, combat & 3-ending verification (Node 22+)
node journey-to-center-of-arcanum/tests/sim.test.mjs

# Launch locally in browser (or double-click PLAY_ARCANUM.cmd at repo root)
python journey-to-center-of-arcanum/launch.py

# Optional: inspect/import data from a local legally owned GOG Arcanum install
python journey-to-center-of-arcanum/tools/gog_arcanum_importer.py --inspect-only --gog-dir "C:\GOG Games\Arcanum"
```
