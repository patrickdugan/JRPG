// Journey to the Center of Arcanum — Branching Troika-Style Dialogues with Race, Background, Stat & Aptitude Reactivity

export function getDialogueTree(dialogueId, state) {
  const p = state.player;
  const f = state.flags;
  const race = p.race;
  const bg = p.background;
  const apt = p.aptitude; // negative = Magick, positive = Tech
  const hasComp = (id) => state.companions.some((c) => c.id === id);
  const hasItem = (id) => state.inventory.some((it) => it.id === id);
  const pers = (p.stats.CH >= 11 ? 1 : 0) + (p.skills.persuasion || 0) + (p.stats.IN >= 11 ? 1 : 0);

  switch (dialogueId) {
    case 'samantha_payne': {
      let greeting = '“Thank the stars—an investigator with steel in their spine. Six months ago my husband, Franklin Payne, drove his steam boring engine—the Aether-Mole Mk. IV—straight down this borehole hunting a mythical ore called Concordium. Three weeks ago the telegraph wire went cold.”';
      if (bg === 'ugly_stick') {
        greeting = '“Good heavens—my apologies for staring, truly! Franklin always swore the finest explorers are the ones nature forged with a sledgehammer. Six months ago my husband drove his Aether-Mole down this shaft seeking Concordium ore. Now the telegraph line is dead.”';
      } else if (race === 'half_orc') {
        greeting = '“Ignore Garrick’s side-eye; the Tarantian Council may be snobs, but Franklin never judged a partner by tusk or pedigree. Six months ago he drove his Aether-Mole Mk. IV down this shaft hunting Concordium—the legendary ore said to bridge Magick and Technology. Now he is missing.”';
      } else if (race === 'elf') {
        greeting = '“An emissary of the elder blood down in a Tarantian steam-shaft? Rare indeed—yet fitting. Franklin believed Concordium ore could end the bitter friction between Elven Magick and Tarant’s engines. Six months ago he descended, and now the wire is silent.”';
      } else if (bg === 'tarant_scholar') {
        greeting = '“Ah, a Tarant University graduate! You will know Franklin’s monograph on the Vendigroth Device. He built the Aether-Mole Mk. IV to find the very mineral that forged it—Concordium—and vanished twelve miles beneath our boots.”';
      }

      if (f.met_samantha) {
        greeting = '“The Bore-Lift winch is straining, and rumors of both Qintarran Silver-Seers and Iron Syndicate agents slipping below have me terrified. Have you news from the deep levels?”';
      }

      const nodes = {
        start: {
          speaker: 'Lady Samantha Payne',
          portrait: 'npc_samantha',
          text: greeting,
          choices: [
            !f.met_samantha && {
              text: '“I will descend the borehole and bring Franklin Payne home.”',
              effects: [
                { type: 'flag', key: 'met_samantha', val: true },
                { type: 'give_item', id: 'samantha_commission' },
                { type: 'give_item', id: 'healing_salve' },
                { type: 'give_gold', amount: 80 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Speak with Constable Garrick and clear the Bore-Lift to descend into the Mycelial Caverns.' }
              ],
              next: 'commissioned'
            },
            apt <= -15 && {
              tag: 'Magick',
              text: '“[Magick] I can feel a resonant ley-pulse rising right up the shaft. Concordium is no ordinary rock.”',
              effects: [{ type: 'xp', amount: 40 }, { type: 'flag', key: 'sensed_ley_pulse', val: true }],
              next: 'magick_insight'
            },
            apt >= 15 && {
              tag: 'Tech',
              text: '“[Tech] If Franklin’s telegraph cut out cleanly rather than snapping, someone down there severed the line deliberately.”',
              effects: [{ type: 'xp', amount: 40 }, { type: 'flag', key: 'deduced_sabotage', val: true }],
              next: 'tech_insight'
            },
            {
              text: '“Tell me about Concordium—and who else is hunting it.”',
              next: 'lore_concordium'
            },
            { text: '“I’ll return once I have word from below.”', next: null }
          ].filter(Boolean)
        },
        commissioned: {
          speaker: 'Lady Samantha Payne',
          portrait: 'npc_samantha',
          text: '“Take my charter, eighty Tarantian coins, and a fresh Herbal Salve. Speak with Brother Aldous by the lamps if you want a healer at your back, and ask Constable Garrick why the eastern Bore-Lift is locked down.”',
          choices: [{ text: '“Consider it done, Lady Payne.”', next: null }]
        },
        magick_insight: {
          speaker: 'Lady Samantha Payne',
          portrait: 'npc_samantha',
          text: '“Franklin wrote the exact same thing in his final cable! He said the deep strata hummed like a cello string—neither rejecting gearwork nor choking spells. Be wary of the Qintarran agents who slipped past us yesterday.”',
          choices: [{ text: '“Noted. I will watch my step.”', next: 'start' }]
        },
        tech_insight: {
          speaker: 'Lady Samantha Payne',
          portrait: 'npc_samantha',
          text: '“Sharp eye! Director Sterling of the Iron Syndicate offered twice my fortune to buy this shaft last month. When I refused, his mercenaries began loitering near the railhead. Watch for Syndicate clockwork below.”',
          choices: [{ text: '“A valuable warning. Thank you.”', next: 'start' }]
        },
        lore_concordium: {
          speaker: 'Lady Samantha Payne',
          portrait: 'npc_samantha',
          text: '“Legend claims ancient Vendigroth mined Concordium to build the very device that slew Kerghan fifty years ago. Now in 1935—with Vendigrothian airships crossing the seas and arc-lamps glowing over Tarant—every syndicate and elven council wants that ore to dominate the next century. Franklin feared what they would do with it.”',
          choices: [{ text: '“I understand the stakes now.”', next: 'start' }]
        }
      };
      return nodes;
    }

    case 'brother_aldous': {
      const joined = hasComp('aldous');
      return {
        start: {
          speaker: 'Brother Aldous',
          portrait: 'npc_aldous',
          text: joined
            ? '“My staff and White Necromancy remain at your service, friend. Master Virgil always told me the finest adventures begin in the mud.”'
            : (apt >= 35
              ? '“Blessings of the Panarii—whew, my talisman is tingling fiercely near all your brass contraptions! Still, Master Virgil taught me never to turn down an expedition into the unknown. Need a healer for the descent?”'
              : '“Peace upon your steps. I am Brother Aldous—once an apprentice to Virgil himself, before he retired to Caladon. Rumors of an ancient civilization beneath the Black Mountain brought me here. Would you welcome a healer on your journey?”'),
          choices: [
            !joined && {
              text: '“Gladly. Join my expedition, Brother Aldous.”',
              effects: [{ type: 'recruit', id: 'aldous' }, { type: 'xp', amount: 45 }],
              next: 'joined'
            },
            !joined && {
              text: '“How is Virgil these days?”',
              next: 'virgil_lore'
            },
            joined && {
              text: '“Heal our wounds if you can, Aldous.”',
              effects: [{ type: 'party_heal', amount: 50 }],
              next: 'healed'
            },
            { text: '“Stay sharp, Aldous.”', next: null }
          ].filter(Boolean)
        },
        virgil_lore: {
          speaker: 'Brother Aldous',
          portrait: 'npc_aldous',
          text: '“He passed peacefully in Caladon a decade ago—still grumbling about damp airship wrecks to the very end! Master Virgil left me his journals and warned that fifty years after the IFS Zephyr fell, the rivalry between Magick and High-Steam never truly ended—it simply boarded Vendigrothian airships and went underground.”',
          choices: [{ text: '“Come with me and see what lies beneath.”', effects: [{ type: 'recruit', id: 'aldous' }, { type: 'xp', amount: 45 }], next: 'joined' }, { text: '“Perhaps later.”', next: null }]
        },
        joined: {
          speaker: 'Brother Aldous',
          portrait: 'npc_aldous',
          text: '“Splendid! I shall watch your flank with Minor Heal and Harm. Just try not to explode too many boilers right beside my robes.”',
          choices: [{ text: '“Forward into the dark.”', next: null }]
        },
        healed: {
          speaker: 'Brother Aldous',
          portrait: 'npc_aldous',
          text: '“Warm white aether flows cleanly down here. You are mended and ready to press onward.”',
          choices: [{ text: '“Much obliged.”', next: null }]
        }
      };
    }

    case 'barnaby_merchant': {
      return {
        start: {
          speaker: 'Barnaby Cogswell',
          portrait: 'hero_gnome',
          text: race === 'gnome'
            ? '“Ah, a fellow connoisseur of balanced ledgers and fine Tarantian brass! What supplies can Cogswell’s Underground Outfitting procure for your venture?”'
            : '“Step right up! Bullets, Herbal Salves, Voltaic Coils, genuine Bates-grade springs—everything a sensible delver needs before plunging twelve miles into the abyss!”',
          choices: [
            { text: '“Show me your stock (Open Trade).”', effects: [{ type: 'open_shop' }], next: null },
            { text: '“Any free schematics for a working investigator?”', next: 'schematics_tip' },
            { text: '“Just browsing for now.”', next: null }
          ]
        },
        schematics_tip: {
          speaker: 'Barnaby Cogswell',
          portrait: 'hero_gnome',
          text: '“Free?! Hah! Well, since Samantha’s paying my rail-lease, I’ll jot down the Molotov and Stun Grenade diagrams in your notebook—just remember to buy your Saltpeter and Coal-Oil from me!”',
          choices: [
            {
              text: '“Fair bargain. Let’s trade.”',
              effects: [
                { type: 'learn_schematic', id: 'molotov_cocktail' },
                { type: 'learn_schematic', id: 'stun_grenade' },
                { type: 'learn_schematic', id: 'healing_salve' },
                { type: 'open_shop' }
              ],
              next: null
            },
            {
              text: '“Much appreciated, Barnaby.”',
              effects: [
                { type: 'learn_schematic', id: 'molotov_cocktail' },
                { type: 'learn_schematic', id: 'stun_grenade' },
                { type: 'learn_schematic', id: 'healing_salve' }
              ],
              next: null
            }
          ]
        }
      };
    }

    case 'constable_garrick': {
      const kitesDead = state.zones.tarant_outpost.enemies.every((e) => e.dead);
      return {
        start: {
          speaker: 'Constable Garrick',
          portrait: 'hero_human',
          text: f.lift_unlocked
            ? '“The Bore-Lift is greased and open to you. Godspeed down in the Sporelight Caverns—watch out for the Elves and Dwarves trading glares down there.”'
            : kitesDead
              ? '“By Bates’ whiskers, you cleared every last Kite and Rogue Steam-Mite out of the eastern tunnel! Here is the Master Lift Lever—the Borehole is yours.”'
              : '“Hold there! Tunnel Kites and a busted Steam-Mite have overrun the eastern tunnel leading to the Bore-Lift. I can’t release the Master Lever until those pests are cleared out.”',
          choices: [
            kitesDead && !f.lift_unlocked && {
              text: '“Hand over the Master Lever—I’m descending.”',
              effects: [
                { type: 'flag', key: 'lift_unlocked', val: true },
                { type: 'give_item', id: 'borehole_key' },
                { type: 'give_gold', amount: 75 },
                { type: 'xp', amount: 120 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Ride the Bore-Lift down to the Bioluminescent Mycelial Caverns (2.4 mi).' }
              ],
              next: 'unlocked'
            },
            !kitesDead && !f.lift_unlocked && pers >= 2 && {
              tag: 'Persuasion',
              text: '“[Persuasion] Give me the lever now, Constable. I’ll clear the tunnel on my way straight into the cage—saves your men a shift.”',
              effects: [
                { type: 'flag', key: 'lift_unlocked', val: true },
                { type: 'give_item', id: 'borehole_key' },
                { type: 'xp', amount: 110 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Descend the Bore-Lift to the Bioluminescent Mycelial Caverns (2.4 mi).' }
              ],
              next: 'persuaded'
            },
            !kitesDead && {
              text: '“I’ll sweep the eastern rail tunnel and come back.”',
              next: null
            },
            { text: '“Carry on, Constable.”', next: null }
          ].filter(Boolean)
        },
        unlocked: {
          speaker: 'Constable Garrick',
          portrait: 'hero_human',
          text: '“Earned fair and square—plus seventy-five coins from the Rail Guild bounty. Step onto the glowing Bore-Lift cage to the southeast whenever you’re ready!”',
          choices: [{ text: '“Downward we go.”', next: null }]
        },
        persuaded: {
          speaker: 'Constable Garrick',
          portrait: 'hero_human',
          text: '“Hmph... you talk like a Tarantian magistrate, I’ll grant you that. Take the lever, then—just don’t blame me if those Kites chew your boots!”',
          choices: [{ text: '“Appreciate the trust.”', next: null }]
        }
      };
    }

    case 'foreman_thorek': {
      const joined = hasComp('thorek');
      return {
        start: {
          speaker: 'Foreman Thorek Ironvein',
          portrait: 'npc_thorek',
          text: f.mycelial_accord
            ? '“Never thought I’d see a Black Mountain dwarf shake hands with a Qintarran Seer! My steam-axe is yours all the way to the earth’s heart.”'
            : (race === 'dwarf'
              ? '“Stone and steam, a kinsman! Half my crew caught Spore-Blight from those glowing mushrooms, and that pointy-eared Mireille across the river won’t let us blast the lower shaft open! Franklin Payne passed through here two months back heading for the Vendigroth Foundry.”'
              : '“Keep your lantern low, surface-dweller! My deep-miners are laid up with Spore-Blight, and the Qintarran Elves across the mineral river are blocking the borehole descent. Seen Franklin Payne? Aye—his giant drill rattled past weeks ago toward the Vendigroth ruins below!”'),
          choices: [
            !f.cured_miners && (apt >= 10 || hasItem('healing_salve')) && {
              tag: 'Tech / Salve',
              text: '“[Herbology/Tech] Mix my Herbal Salve with steam-condensed mineral water—it neutralizes Spore-Blight cleanly.”',
              effects: [
                { type: 'flag', key: 'cured_miners', val: true },
                { type: 'give_item', id: 'mycelial_antidote' },
                { type: 'learn_schematic', id: 'balanced_sword' },
                { type: 'learn_schematic', id: 'fine_revolver' },
                { type: 'xp', amount: 160 },
                { type: 'quest', id: 'cavern_standoff', title: 'Rift in the Sporelight', stage: 'Cured Thorek’s miners! Now broker peace with Mireille of Qintarra—or descend to the Vendigroth Foundry.' }
              ],
              next: 'cured'
            },
            !f.cured_miners && apt <= -10 && {
              tag: 'Magick',
              text: '“[Magick] Let me weave a cleansing White Necromancy ward over your camp’s water barrels.”',
              effects: [
                { type: 'flag', key: 'cured_miners', val: true },
                { type: 'give_item', id: 'mycelial_antidote' },
                { type: 'xp', amount: 160 },
                { type: 'quest', id: 'cavern_standoff', title: 'Rift in the Sporelight', stage: 'Cured Thorek’s miners with arcane purging! Speak with Mireille across the river.' }
              ],
              next: 'cured_magick'
            },
            !joined && (f.cured_miners || f.mycelial_accord || race === 'dwarf') && {
              text: '“Come with me, Thorek. We’ll find Payne—and any lost Black Mountain kin below.”',
              effects: [{ type: 'recruit', id: 'thorek' }, { type: 'xp', amount: 60 }],
              next: 'joined'
            },
            { text: '“I’ll cross the mineral river and speak with the Elves.”', next: null }
          ].filter(Boolean)
        },
        cured: {
          speaker: 'Foreman Thorek Ironvein',
          portrait: 'npc_thorek',
          text: '“By the Wheel Clan’s gears, the fever’s breaking already! Take my Smithy & Gunsmithy blueprints—Balanced Sword and Fine Revolver—and if you need a dwarven axe beside you, just say the word!”',
          choices: [
            !joined && { text: '“Join my party, Foreman Thorek!”', effects: [{ type: 'recruit', id: 'thorek' }], next: 'joined' },
            { text: '“Rest easy, Thorek.”', next: null }
          ].filter(Boolean)
        },
        cured_magick: {
          speaker: 'Foreman Thorek Ironvein',
          portrait: 'npc_thorek',
          text: '“Hmph... normally spellwork makes my headlamp flicker, yet my lads are breathing clear as mountain air! I owe you one, mage. My axe is yours if you want it.”',
          choices: [
            !joined && { text: '“Join my party, Foreman Thorek!”', effects: [{ type: 'recruit', id: 'thorek' }], next: 'joined' },
            { text: '“Glad to help.”', next: null }
          ].filter(Boolean)
        },
        joined: {
          speaker: 'Foreman Thorek Ironvein',
          portrait: 'npc_thorek',
          text: '“Pack your earplugs! If any Vendigroth tin-cans or subterranean lizards get fresh, Thorek Ironvein will introduce ’em to dwarven steel!”',
          choices: [{ text: '“Welcome aboard, Foreman.”', next: null }]
        }
      };
    }

    case 'mireille_qintarra': {
      return {
        start: {
          speaker: 'Mireille of Qintarra',
          portrait: 'npc_mireille',
          text: f.mycelial_accord
            ? '“Our truce holds beneath the spores, traveler. Seek the Precursor truth beyond the Foundry before Arch-Inquisitor Vaelen plunges the Core into ruin.”'
            : (race === 'elf' || race === 'half_elf'
              ? '“Starlight guard you, kin. Beware those noisy dwarven drills across the water—and beware even more my rogue superior, Arch-Inquisitor Vaelen. He went ahead to seize Concordium for absolute Magickal dominion. I fear it will shatter the earth.”'
              : '“Halt, surface-walker. You tread upon living bioluminescent ley-roots. Those dwarven miners threaten to collapse the cavern—and deeper still, Arch-Inquisitor Vaelen marches to weaponize the Core. Why have you come?”'),
          choices: [
            !f.mycelial_accord && (pers >= 2 || f.cured_miners || race === 'elf') && {
              tag: 'Diplomacy',
              text: '“[Accord] Neither Dwarves nor Elves benefit if Vaelen or the Iron Syndicate shatter the mantle. Share the shaft in truce, and I will stop them both.”',
              effects: [
                { type: 'flag', key: 'mycelial_accord', val: true },
                { type: 'learn_spell', id: 'entangle' },
                { type: 'learn_spell', id: 'bolt_lightning' },
                { type: 'xp', amount: 180 },
                { type: 'quest', id: 'cavern_standoff', title: 'Rift in the Sporelight', stage: 'COMPLETED — Forged a rare Dwarven-Elven truce in the Mycelial Caverns!', completed: true },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Descend the Southeastern Shaft into the Sunken Vendigrothian Foundry (5.8 mi).' }
              ],
              next: 'accord'
            },
            {
              text: '“What happened when Franklin Payne passed through here?”',
              next: 'payne_trail'
            },
            { text: '“I will keep your warning in mind.”', next: null }
          ].filter(Boolean)
        },
        accord: {
          speaker: 'Mireille of Qintarra',
          portrait: 'npc_mireille',
          text: '“Rare wisdom in an age of soot and dogma. I will signal Foreman Thorek for a joint camp—and gift you the Silver-Seer incantations of Entangle and Bolt of Lightning. Descend southeast to the Vendigroth Foundry!”',
          choices: [{ text: '“Peace beneath the earth, Mireille.”', next: null }]
        },
        payne_trail: {
          speaker: 'Mireille of Qintarra',
          portrait: 'npc_mireille',
          text: '“That mad, magnificent Briton offered me tea beside a glowing toadstool, dropped one of his notebooks near the central trail, and roared straight down into the Sunken Vendigrothian Foundry!”',
          choices: [{ text: '“Sounds like Franklin Payne alright.”', next: 'start' }]
        }
      };
    }

    case 'unit_pendulum': {
      const joined = hasComp('pendulum');
      return {
        start: {
          speaker: 'Unit VII "Pendulum"',
          portrait: 'npc_pendulum',
          text: joined
            ? '“Optical lenses calibrated, capacitor humming at ninety-eight percent! Shall we proceed with civilised vigor toward Mister Payne’s coordinates?”'
            : '“*KZZT—* Good... afternoon... esteemed... bipedal organism. My... primary harmonic regulator... has suffered... catastrophic paradox jitter. Mister Franklin Payne... kindly polished my dome before proceeding deeper... might you possess a Conduit Key, a Mechanic’s touch, or—dare I whisper—an Arcane jump-start?”',
          choices: [
            !joined && (apt >= 15 || p.stats.IN >= 10) && {
              tag: 'Tech / IN',
              text: '“[Tech/IN] Re-seat the brass escapement and shunt the Voltaic overflow through your auxiliary coil.”',
              effects: [
                { type: 'flag', key: 'pendulum_repaired', val: true },
                { type: 'recruit', id: 'pendulum' },
                { type: 'learn_schematic', id: 'tesla_rod' },
                { type: 'learn_schematic', id: 'clockwork_spider' },
                { type: 'xp', amount: 180 }
              ],
              next: 'awakened'
            },
            !joined && apt <= -15 && {
              tag: 'Magick',
              text: '“[Magick] Stabilize the ley-static clogging your brass heart with a gentle Force harmonic.”',
              effects: [
                { type: 'flag', key: 'pendulum_repaired', val: true },
                { type: 'recruit', id: 'pendulum' },
                { type: 'learn_spell', id: 'disintegrate' },
                { type: 'xp', amount: 180 }
              ],
              next: 'awakened_magick'
            },
            !joined && hasItem('conduit_key') && {
              tag: 'Conduit Key',
              text: '“Insert the Vendigroth Conduit Key into Pendulum’s sternum slot.”',
              effects: [
                { type: 'flag', key: 'pendulum_repaired', val: true },
                { type: 'recruit', id: 'pendulum' },
                { type: 'learn_schematic', id: 'tesla_rod' },
                { type: 'xp', amount: 180 }
              ],
              next: 'awakened'
            },
            { text: '“Hold tight, old fellow—I’ll find a Conduit Key in the eastern vault.”', next: null }
          ].filter(Boolean)
        },
        awakened: {
          speaker: 'Unit VII "Pendulum"',
          portrait: 'npc_pendulum',
          text: '“*DING!* Splendid! Positively effervescent! Unit VII ‘Pendulum’ at your absolute disposal. I have uploaded the Tesla Rod and Clockwork Arachnid blueprints to your notebook, and my Voltaic Repeater is primed!”',
          choices: [{ text: '“Delighted to have you along, Pendulum.”', next: null }]
        },
        awakened_magick: {
          speaker: 'Unit VII "Pendulum"',
          portrait: 'npc_pendulum',
          text: '“*CHIME!* Fascinating! An arcane stabilization upon a Vendigrothian chassis without spontaneous combustion! Mister Payne was right—the Concordium resonance changes all the old rules. I shall accompany you!”',
          choices: [{ text: '“Let’s prove it together, Pendulum.”', next: null }]
        }
      };
    }

    case 'harmonic_conduit': {
      return {
        start: {
          speaker: 'Vendigroth Harmonic Conduit',
          portrait: 'biome_foundry',
          text: f.foundry_conduit_aligned
            ? 'The colossal obsidian-and-brass pillar hums in steady azure-and-gold harmony. The Mag-Rail portal to the Hollow Sea stands open, and ancient Vendigrothian schematics glow cleanly across its slate.'
            : 'Arcs of violet Magick and amber Electricity collide violently across this pre-cataclysm pylon, locking the southeastern Mag-Rail gate and driving Foundry sentinels berserk.',
          choices: [
            !f.foundry_conduit_aligned && (apt >= 15 || hasItem('conduit_key') || hasItem('voltaic_coil')) && {
              tag: 'Tech / Key',
              text: '“[Tech] Phase-lock the copper coils to ground the Magickal interference and unlock the Mag-Rail.”',
              effects: [
                { type: 'flag', key: 'foundry_conduit_aligned', val: true },
                { type: 'learn_schematic', id: 'vendigroth_resonator' },
                { type: 'xp', amount: 210 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Conduit aligned! Ride the southeastern Mag-Rail down to The Hollow Sea (9.1 mi).' }
              ],
              next: 'aligned'
            },
            !f.foundry_conduit_aligned && apt <= -15 && {
              tag: 'Magick',
              text: '“[Magick] Bend the wild ley-current through the obsidian runes to harmonize the pylon.”',
              effects: [
                { type: 'flag', key: 'foundry_conduit_aligned', val: true },
                { type: 'learn_schematic', id: 'vendigroth_resonator' },
                { type: 'learn_spell', id: 'disintegrate' },
                { type: 'xp', amount: 210 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Conduit harmonized! Descend the southeastern Mag-Rail to The Hollow Sea (9.1 mi).' }
              ],
              next: 'aligned'
            },
            !f.foundry_conduit_aligned && {
              tag: 'Harmonic',
              text: '“[Manual] Balance both brass dials evenly at the midpoint—half glyph, half gear.”',
              effects: [
                { type: 'flag', key: 'foundry_conduit_aligned', val: true },
                { type: 'learn_schematic', id: 'vendigroth_resonator' },
                { type: 'xp', amount: 190 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'Conduit balanced! Descend the Mag-Rail to The Hollow Sea (9.1 mi).' }
              ],
              next: 'aligned'
            },
            { text: 'Step away from the console.', next: null }
          ].filter(Boolean)
        },
        aligned: {
          speaker: 'Vendigroth Harmonic Conduit',
          portrait: 'biome_foundry',
          text: 'A resonant chord echoes through the vaults! The Vendigroth Null-Resonator schematic etches itself into your journal, and the deep Mag-Rail to the Hollow Sea unlocks.',
          choices: [{ text: 'Continue toward the Hollow Sea.', next: null }]
        }
      };
    }

    case 'elder_korr': {
      const compLine = hasComp('pendulum')
        ? ' (Pendulum whispers: “My word—an intact subterranean Megalithic culture! Franklin will be positively beside himself!”)'
        : hasComp('aldous')
          ? ' (Brother Aldous murmurs: “An entire ocean beneath the crust... the Panarii archives never spoke of this!”)'
          : '';
      return {
        start: {
          speaker: 'Oracle Korr of the Amber Shore',
          portrait: 'npc_mireille',
          text: f.oracle_blessing
            ? '“Carry the truth of the Precursor Mural down into the Crucible, surface-child. Remind the loud men with rods and thunder-tubes that the Core obeys neither master.”'
            : `“Welcome to the Hollow Sea, surface-walker. Another man in a round cloth hat—Franklin Payne—sat beside our fire three moons ago and wept with joy at our Mural. Before you descend to the Crucible, hear the truth Vendigroth died to learn.”${compLine}`,
          choices: [
            !f.oracle_blessing && {
              text: '“Tell me the true secret of Concordium—and what destroyed Vendigroth.”',
              effects: [
                { type: 'flag', key: 'oracle_blessing', val: true },
                { type: 'flag', key: 'knows_concordium_truth', val: true },
                { type: 'give_item', id: 'precursor_rubbing' },
                { type: 'give_item', id: 'aether_crown' },
                { type: 'learn_schematic', id: 'vendigroth_resonator' },
                { type: 'xp', amount: 240 },
                { type: 'quest', id: 'find_payne', title: 'Journey to the Center of Arcanum', stage: 'You hold the Precursor truth! Enter the Crucible of the Core (12.6 mi) to find Franklin Payne.' }
              ],
              next: 'secret'
            },
            { text: '“Thank you, Oracle. I will honor the Amber Shore.”', next: null }
          ].filter(Boolean)
        },
        secret: {
          speaker: 'Oracle Korr of the Amber Shore',
          portrait: 'npc_mireille',
          text: '“Concordium is no slave-metal to fuse spell and engine into a weapon! It is the living equilibrium of Arcanum itself. Whoever forces Pure Magick OR Pure Technology upon the Heart triggers violent harmonic recoil—the very cataclysm that turned surface Vendigroth to ash! Take this Mural Rubbing and the Primeval Aether Crown. Choose wisely below.”',
          choices: [{ text: '“I will stop Vaelen and Sterling before history repeats.”', next: null }]
        }
      };
    }

    case 'franklin_payne': {
      return {
        start: {
          speaker: 'Franklin Payne',
          portrait: 'npc_payne',
          text: f.met_payne
            ? '“Ready to settle this grand Victorian debacle, old sport? Confront Vaelen and Sterling—or step straight to the Concordium Heart once the floor is clear!”'
            : '“Splendid timing—positively heroic! Franklin Payne, at your service—pith helmet slightly chewed by a primeval Arcanosaur, Aether-Mole thoroughly totaled, yet still brewing a tolerable pot of cavern tea! Did Samantha send you? Bless that brilliant woman!”',
          choices: [
            !f.met_payne && {
              text: '“Lady Samantha sent me to bring you home—and stop whoever cut your telegraph wire.”',
              effects: [
                { type: 'flag', key: 'met_payne', val: true },
                { type: 'xp', amount: 200 },
                { type: 'party_heal', amount: 999 },
                { type: 'quest', id: 'core_climax', title: 'The Heart of Arcanum', stage: 'Confront Arch-Inquisitor Vaelen & Director Sterling, then decide the fate of the Concordium Heart!' }
              ],
              next: 'situation'
            },
            f.knows_concordium_truth && {
              tag: 'Precursor Truth',
              text: '“Oracle Korr revealed the twist: Concordium isn’t a super-weapon—it’s a living harmonic balance!”',
              effects: [{ type: 'flag', key: 'payne_confirmed_truth', val: true }, { type: 'xp', amount: 120 }],
              next: 'truth_confirmed'
            },
            { text: '“Stand behind me, Franklin—let’s finish this.”', next: null }
          ].filter(Boolean)
        },
        situation: {
          speaker: 'Franklin Payne',
          portrait: 'npc_payne',
          text: '“Look north and south! Arch-Inquisitor Vaelen wants to drown the Core in pure Arcane Fire, while Director Sterling’s Iron Syndicate aims to strip-mine it for Tarant’s engines! Meanwhile the Heart itself is vibrating like an over-stoked boiler. If you’ve crafted a Vendigroth Null-Resonator or carry the Aether Crown—or have the wits to talk sense into them—now is the hour!”',
          choices: [
            { text: '“Let’s confront Vaelen and Sterling right now.”', next: null }
          ]
        },
        truth_confirmed: {
          speaker: 'Franklin Payne',
          portrait: 'npc_payne',
          text: '“Ha! I knew it in my bones! Just like old Vendigroth—try to conquer the middle ground and the middle ground bites back! With my notes and your Mural Rubbing, you can shatter both zealots’ delusions—or crush ’em cleanly if they refuse to listen!”',
          choices: [{ text: '“Onward to the standoff.”', next: null }]
        }
      };
    }

    case 'final_standoff': {
      const canTalkDown = (f.knows_concordium_truth || hasItem('precursor_rubbing')) && (pers >= 2 || p.stats.IN >= 11 || Math.abs(apt) <= 25);
      if (f.standoff_resolved) {
        return {
          start: {
            speaker: 'The Crucible Stands Quiet',
            portrait: 'npc_payne',
            text: 'The rivals have fallen or yielded. Step up to the radiant Concordium Heart at the center of the Crucible to choose Arcanum’s destiny.',
            choices: [{ text: 'Approach the Concordium Heart.', next: null }]
          }
        };
      }
      return {
        start: {
          speaker: 'Arch-Inquisitor Vaelen & Director Sterling',
          portrait: 'npc_vaelen',
          text: 'Vaelen raises a crackling obsidian staff: “The age of soot ends today! Concordium belongs to Magick!” Across the arena, Director Sterling’s steam-rig hisses: “Rot in the Dark Ages, elf! Tarant’s furnaces will drink this Core dry—and you, meddler, pick a side or burn!”',
          choices: [
            canTalkDown && {
              tag: 'Persuasion / Truth',
              text: '“[Precursor Truth] Read the Vendigroth Mural, you fools! Concordium is NOT a weapon—forcing Magick OR Tech into it will vaporize this chamber and shatter Tarant above!”',
              effects: [
                { type: 'flag', key: 'standoff_resolved', val: true },
                { type: 'flag', key: 'talked_down_rivals', val: true },
                { type: 'flag', key: 'core_awakened', val: true },
                { type: 'xp', amount: 450 }
              ],
              next: 'talked_down'
            },
            {
              tag: 'Tech Path',
              text: '“Vaelen’s fanaticism threatens the entire surface! Stand down, Inquisitor—or face steel and steam!”',
              effects: [
                { type: 'flag', key: 'vaelen_hostile', val: true },
                { type: 'flag', key: 'sterling_hostile', val: true },
                { type: 'flag', key: 'standoff_resolved', val: true },
                { type: 'flag', key: 'core_awakened', val: true }
              ],
              next: 'battle_begins'
            },
            {
              tag: 'Magick Path',
              text: '“Sterling’s Syndicate would strip the earth dead! Defend the living aether!”',
              effects: [
                { type: 'flag', key: 'vaelen_hostile', val: true },
                { type: 'flag', key: 'sterling_hostile', val: true },
                { type: 'flag', key: 'standoff_resolved', val: true },
                { type: 'flag', key: 'core_awakened', val: true }
              ],
              next: 'battle_begins'
            }
          ].filter(Boolean)
        },
        talked_down: {
          speaker: 'Franklin Payne',
          portrait: 'npc_payne',
          text: 'Vaelen lowers his trembling staff; Sterling cuts his boiler valve, pale beneath his goggles. “Great Caesar’s ghost—you actually talked BOTH zealots down with raw archaeological fact!” Yet the destabilized Core surges into a luminous guardian: “Careful! Their earlier tampering woke the Core Guardian—calm it so we can stabilize the Heart!”',
          choices: [{ text: '“Ready weapons and wards—calm the Core Guardian!”', next: null }]
        },
        battle_begins: {
          speaker: 'Franklin Payne',
          portrait: 'npc_payne',
          text: '“Both lunatics have fired straight into the Core, waking its Guardian! Stay sharp—I’ll cover the flank while you bring down the zealots and calm the Heart!”',
          choices: [{ text: '“To battle!”', next: null }]
        }
      };
    }

    case 'core_crucible': {
      const activeBosses = state.zones.crucible_core.enemies.filter((e) => !e.dead && (!e.dormantUntilFlag || f[e.dormantUntilFlag]));
      if (!f.standoff_resolved) {
        return {
          start: {
            speaker: 'The Living Concordium Heart',
            portrait: 'biome_core',
            text: 'A colossal faceted spire of translucent gold-and-cyan crystal pulses in steady planetary heartbeat. First speak with Franklin Payne and confront Vaelen and Sterling before channeling the Heart.',
            choices: [{ text: 'Turn toward Franklin Payne.', next: null }]
          }
        };
      }
      if (activeBosses.length > 0) {
        return {
          start: {
            speaker: 'The Living Concordium Heart',
            portrait: 'biome_core',
            text: `Harmonic lightning arcs violently around the spire! Defeat the remaining threats (${activeBosses.length} active) before you can safely attune the Core.`,
            choices: [{ text: 'Return to combat!', next: null }]
          }
        };
      }

      const canConcord = f.knows_concordium_truth || f.talked_down_rivals || hasItem('vendigroth_resonator') || Math.abs(apt) <= 30;
      return {
        start: {
          speaker: 'The Living Concordium Heart of Arcanum',
          portrait: 'biome_core',
          text: 'Silence settles over the twelve-mile abyss. The Heart of Arcanum hovers in luminous equilibrium, reflecting both spinning clockwork geometry and crystalline arcane runes. Franklin Payne lifts his battered pith helmet: “History is watching, my friend. How shall we write the next century of Arcanum?”',
          choices: [
            canConcord && {
              tag: 'True Ending — The Concord',
              text: '“[Harmonic Concord] Stabilize the Heart in equilibrium—let Magick and Technology share the deep frontier without dominating each other.”',
              effects: [{ type: 'trigger_ending', ending: 'concord' }],
              next: null
            },
            {
              tag: 'Tech Ending — Age of Brass',
              text: '“[Technological Hegemony] Lock the Vendigroth Resonator polarity to Pure Technology—harness the Core to launch Tarant’s Golden Steam Millennium.”',
              effects: [{ type: 'trigger_ending', ending: 'tech' }],
              next: null
            },
            {
              tag: 'Magick Ending — Arcane Dawn',
              text: '“[Arcane Ascension] Crown the Core with the Primeval Aether—reawaken the ancient ley-canopy and reclaim the earth for Magick.”',
              effects: [{ type: 'trigger_ending', ending: 'magick' }],
              next: null
            }
          ].filter(Boolean)
        }
      };
    }

    case 'plaque_outpost':
      return {
        start: {
          speaker: '1935 Pneumatic Telegraph & Charter Board',
          portrait: 'biome_outpost',
          text: 'Stamped in fresh 1935 brass-plate print (50 years after the IFS Zephyr crash): “SHAFT ONE — PROJECT AETHER-MOLE & TRANS-CONTINENTAL AIRSHIP BERTH. Chartered by Franklin Payne & The Royal Subterranean Society. High-Steam Arc-Lamps active; Vendigrothian Airship V.A.S. Concord moored at North Gantry. Check the Telegraph Contracts tab in your Journal for live 1870s-style multi-faction commissions!”',
          choices: [
            { text: 'Pull a fresh Pneumatic Telegraph Contract into Journal.', effects: [{ type: 'generate_contract' }], next: null },
            { text: 'Step away.', next: null }
          ]
        }
      };

    case 'airship_mooring':
      return {
        start: {
          speaker: 'Vendigrothian Airship — V.A.S. Concord',
          portrait: 'biome_outpost',
          text: 'Sleek riveted copper-and-silk dirigible hulls hum gently above the brass gantry—a triumph of 1935 reverse-engineered Vendigrothian aeronautics. Captain’s log on the mooring post: “Long-range ballast calibrated for the Eastern Frontier / New Continent crossing once the Concordium Core resonance stabilizes. Until then, the Bore-Lift southeast remains our gateway into the deep earth.”',
          choices: [
            { text: 'Inspect the New Continent Chart (Journal → Airship Atlas).', effects: [{ type: 'xp', amount: 25 }], next: null },
            { text: 'Return to the platform.', next: null }
          ]
        }
      };

    case 'plaque_mycelium':
      return {
        start: {
          speaker: "Payne's Brass Mile-Marker #4",
          portrait: 'biome_mycelium',
          text: 'Scratched hastily in Payne’s handwriting: “Depth 2.4 miles! Giant glowing mushrooms taste remarkably like spiced Stilton—Aldous would faint. Found Elven tracks ahead. Heading due southeast toward ancient Vendigroth masonry!”',
          choices: [{ text: 'Pocket the note.', next: null }]
        }
      };

    case 'aether_mole_wreck':
      return {
        start: {
          speaker: "Franklin Payne's Wrecked Aether-Mole Mk. IV",
          portrait: 'biome_foundry',
          text: 'The massive riveted brass drill-car lies half-buried in ancient obsidian rubble, its triple rotary auger still warm. A brass slate bolted to the cockpit reads: “She took us six miles down like a thoroughbred! Left my trusty Elephant Gun in the locker nearby—continue southeast through the Harmonic Conduit!”',
          choices: [{ text: 'Salute the noble machine.', next: null }]
        }
      };

    case 'precursor_mural':
      return {
        start: {
          speaker: 'Ancient Precursor Mural of Concordium',
          portrait: 'biome_core',
          text: 'Carved in luminous gold-veined basalt: twin helices—one of interlocking gears, one of starry glyphs—spiral peacefully around a glowing subterranean sun. Where one side tried to choke the other, the surface world cracked into desert ash. The secret of Vendigroth’s fall is unmistakable.',
          choices: [
            {
              text: 'Take a charcoal rubbing of the mural.',
              effects: [
                { type: 'flag', key: 'knows_concordium_truth', val: true },
                { type: 'give_item', id: 'precursor_rubbing' },
                { type: 'xp', amount: 120 }
              ],
              next: null
            }
          ]
        }
      };

    default:
      return {
        start: {
          speaker: 'Expedition Note',
          portrait: 'biome_outpost',
          text: 'The deep stone hums quietly beneath your boots.',
          choices: [{ text: 'Continue.', next: null }]
        }
      };
  }
}
