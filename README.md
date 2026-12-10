# Bells of the Black Chrysanthemum

An original, gothic historical-fantasy action JRPG set in a fictionalized early Edo Japan, where a vampiric Shogun turns persecution into a supernatural order. It combines top-down party exploration with side-view real-time combat, free movement, committed attack animations, post-animation cooldowns, and readable elemental detail.

## Roster, art streams, and verifier posture

The **[Roster Keystone](ROSTER_KEYSTONE.md)** ([`assets/art/roster-keystone/roster.json`](assets/art/roster-keystone/roster.json)) is the authoritative 62-identity production ledger (7 playable party, 28 regular enemies, 7 named bosses, 4 Kurozane forms, and 16 civilian NPC roles), tracking canonical pixel suites alongside opt-in candidate streams and explicit human-review gates:

- **Opt-in `?art=hd` painted & source-derived combat motion ([`docs/48`](docs/48-hd-paint-engine.md)–[`docs/49`](docs/49-hd-motion-inbetweens.md), [`docs/52`](docs/52-hd-boss-vfx.md)–[`docs/53`](docs/53-hd-boss-final-four.md)):** `game/hd-painted-animation.mjs` and `game/hd-painted-motion.mjs` drive six-pose 2304×384 painted sheets and 24-frame WebP motion strips on demand, including phase-bound Kurozane `court`/`bell`/`dawn` form selection (`game/hd-kurozane-phase.mjs`), **16 Git-committed source-derived regular enemies / 160 WebP clips / 3,840 frames** (`overlay-missing-v1`), **144 committed six-boss HD presentation VFX cels** (`hd-boss-vfx-v1`), and **seven checksummed named-boss HD candidate intakes** (standalone 1536×1024 paintings for Captain Kaji, Widow of Fog, Furnace Abbot, and Ujiro; ~128 px comparison-poster extractions flagged for standalone repaint on Bell Warden Chiyo, Lady Enma, and Yearless Bell). All HD candidates remain subordinate to the canonical 20–30-frame pixel suites (`party-animation-suite-v2`, `boss-animation-suite-v2`, `kurozane-boss-clips-v2`) and hold `visualApproval: pending`.
- **July concept recovery, 62-actor Gothic SVG studies, and Voice Lab ([`docs/44`](docs/44-voice-audition-handoff.md)–[`docs/46`](docs/46-svg-motion-cells.md)):** original July 2026 character/world PNG blobs (`july-illustrations-v1`), **69 vector-native Gothic SVG strips / 686 cells** across all 62 identities (`svg-cel-suite-v1`), and the 27-line synthetic EN/JA *Last Command* prototype (`voice-prototype-v1`, non-shippable pending human actors and native Japanese direction) are wired into dedicated browser review desks: [source-derived motion](game/hd-source-derived-review.html), [boss HD VFX](game/hd-boss-vfx-review.html), [Gothic SVG studio](game/svg-motion-studio.html), [July illustration archive](game/illustration-review.html), and [Voice Lab](game/voice-lab.html).
- **Production DAG (`jrpg-verifiers-v2`):** **29/32 nodes verified**, `1` optional teaser planned, and `2` human-gated nodes (`qa.final-playtests`, `qa.release-readiness`) kept honestly `partial` while contractor execution follows the [staffing and contractor plan](docs/56-staffing-and-contractor-plan.md).

## Play

For Alpha testers, start with the **[Alpha Testing Guide](ALPHA_TESTING.md)** (quick-start, controls, known Alpha scope, save export, and feedback prompts).

Double-click **`PLAY.cmd`** (Windows; needs Python 3 on PATH or `py -3`) or run `python game/tools/launch-game.py`. It serves the game at `http://127.0.0.1:8642/index.html` and opens the title screen. Progress saves automatically in your browser at that address, so always launch the same way. Choose **New Game** for a fresh run, **Continue** to resume, or **Combat Slice** for a 15-minute standalone playtest. For the blind opening test, double-click **`PLAYTEST_OPENING.cmd`**.

