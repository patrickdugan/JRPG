# Alpha Testing Guide — Bells of the Black Chrysanthemum

Welcome to the Alpha test of **Bells of the Black Chrysanthemum**, a gothic historical-fantasy party JRPG combining top-down chapter exploration with side-view real-time action combat.

This build is **feature-complete across all 11 chapters** (60 campaign scenes, 40 branching Storyworld scenes, 48 levels, 23 authored encounters, Camp & Loadout, and Credits). Your playthrough helps evaluate clarity, pacing, combat feel, controls, difficulty, and readability before final art/audio lock.

---

## 1. How to Launch

You only need **Python 3** and a modern desktop or mobile browser (Chrome, Edge, Firefox, or Safari). No packages or build steps are required.

### Option A — Full Campaign (Recommended for General Alpha Testers)

- **Windows:** Double-click **`PLAY.cmd`** in the repository root.
- **macOS / Linux / terminal:**
  ```bash
  python3 game/tools/launch-game.py
  ```
- Opens `http://127.0.0.1:8642/index.html`.
- Progress saves automatically in your browser at that address. Always launch through `PLAY.cmd` / `launch-game.py` so your browser keeps the same save origin (`127.0.0.1:8642`).
- Choose **New Game** for a fresh run, **Continue** to resume, or **Combat Slice** for a standalone 15-minute combat test that never touches your campaign save.

### Option B — Blind Opening Playtest (30–45 Minute First-Play Gate)

If you have **not** read the design documents and want to run the structured opening-through-Mateus blind test:

- **Windows:** Double-click **`PLAYTEST_OPENING.cmd`**.
- **macOS / Linux / terminal:**
  ```bash
  python3 game/tools/launch-opening-playtest.py
  ```
- Play until the game announces that the opening is complete, then fill out and download the in-game `bells-opening-playtest-*.json` receipt before closing the tab.

### Option C — 15-Minute Combat Vertical Slice

Launch via Option A and click **Combat Slice** on the title screen (or open `http://127.0.0.1:8642/action-slice.html`). Pick any two fighters (`Ren`, `Nikola`, `Mateus`, `Miyo`) and play through two skirmishes, Aya's sanctuary, and the Tithe Hound boss without affecting campaign saves.

---

## 2. Controls Quick Reference

### Story & Dialogue
- **`N`** or **Continue dialogue**: advance one line
- **`1`–`9`** or click: select a dialogue or Storyworld choice

### Field Exploration (`campaign.html`)
- **`W A S D`**: move orthogonally · **`Q E Z C`**: move diagonally
- **`X`** or **`Enter`** (or on-screen interact button): interact with the gold objective marker, witnesses, loot, or exits

### Side-View Action Combat (`action-campaign-battle.html`)
- **Move:** `←` `→` or `A` `D` (double-tap `←`/`→` or press `Q`/`Shift` to dash)
- **Jump / Slide:** `Space` or `W` jump · `↓`+`Space` or `S` slide
- **Weapon / Art:** `Z` or `J` weapon · `X` or `K` art
- **Maneuvers:** `↑`+`Z` or `U` rising maneuver · `↓`+`Z` or `I` air descent
- **Holy Subweapons:** `↑`+`X` or `V` Throwing Cross · `↓`+`X` or `C` Holy Water
- **Objective Action:** hold `E` at marked objective anchors
- **Tag / Duo Combo:** `Tab` swap controlled fighter · `L` Hunter–Priest duo combo (when Nikola & Mateus are deployed and nearby)
- **Pause / Restart:** **`Esc`** or **`P`** (or Pause button) pauses simulation and timer · **`R`** restarts the encounter
- **Gamepad:** Standard controllers are supported (`A` jump, `B` objective, `X` weapon, `Y` art, `LB` combo, `RB` tag, `LT` slide, `RT` dash, `Start` pause).
- **Touch:** On touch devices, on-screen controls appear below the arena automatically.

### Sound
- Every playable page (Title, Campaign, Action Battle, Combat Slice, Camp, Credits) includes a **Sound: Off/On** toggle and **Volume** slider. Click **Sound: Off** once per page to enable synthesized music and combat cues.

---

## 3. What to Test & Known Alpha Scope

### Ready to Evaluate Now
1. **First-time comprehension:** Do you always know what to do next in dialogue, on the field map, in Camp, and in every battle?
2. **Action combat feel & readability:** Are attack commitments, cooldown timers, enemy telegraphs, poise pips, interrupts/staggers, boss phases, and the **Read This Fight** coaching cards clear and fair?
3. **Pacing & narrative:** How does the balance of reading, field traversal, Camp conversations/loadout, and action fights feel across chapters?
4. **Stability & saves:** Does progress survive browser reloads, page transitions (Campaign ↔ Battle ↔ Camp ↔ Credits), and pausing?

### Known Provisional Alpha Boundaries (Not Bugs)
- **Audio is procedural Web Audio synthesis:** Authored orchestral/acoustic recordings and voice acting are scheduled for later production phases.
- **Default visuals are deterministic pixel art:** Opt-in HD painted sprites/boss art (`?art=hd`) remain in separate visual-review lanes and are not yet default.
- **Tactical combat rollback:** If you want to compare or bypass an action battle using the legacy turn-based engine, append `?legacyBattle=1` to `campaign.html` (`?legacyBattle=0` returns to action combat).
- **Human duration & external cultural/accessibility reviews:** Five-hour narrative duration proof, external historical/cultural review, and screen-reader/assistive-technology testing remain open post-Alpha gates.

---

## 4. Reporting Bugs & Exporting a Save Snapshot

If you hit a bug, softlock, confusing objective, or balance wall:

1. Note the **scene/encounter name**, **browser & OS**, and **what you tried**.
2. Open browser DevTools (`F12` → Console) if possible and note any red error text.
3. **Export a save snapshot** (optional, very helpful for reproducing mid/late-game bugs):
   - Open `http://127.0.0.1:8642/campaign.html?dev=1`
   - Click **Export autosave** in the top bar to download `bells-recovery-*.json`
   - Attach that JSON file with your report (it is continuity-only and can be imported back via **Restore autosave…**).

---

## 5. Alpha Feedback Questions

After your session, please share brief notes on:

1. **Where did you play up to?** (e.g., Combat Slice, Opening through Mateus, Chapter X, Full Campaign)
2. **Clarity:** Was there any point where you stalled for 30+ seconds unsure what to do next?
3. **Combat:** Which fight felt best, and which fight felt most confusing, unfair, or too easy?
4. **Controls & UI:** Did keyboard, gamepad, or mobile layout ever get in your way?
5. **Story & pacing:** Which moment or character stood out most, and where did dialogue feel too dense?
6. **Would you keep playing another hour?** Why or why not?