| Where | Keys |
| --- | --- |
| Story | `N` or *Continue dialogue* advances lines; `1`–`9` or click a choice button to choose |
| Field | `W` `A` `S` `D` move · `Q` `E` `Z` `C` diagonals · `X` or `Enter` interact; follow the gold objective marker |
| Battle | `←`/`→` or `A`/`D` move · `Space` or `W` jump · `Z`/`J` weapon · `X`/`K` art · `C` Holy Water · `V` Throwing Cross · `Q`/`Shift` dash · `S` slide · `U`/`I` rising and diving maneuvers · `L` duo combo · `E` hold an objective action · `Tab` swap fighters · `Esc`/`P` pause · `R` restart. Hits during an enemy's wind-up drain poise and stagger it. A standard gamepad (`Start` pauses) and touch controls also work. |

A complete story run takes a few hours. Finishing the story unlocks **Finish the journey** on the Credits page; the five-hour clean-run proof receipt is a separate developer measurement (`?dev=1`) and never blocks the ending.

## Current milestone

Side-view real-time action is now the canonical campaign combat route. The [integrated action campaign battle](game/action-campaign-battle.html) runs all real encounters and authored side-view stages with free movement, grounded jumping, fixed attack commitments, visible post-animation cooldowns, level-scaled timer recovery, typed damage, deterministic companions/enemies, cooldown-preserving party switching, authored enemy AI priority tables, neutral-chip and wind-up poise interrupts, exact world-hitbox telegraphs, simulation-preserving hit-stop and boss phase beats ([`docs/42`](docs/42-combat-feel-pass.md)), tiered readable enemy tells and 160 ms jump/input leniency buffers ([`docs/43`](docs/43-timing-windows-pass.md)), shipped 20–30-frame party/boss pixel clips (`party-animation-suite-v2`, `boss-animation-suite-v2`, `kurozane-boss-clips-v2`), 20 side-view backdrops, 28 objective sprite kinds, Storyworld context, active-play telemetry, and atomic campaign settlement. All 18 objective families are authoritative, including escort/incapacitation tokens, protected scenery, countdown extractions, and attackable phase objects. Authored pulls, pushes, statuses, summons, weak points, defensive windows, Mateus's 25% Blood Ward, and typed HP/cadence boss phases execute through deterministic action seams. Nikola and Mateus can perform Black Sun Concord as an atomic two-character cast while retaining each typed hit and native cooldown. The complete tactical controller remains available as the explicit per-tab rollback at `campaign.html?legacyBattle=1`.

The repository now has a playable campaign spine alongside the deliberately small **FP-0 Combat Proof**. The Campaign Atlas contains 60 authored campaign scenes and 40 Storyworld scenes, for a 100-scene catalog. A complete nonlinear run now plays 76 scenes on Ash or 77 on Salt/Paper. The Act III war table selects three of four regional operations, changes their order, skips the fourth operation and its owned Storyworld cluster, drives an exact eight-sequence Act III plan, chooses one of three playable Act IV approach maps, and feeds explicit Act V surrender/civil-war parameters. All four operations now own a decision cluster, so every route plays eleven decisions and eleven consequences. Every Act III–IV decision reaction reads at least four prior threads and every consequence reaction reads four, converting consent, evidence, accountability, and care into evacuation, Oni disruption, bell intelligence, garrison defection, and succession capacity. The balance audit measures immediate effect-vector separation, cumulative path travel, endpoint displacement, route/ending centroid distance, and inclination margins rather than relying only on ending frequency. Lady Enma of Ash escalates through three boss fights before a dedicated spool records death, rotating custody, or a revocable negotiated defection. The final after-boss cluster, **The Last Command**, carries five confrontation tactics through thirteen dramatic flows into four political endings: Kurozane's living abdication under mortal custody, public abdication followed by witnessed seppuku at dawn, a prepared execution that preserves civil command, or an unprepared execution/failed parley that mobilizes the succession vacuum into civil war. The rare confession performs an exact reversal of Kurozane’s accumulated pride; ordinary histories use bounded inclination nudges. Exact options, deterministic reactions, bounded state effects, route-aware receipts, and later battle-context cards persist under the clean run. The authored catalog still gates at 23 explicitly bound encounters and 34 tested conditional route chains. Exact collision-aware exploration drives nearby interactions, timed and conditional hazards, placed encounter triggers, field loot, and conditional exits from level data.

The ordinary New Game has an explicit five-hour minimum receipt profile whose scene denominator changes with the selected route: 54–55 campaign scenes and exactly 22 played Storyworld scenes. Credits cross-check that exact Salt, Ash, or Paper schedule against the strict Storyworld authority and refuse omitted, missing, late-coverage, stale-run, or mismatched decisions. The current 341.969-minute projection combines all 60 authored campaign beats with the longest path through all twelve clusters; it is retained only as a full-catalog diagnostic ceiling, not a selected-route duration claim. The existing 215-activity route—13 finite side quests, 18 witness chronicles, 90 companion talks, 30 party councils, 60 public archive records, and four repeat circuits—remains an optional completionist ledger with its separate 20-hour verdict. It does not block narrative progression or ordinary credits.

Release verification covers the integrated game suite plus 7/7 repo verifiers; exact current counts and delivery bytes are recorded in the QA report. The installed-Chrome action proof covers both isolated and canonical contexts: movement during cooldown, linked-art lifecycle, empty laboratory storage, a no-restart level-one teaching victory through visible controls, and committed advancement/loadout/playtime/run-receipt authorities before Continue unlocks, with empty console/page/HTTP error arrays. The rendered-route driver now defaults to canonical action combat and retains `--legacy-battle` only as an explicit rollback. Its current rendered-control receipt advances clean run `e8ee6b00` through all 18 opening beats, the required after-boss Storyworld consequence, and all seven action encounters to the Chapter 3 handoff with zero restarts and empty browser-error arrays. The early fights deploy Ren with Aya healing from visible reserve; Nikola's arrival introduces the two-character tag formation, and Mateus reaches his authored third phase before surrendering alive. A fresh rendered-control action route on 2026-10-12 now reaches Story complete and Credits with 21 action battles, one restart, and empty browser-error arrays; the Credits seal stays closed at the five-hour floor ([receipt](docs/41-action-route-playthrough-receipt.md)). The human opening-timing receipt remains open. All 19 legacy combat boards and the party field/combat/portrait/roster, regular-enemy, boss, and nine-family delivery/essence VFX suites are deterministic, editable, manifested, dimension-gated pixel art with procedural/generic fallbacks. An original deterministic 20-frame, 320×180 Campaign panorama atlas maps 20/20 scene backdrops across all 60 authored beats through exact beat-ID and level compatibility; it is decorative only, and unknown, mismatched, undecoded, or wrong-size art fails closed to a code-native fallback. Party field art contains 98 unique frames, including a second phase for every member and direction; the level-formation-owned selector makes all seven rows reachable where present, and successful persisted moves now draw the remaining formation along a bounded ephemeral trail without creating occupied simulation tiles or save data. A 19-frame transparent terrain suite covers the default floor and every authored tag across all 48 levels without taking collision authority. The status suite supplies 18 lifecycle frames; Camp exposes one distinct icon for each of 26 live items, including Miyo's Fourfold Weather Ruler, while Battle reuses River Salve's frame from that atlas. The expanded NPC suite contains 16 explicit community roles with idle and gesture poses, for 32 deterministic runtime frames. Nine singleton level contacts and four named side-story contacts use explicit roles; 37 interviews remain deliberately generic, and reduced motion freezes gesture animation on idle. Collective and ambiguous targets retain geometry. An exact 115-entry English interaction-copy catalogue keeps save-stable IDs internal and supplies authored labels, blocked/repeat text, completions, and the one field choice.

Battle feedback remains presentation-only: movement, blocked cells, selected targets, real Recovery locks, Tempo readiness, Guard, Analyze, objectives, authored status lifecycles, actor recovery/defeat poses, distinct victory/defeat accents, and exact Crimson Litany telegraph-evasion cues do not change simulation or input authority. Exact typed damage flyouts publish damage or restored HP plus WEAK, RESIST, IMMUNE, ABSORB, GUARD, WARD, and delivery/Essence percentages from corroborated engine events across manual and Auto-Grind paths. The published-line evasion cue is derived only from typed published-target and hit-target sets; it remains distinct from stance Dodge.

Campaign stance Dodge is live as a deterministic pre-commit: it guarantees a miss from the next incoming art whose catalogue record contains the exact boolean `dodgeable: true`. Eligibility is never inferred from delivery, Essence, shape, or prose. Dodge has base Recovery 1 and no Spirit cost; equipped loadout and active status Recovery modifiers still apply, with a minimum final Recovery of 1. A non-dodgeable art, status resolution, or attack against another actor leaves the stance intact. Guard and Dodge replace one another when committed. Neither command nor evasion changes the actor's simulation cell or creates a real-time response window. Persistent code-native chevrons and the existing authored move pose carry the presentation; no bespoke Dodge bitmap is claimed. Current deterministic repeat traces reach dodgeable enemy arts in six encounters, which does not establish balance or human feel.

Campaign Item is live for the deliberately narrow River Salve contract. The native `I` command targets any living deployed ally at any distance, restores at most the authored 80 HP, and commits base Recovery 2 with the existing loadout/status modifiers and a one-pulse floor; it spends no Pace or Spirit, does not revive, and leaves Guard/Dodge stance unchanged. Invalid and no-effect attempts are nonmutating. Stock is attempt-local until victory, so defeat, restart, or reload cannot persist a debit; victory nets consumption, encounter rewards, and surviving HP into one loadout revision inside the existing compensating cross-authority transaction. Auto-Grind never chooses Item. MP, Spirit, and cleanse consumables remain Camp-only until those resource/status authorities are reconciled. Remaining combat/scene in-betweens, alternate action facings, full NPC character packages, and subjective/cultural review remain incomplete.

The prior 154-second isolated Chrome gate on narrative run prefix `0e7e0b72` covers the prior art, combat, responsive, reduced-motion, semantic, denied-storage, and cross-page checks plus a rendered `sw3` pre-boss lock, entry and consequence choices, ordered Storyworld/receipt mirroring, and exact 14-authority recovery restoration. Its predecessor zero-hour narrative setup left Credits active and disabled for `active-playtime-incomplete`; the current smoke source is updated for the 77-scene Salt route and 22 played Storyworld scenes but has not yet been rerun after this balance wave. Schema-v3 evidence must retain `durationProven: false` and `releaseTargetProven: false`, and the optional 215 ledger cannot become a narrative gate. This remains a bounded smoke, not a current full-route or five-hour playthrough. Separately, the rendered-control-only route on recorded runtime `d45dfb2` completed the older 60/60-scene, 215/215-activity route and 23/23 first clears on clean run `ec3182b2-73b3-4b83-90b1-79a740e036ed`, then sealed Credits. Its [schema-v2 evidence](docs/rendered-route-playtest-evidence.json) is byte-canonical and signature-valid (`fnv1a32:31d04d74`; SHA-256 `BDF021E41DC7DBD42948756D19DEC25E5BB25B682BB5874B19CB9F5366BAA57A`) with zero unattributed time and empty browser-error arrays. That locked route predates the current Storyworld, narrative-profile, formation-follow, interaction-copy, typed-damage-outcome, Campaign Dodge, Campaign Item, and scene-backdrop waves and does not cover them. It records 1,693,181 ms of automated active control time and `durationProven: false`; recovery checkpoints remain continuity-only (`recoveryOnly: true`, `proofClaimed: false`).

## Scope guardrails

- Chapter-based town / route / dungeon JRPG progression in the 16-bit console tradition.
- Not a metroidvania: no ability-gated backtracking loop or open-ended castle crawl is required for the core game.
- Side-view real-time battle: free movement, jump, wind-up, one active hit, animation recovery, post-animation cooldown, defense, and elemental matchup matter.
- All characters, art, and lore are original. The European apostate priest is an original fictional character rather than an actor likeness or a film adaptation.

## Production documents

- [Milestone roadmap](docs/00-production-roadmap.md)
- [Vision document](docs/01-vision-doc.md)
- [Technical GDD](docs/02-technical-gdd.md)
- [Story beats](docs/03-beats-outline.md)
- [Detailed outline](docs/04-detailed-outline.md)
- [Art direction](docs/05-art-direction.md)
- [Master asset list](docs/06-master-asset-list.md)
- [First-playable QA card](docs/07-first-playable-qa.md)
- [Complete art asset inventory & gap ledger](docs/59-art-asset-inventory.md)
- [Internal visual teaser shot list](docs/60-internal-teaser-shot-list.md)
- [Campaign content pipeline](docs/08-campaign-content-pipeline.md)
- [Level and encounter bible](docs/09-level-and-encounter-bible.md)
- [Animation bible](docs/10-animation-bible.md)
- [Build QA report](docs/11-build-qa-report.md)
- [Progression and save contract](docs/12-progression-save-contract.md)
- [Advancement and runtime pacing](docs/13-advancement-and-runtime-pacing.md)
- [Optional-content and side-quest ledger](docs/14-sidequest-ledger.md)
- [Content-volume and duration evidence](docs/15-content-volume-and-duration-evidence.md)
- [Companion conversation bible](docs/16-companion-conversation-bible.md)
- [Public archive bible](docs/17-public-archive-bible.md)
- [Party council bible](docs/18-party-council-bible.md)
- [Human full-route playtest protocol](docs/19-human-playtest-protocol.md)
- [Historical and cultural audit note](docs/20-historical-cultural-audit.md)
- [Takamine battle-environment production brief](docs/21-takamine-battle-environment-brief.md)
- [Storyworld sequence production map](docs/22-storyworld-sequence-production-map.md)
- [Current-build accessibility audit](docs/23-current-build-accessibility-audit.md)
- [External cultural review packet](docs/24-external-cultural-review-packet.md)
- [Combat balance audit](docs/25-combat-balance-audit.md)
- [Real-time action-combat pivot](docs/26-real-time-action-combat-pivot.md)
- [Action-route balance receipt](docs/27-action-route-balance-receipt.md)
- [Opening-slice blind playtest protocol](docs/28-opening-slice-blind-playtest.md)
- [Opening-slice rendered route receipt](docs/29-opening-slice-route-receipt.md)
- [Lady Enma recurring antagonist](docs/32-lady-enma-recurring-antagonist.md)
- [Miyo Senda — Fourfold Weather Scholar](docs/33-miyo-senda-fourfold-weather-scholar.md)
- [Act I — The Hidden Shore](docs/34-act-i-the-hidden-shore.md)
- [Act II — The Bishop Beneath the Bell](docs/35-act-ii-the-bishop-beneath-the-bell.md)
- [Act V — The Last Command](docs/36-act-v-the-last-command.md)
- [Acts IV and V level design](docs/37-act-iv-and-v-level-design.md)
- [Five-act master Storyworld plan](docs/38-five-act-master-storyworld-plan.md)
- [Storyworld path and effect balance](docs/39-storyworld-path-and-effect-balance.md)
- [Top-to-bottom game evaluation and balance pass](docs/40-top-to-bottom-game-evaluation-and-balance-pass.md)
- [Action-combat full-route playthrough receipt](docs/41-action-route-playthrough-receipt.md)
- [Combat-feel pass: authored AI, poise, telegraphs, impact](docs/42-combat-feel-pass.md)
- [Timing-windows pass: readable tells, punish windows, interrupts](docs/43-timing-windows-pass.md)
- [Voice audition ledger and render handoff](docs/44-voice-audition-handoff.md)
- [July 2026 illustration recovery and art direction](docs/45-july-illustration-recovery.md)
- [SVG motion cells: 62-identity source art pass](docs/46-svg-motion-cells.md)
- [HD painted animation: Action Campaign engine integration](docs/48-hd-paint-engine.md)
- [HD painted motion v2: 24-cell animation integration](docs/49-hd-motion-inbetweens.md)
- [HD painted humanoid enemy wave](docs/49-hd-humanoid-enemy-wave.md)
- [Boss HD presentation effects: 144-cel source pass](docs/52-hd-boss-vfx.md)
- [Final four HD boss review intake](docs/53-hd-boss-final-four.md)
- [Civilian NPC 24-frame field motion](docs/54-civilian-npc-motion.md)
- [Final HD boss binary import receipts](docs/55-hd-final-boss-binary-import.md)
- [Staffing and contractor plan](docs/56-staffing-and-contractor-plan.md)
- [Voice cast, battle barks, and opt-in playback](docs/57-voice-cast-and-campaign-playback.md)
- [Integrated browser, smoke, and FP-1 route verification](docs/58-integrated-browser-and-route-verification.md)

Run [`game/`](game/README.md) and open `http://localhost:8080/campaign.html` for the canonical action-combat campaign, `http://localhost:8080/action-campaign-battle.html?encounter=c1-cinder-hounds` for the isolated Action Lab, `http://localhost:8080/action-battle-prototype.html` for the small feel proof, `http://localhost:8080/camp.html` for Camp & Loadout, or `http://localhost:8080/credits.html` for the explicit ending boundary. Add `?legacyBattle=1` to Campaign for the tactical rollback. Production-reference art and its reproducible prompt record are in [`assets/production/`](assets/production/README.md).
