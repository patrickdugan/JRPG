/**
 * Authored in-map roaming character dialogues, boss confrontations, and
 * Storyworld-reactive aftermath lines across all 48 maps and 23 encounters.
 *
 * Complements `full-dialogue.mjs`, `opening-slice-dialogue.mjs`, and
 * `field-interaction-copy.mjs` without altering any canonical beat IDs or
 * Storyworld save records.
 */

import { getFullDialogue } from './full-dialogue.mjs';
import { getOpeningSliceDialogue } from './opening-slice-dialogue.mjs';
import { getFieldInteractionCopy } from './field-interaction-copy.mjs';
import { getEncounter } from './encounters.mjs';

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

const line = (speaker, text, expression = 'neutral') => ({ speaker, text, expression });

/**
 * Pre-combat confrontation and post-resolution dialogues for all 23 canonical
 * side-scrolling encounters, triggered when approaching or confronting enemies
 * and bosses on the 2D top-down roaming map.
 */
export const ENCOUNTER_ROAMING_DIALOGUES = deepFreeze({
  'prologue-ashen-bailiff': {
    preCombat: [
      line('NEIGHBOR', 'Wait — look at the iron collar! That is Sato from the lower lane!'),
      line('ASHEN BAILIFF', 'Three... households... unmarked... step aside for the census bell.'),
      line('REN', 'Stay clear of the red sweep lane and keep moving toward the river exit!'),
    ],
    postVictory: [
      line('REN', 'The bronze bell cracked when we checked his swing. Sato stopped chasing.'),
      line('NEIGHBOR', 'The river road is open — hurry before the collector rings a second bell!'),
    ],
  },
  'c1-cinder-hounds': {
    preCombat: [
      line('AYA', 'Cinder Hounds on the flooded cedar track! Their hides blunt ordinary Cut blows.'),
      line('REN', 'Then watch their three-space lunge, analyze their guard, and strike with Pierce.'),
    ],
    postVictory: [
      line('AYA', 'The ash-tracks lead straight uphill toward the abandoned tax storehouse.'),
    ],
  },
  'c1-ash-wisps': {
    preCombat: [
      line('AYA', 'Ash Wisps rising off the wet ink scraps. Umbral energy feeds them — use Radiance.'),
      line('REN', 'Clear the lane so we can reach the storehouse courtyard intact.'),
    ],
    postVictory: [
      line('AYA', 'The lane is clear. Keep your lantern low — the storehouse door is ahead.'),
    ],
  },
  'c1-tithe-hound': {
    preCombat: [
      line('CLERK', 'Stay back! When the ledger burned, the bound names rose into that thing!'),
      line('TITHE HOUND', 'GRRRK — ALL NAMES OWED TO TAKAMINE —'),
      line('AYA', 'Do not burn the pages before I copy them! Step out of its black ink line and break the exposed seal!'),
    ],
    postVictory: [
      line('AYA', 'The seal shattered and the ledger fell quiet. Now copy the names before lighting the brazier.'),
      line('CLERK', 'Every name I hid is still legible. Take them — Takamine is where the real bells hang.'),
    ],
  },
  'fp1-cedar-path': {
    preCombat: [
      line('REN', 'Patrol ambush on the cedar service lane — two Cinder Hounds and an Ash Wisp.'),
      line('AYA', 'Step past their lunges, break the Wisp with Radiance, and push to the chapel service door.'),
    ],
    postVictory: [
      line('REN', 'Service path is clear. The chapel rear door lies just beyond the retaining wall.'),
    ],
  },
  'fp1-flooded-archive': {
    preCombat: [
      line('NIKOLA', 'A shielded Tithe Enforcer and Bell Moths over storm-charged water. Mind the dry lantern tiles.'),
      line('AYA', 'Flank the Enforcer’s guard with Pierce or Radiance and punish the moths after their pulse.'),
    ],
    postVictory: [
      line('NIKOLA', 'The Bell-room key dropped from the Enforcer’s belt. The buried bell lies beyond that door.'),
    ],
  },
  'fp1-mateus': {
    preCombat: [
      line('MATEUS', 'I wrote the cipher that filled these cells. Strike if you must, but leave the buried bell untouched — if it breaks unchecked, the ward collapses on the prisoners.'),
      line('NIKOLA', 'Your wards hold the bells upright, priest. Break both Blood Wards and force his hand without turning this into an execution!'),
      line('REN', 'Watch his Crimson Litany line and punish the opening right after it fades.'),
    ],
    postVictory: [
      line('MATEUS', 'Enough... my wards are spent. Take the cell-block key. I will not ask forgiveness — only that you let me testify against what I helped build.'),
      line('AYA', 'The cell lever is through the far archway. Let the prisoners walk out on their own terms first.'),
    ],
  },
  'c3-dock-patrol': {
    preCombat: [
      line('LADY ENMA', 'How tidy — a lantern escort right on the rain docks. Let us see how your convoy endures the First Mask.'),
      line('GENTA', 'Keep the witnesses moving toward the boat! Guard the hook-line and break her fan recovery with Frost or Radiance.'),
    ],
    postVictory: [
      line('LADY ENMA', 'Charming discipline. I will leave Captain Kaji to check your harbor manifests.'),
      line('SAYO', 'Both witnesses reached the pier intact. Signal the lantern boat and move to the salt warehouse.'),
    ],
  },
  'c3-captain-kaji': {
    preCombat: [
      line('CAPTAIN KAJI', 'Orders are orders, Genta! Those families are logged as court cargo, and my crane clears this pier!'),
      line('GENTA', 'They are neighbors with no writ and no trial. Anchor the witness lane, read his Crane Surge, and disarm him alive!'),
    ],
    postVictory: [
      line('CAPTAIN KAJI', 'Tch... iron hook’s snapped. Log my name beside my orders if you want — I won’t hide behind a clerk.'),
      line('REN', 'The seaward bell key is free on the crane hoist. Sodegaura’s harbor routes stay in local hands.'),
    ],
  },
  'c4-fog-nets': {
    preCombat: [
      line('FISHER', 'The bell-fog knitted iron weights right into our cove anchors! Break all three anchors to clear the launch channel!'),
      line('KIKU', 'Stay on dry stone when the storm tide rises and use Ember to dry a footing lane.'),
    ],
    postVictory: [
      line('FISHER', 'The tide channel is breathing again! Our boats can reach the wrecked carrack and storm reef.'),
    ],
  },
  'c4-widow-of-fog': {
    preCombat: [
      line('WIDOW-OF-FOG', 'Every ledger at sea forgets who drowned first... will you name the sailors or claim another salvage?'),
      line('KIKU', 'Read her high-tide and low-tide warnings one turn ahead. Use Ember for dry footing and return the sailors’ names!'),
    ],
    postVictory: [
      line('WIDOW-OF-FOG', 'Spoken aloud... not filed under loss. Take the second bell key — let the sea keep no ledger.'),
      line('KIKU', 'The fog is lifting off Nagi. The survivors in the hold are safe.'),
    ],
  },
  'c5-ashen-release': {
    preCombat: [
      line('GENTA', 'Those bound Ashen Oni were Kagura workers yesterday. Don’t slaughter them — carry their name slips to flowing water!'),
      line('AYA', 'Break the iron collars’ grip and reach the release channel to free them cleanly.'),
    ],
    postVictory: [
      line('GENTA', 'The water washed the ink clean. They are free of the collar bell — now onto the Archive Furnace.'),
    ],
  },
  'c5-furnace-abbot': {
    preCombat: [
      line('FURNACE ABBOT', 'Every forged collar feeds the castle bell! Step onto my grates and learn what obedience weighs!'),
      line('MATEUS', 'He absorbs Ember and shrugs off Crush. Cool the grates with Frost, dodge Forge Sermon, and strike with Pierce while he overheats!'),
    ],
    postVictory: [
      line('FURNACE ABBOT', 'The bellows... silent. My furnace ledger lies by the lock — read every seal before you leave.'),
      line('GENTA', 'Collar production in Kagura Pass is broken. Fewer bound troops will answer Kurozane at the castle.'),
    ],
  },
  'c6-masked-clerks': {
    preCombat: [
      line('LADY ENMA', 'Three woodblock copies fleeing over the archive tiles — Second Mask, drawn. Protect your printer if you can.'),
      line('SAYO', 'Keep the civilian courier moving! Break Enma’s violet mirror writ before it shatters the print blocks!'),
    ],
    postVictory: [
      line('LADY ENMA', 'You kept the blocks dry. We meet one final time at the Black Gate.'),
      line('SAYO', 'The courier cleared the eaves! Get down to the canal lock so all three bundles depart separately.'),
    ],
  },
  'c6-ujiro': {
    preCombat: [
      line('UJIRO', 'An unlicensed tribunal? Seize the woodblocks! Every mark in Kozui answers to my vermilion writ!'),
      line('AYA', 'Watch which print block his vermilion writ targets — interrupt his Seizure Order and preserve all three blocks!'),
    ],
    postVictory: [
      line('UJIRO', 'My clerks will not forget this insolence! Fall back to Kurohana — let the Shogun judge your copies!'),
      line('PRINTMAKER', 'All three woodblocks survived! Half of Kozui already heard the testimony aloud.'),
    ],
  },
  'c7-name-slip-release': {
    preCombat: [
      line('FORMER RETAINER', 'My old patrol is chained to the prison ferry by court name slips. Carry the slips to the north current!'),
      line('MIYO', 'Ride my wind gusts to reposition across the deck — release the patrol without cutting them down.'),
    ],
    postVictory: [
      line('FORMER RETAINER', 'You kept your word. Those soldiers won’t raise steel for Kurozane again.'),
    ],
  },
  'c7-bell-warden-chiyo': {
    preCombat: [
      line('BELL WARDEN CHIYO', 'Four counts of the aqueduct bell seal this lock forever! Stand down or be swept into the current!'),
      line('MIYO', 'Do not defeat her before every prisoner is extracted! Break her chain anchors and swap the captives to the rescue tiles before count four!'),
    ],
    postVictory: [
      line('BELL WARDEN CHIYO', 'Every prisoner... out before the fourth toll. Take the aqueduct ledger — my tolling ends here.'),
      line('REN', 'Everyone made it off the Hushroad lock. Now the coalition can commit to the Black Gate.'),
    ],
  },
  'c8-outer-court': {
    preCombat: [
      line('MIYO', 'The Black Gate garrison holds both ash lanes. Light the west and east lantern relays so the evacuation boats can clear the shoals!'),
      line('GENTA', 'Six roles, one disciplined breach — stabilize both relays and open the inner causeway.'),
    ],
    postVictory: [
      line('MIYO', 'Both relays are lit! The civilian boats have clear water — only Lady Enma bars the Black Gate now.'),
    ],
  },
  'c8-lady-enma': {
    preCombat: [
      line('LADY ENMA', 'Last Mask, laid bare. Ember on your left, Umbral on your right — show me whether your coalition holds under siege!'),
      line('NIKOLA', 'Split roles across the Ember and Umbral ash lanes, guard her Cinder Parasol Wing, and subdue her alive so her testimony can be weighed!'),
    ],
    postVictory: [
      line('LADY ENMA', 'My fan is broken and the gate stands wide. Decide my terms under witness — custody, a revocable compact, or the blade.'),
      line('AYA', 'Before crossing into Kurohana, convene the coalition hearing — Three Terms for the Cinder Fan.'),
    ],
  },
  'c9-archive-nodes': {
    preCombat: [
      line('AYA', 'Three key-bound archive nodes feed the castle walls with stolen registers. Use our three bell keys to sever every node cleanly!'),
      line('REN', 'Keep the paper archives intact as we break the metal roots — this is the living proof we must evacuate.'),
    ],
    postVictory: [
      line('AYA', 'All three outer nodes are severed. The Audience Hall stands open ahead — and this passage stays safe for the evacuation return.'),
    ],
  },
  'c9-yearless-bell': {
    preCombat: [
      line('YEARLESS BELL', '— A DEEP RESONANCE SHAKES THE OBSERVATORY ARCHES, RINGING WITHOUT A YEAR OR OWNER —'),
      line('MIYO', 'Break the four cardinal bell nodes around the dais and read the shockwave rings!'),
      line('MATEUS', 'When its core opens, strike with Radiance — sever the instrument that bound every ward across Japan.'),
    ],
    postVictory: [
      line('MIYO', 'The Yearless Bell fell silent! The conservatory floor clears — Shogun Kurozane waits beneath the open stars.'),
    ],
  },
  'c9-kurozane': {
    preCombat: [
      line('KUROZANE', 'Every road, granary, and court order collapses without my body at the center! Come — test your borrowed methods against the Black Chrysanthemum!'),
      line('REN', 'We did not come to take your throne — we came to prove the people can govern without it!'),
      line('NIKOLA', 'Read all three phases: break his clone seals, avoid Umbral absorb, and strike through the Dawn Radiance lane!'),
    ],
    postVictory: [
      line('KUROZANE', 'My armor... cracked... the bell spine answers nothing. Speak your Last Command, then — if you dare hold the weight of what follows.'),
      line('AYA', 'Now the physical duel ends and the political reckoning begins. Every road we built decides what survives dawn.'),
    ],
  },
  'epilogue-memorial-walk': {
    preCombat: [
      line('AYA', 'No blades here — only the public testimony table, the corrections shelf, and the unfiled gaps we refuse to pretend are closed.'),
      line('REN', 'Walk the open archive, acknowledge every record, and light the repaired tower lantern at daybreak.'),
    ],
    postVictory: [
      line('REN', 'Every seal returned or accounted for. The mountains answer without a black bell.'),
    ],
  },
});

/**
 * In-map roaming NPC & Storyworld character dialogues keyed by `mapId:npcId`.
 * Supports dynamic Storyworld reaction lines via `storyworldFlavor(projection)`.
 */
export const MAP_NPC_DIALOGUES = deepFreeze({
  'hsh-river-lane:headman': {
    speaker: 'HEADMAN',
    portraitId: 'headman',
    lines: [
      line('HEADMAN', 'Ren, you arrived after lamp-lighting with an ordinary state seal. Read the wording beside the porch — someone added a night census after the ink dried.'),
      line('REN', 'I only signed for the sealed packet. Nobody told me households were being circled.'),
    ],
  },
  'hsh-river-lane:collector': {
    speaker: 'COLLECTOR',
    portraitId: 'collector',
    lines: [
      line('COLLECTOR', 'Stand clear of the lane, courier. Households unmarked by the bell count answer to the square.'),
      line('HEADMAN', 'A census has always been paper. What did you bring down from Takamine?'),
    ],
  },
  'hsh-river-lane:kiku-neighbor': {
    speaker: 'RESIDENT',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'Kiku left closed medicine by the porch for the Mori house. Take the side lane past the overturned cart before the census bell tolls.'),
    ],
  },
  'hsh-census-square:neighbor-witness': {
    speaker: 'NEIGHBOR',
    portraitId: 'witness',
    lines: [
      line('NEIGHBOR', 'Don’t treat the Bailiff like a demon — that’s Sato! Break his bronze sweep and get the families to the east river gate!'),
    ],
  },
  'hsh-riverbank:aya-dawn': {
    speaker: 'AYA',
    portraitId: 'aya',
    lines: [
      line('AYA', 'You carried that hot bell fragment all the way from the square? Bring it to the shrine archive at dawn — the seal impressed on its rim belongs to Takamine.'),
    ],
  },
  'c1-shrine-archive:aya-desk': {
    speaker: 'AYA',
    portraitId: 'aya',
    lines: [
      line('AYA', 'Look at the household register beside Ren’s packet. Every omitted name wears the same black ink ring — and leads downhill to the ferry landing.'),
    ],
  },
  'c1-shrine-archive:kiku-visit': {
    speaker: 'KIKU',
    portraitId: 'kiku',
    lines: [
      line('KIKU', 'A lantern sign opens a request, never an obligation. Bring medicine to the ferry households first, then ask who loaded the uphill crates.'),
    ],
  },
  'c1-ferry-landing:dock-worker': {
    speaker: 'DOCK WORKER',
    portraitId: 'witness',
    lines: [
      line('DOCK WORKER', 'Those sealed crates going up the flooded cedar road weren’t rice — they rattled with lamp oil, hemp rope, and blank census forms.'),
    ],
  },
  'c1-ferry-landing:ferry-captain': {
    speaker: 'FERRY CAPTAIN',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'Every barge from the abandoned tax storehouse paid double coin to sail with no manifest. Watch your footing in the flooded cedars.'),
    ],
  },
  'c1-ferry-landing:market-seller': {
    speaker: 'MARKET SELLER',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'The young storehouse clerk copied a second list of circled households before the bailiffs locked the gate. Find him before they burn the ledgers.'),
    ],
  },
  'c1-tax-storehouse:storehouse-clerk': {
    speaker: 'CLERK',
    portraitId: 'clerk',
    lines: [
      line('CLERK', 'I kept a second copy under the floorboards when I realized what the black circles did. Help me copy the rest before the Tithe Hound destroys the shelves!'),
    ],
  },
  'tkm-rain-gate:aya-gate': {
    speaker: 'AYA',
    portraitId: 'aya',
    lines: [
      line('AYA', 'The Takamine main gate is barred from within. Check the supply cart for fresh forms, then slip along the east cedar service path.'),
    ],
  },
  'tkm-abandoned-chapel:nikola-arrival': {
    speaker: 'NIKOLA',
    portraitId: 'lise',
    lines: [
      line('NIKOLA', 'Hold your spear — I am Nikola Dražanić, and I have the rear lock key. That black bell alloy beneath this chapel answers the same vampiric craft my house tracked from Europe.'),
      line('AYA', 'You may walk beside us to open the rear lock, Count or not — but I keep custody of the bell fragment and the witness list.'),
    ],
  },
  'tkm-abandoned-chapel:prisoner-grate-west': {
    speaker: 'PRISONER',
    portraitId: 'witness',
    lines: [
      line('PRISONER', 'The priest downstairs is not guarding treasure — he is watching the buried bell. If you pull the cell lever after the chamber, we can reach the rain exit ourselves.'),
    ],
  },
  'tkm-abandoned-chapel:prisoner-grate-east': {
    speaker: 'PRISONER',
    portraitId: 'witness',
    lines: [
      line('PRISONER', 'Six of us from three lanes are still alive down here. Count our names cleanly and leave the door unbarred when the bells fall quiet.'),
    ],
  },
  'tkm-cell-block:mateus-aftermath': {
    speaker: 'MATEUS',
    portraitId: 'mateus',
    lines: [
      line('MATEUS', 'Pull the lever and let them leave without my shadow near them. When you travel to Sodegaura, my handwriting is in the customs ledger — I will testify to every forged cipher I signed.'),
    ],
  },
  'sdg-market-lane:sayo-printer': {
    speaker: 'SAYO OF SODEGAURA',
    portraitId: 'sayo',
    lines: [
      line('SAYO', 'Keep your voices low and enter separately. Our Bellless House network can move the Takamine families, but first the coalition must decide where our scarce time goes: Salt, Ash, or Paper.'),
    ],
  },
  'sdg-market-lane:trade-broker': {
    speaker: 'TRADE BROKER',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'Port inspections doubled overnight. Captain Kaji posted new manifests at the customs house and locked the salt warehouse crane.'),
    ],
  },
  'sdg-market-lane:genta-checkpoint': {
    speaker: 'GENTA',
    portraitId: 'genta',
    lines: [
      line('GENTA', 'That chalk mark on your travel tag is a prisoner-transport sigil. I carried orders like that once — I will not let Kaji turn Sodegaura families into cargo.'),
    ],
  },
  'sdg-customs-house:clerk-desk': {
    speaker: 'PORT CLERK',
    portraitId: 'clerk',
    lines: [
      line('CLERK', 'The marginal cipher in that ledger wasn’t local — it arrived stamped from Takamine with Father Mateus’s own hand.'),
    ],
  },
  'ngi-fishing-village:kiku-remedy': {
    speaker: 'KIKU',
    portraitId: 'kiku',
    lines: [
      line('KIKU', 'Clear the fog-fouled net anchors first so the fishers can launch their own boats. Care work is not an afterthought to your war table.'),
    ],
  },
  'ngi-fishing-village:fisher-elder': {
    speaker: 'FISHER',
    portraitId: 'witness',
    lines: [
      line('FISHER', 'Break the three anchors in the tide caves and our crews will ferry you to the wrecked carrack and storm reef — on our schedule, not yours.'),
    ],
  },
  'ngi-wrecked-carrack:nikola-journal': {
    speaker: 'NIKOLA',
    portraitId: 'lise',
    lines: [
      line('NIKOLA', 'My house’s voyage journal... look at the margins. The Severed Dragon compact survived because noblewomen negotiated refuge and ships, never because one man claimed command.'),
    ],
  },
  'kgr-requisition-town:resident-kitchen': {
    speaker: 'RESIDENT',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'Coal, iron, and young men — everything Kagura had was requisitioned uphill toward the Archive Furnace. Look at the coal ledger before crossing the ash fields.'),
    ],
  },
  'kgr-prison-locks:genta-choice': {
    speaker: 'GENTA',
    portraitId: 'genta',
    lines: [
      line('GENTA', 'We can open the rescue lock panel to clear the holding cells quietly, or blow the blast charge to collapse the collar rails. Choose cleanly before facing the Furnace Abbot.'),
    ],
  },
  'kzu-printmaker-lane:sayo-kozui': {
    speaker: 'SAYO OF SODEGAURA',
    portraitId: 'sayo',
    lines: [
      line('SAYO', 'Three separate copies — woodblock bench, public testimony table, and boat runner. If Magistrate Ujiro seizes one, two still reach the provinces.'),
    ],
  },
  'kzu-canal-lock:courier-dispatch': {
    speaker: 'COURIER',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'North boat, central runner, and south skiff are all waiting on separate signals. Dispatch all three bundles and Kurozane can never bury the record again.'),
    ],
  },
  'hsh-map-table:miyo-arrival': {
    speaker: 'MIYO',
    portraitId: 'miyo',
    lines: [
      line('MIYO', 'I am Miyo Senda — weather scholar, not anyone’s redemption story. My tide and barometer tables show the Hushroad lock closes in four bell counts. Let us move.'),
    ],
  },
  'hsh-map-table:network-elder': {
    speaker: 'NETWORK ELDER',
    portraitId: 'network-elder',
    lines: [
      line('NETWORK ELDER', 'Every regional choice you made in Salt, Ash, or Paper now shows on this war table. The roads you left unworked carry a real cost at the Black Gate.'),
    ],
  },
  'hsh-post-town:former-retainer': {
    speaker: 'FORMER RETAINER',
    portraitId: 'witness',
    lines: [
      line('FORMER SUBORDINATE', 'Genta? You stood down at Sodegaura... and you’re offering us a way out without asking us to swear to a new lord? Tell me where the name slips are held.'),
    ],
  },
  'c8-hoshigawa-return:network-elder': {
    speaker: 'NETWORK ELDER',
    portraitId: 'network-elder',
    lines: [
      line('NETWORK ELDER', 'Paper Road holds: archive runners stand ready on two separate courier lanes so provisional offices can receive Kurozane’s seals without crowning another warlord.'),
    ],
  },
  'c8-sodegaura-return:sayo-boats': {
    speaker: 'SAYO OF SODEGAURA',
    portraitId: 'sayo',
    lines: [
      line('SAYO', 'Salt Road holds: every civilian boat carries its own stop signal. We move households off the shoals while your party takes the raised causeway to the Black Gate.'),
    ],
  },
  'c8-takamine-return:kiku-tents': {
    speaker: 'KIKU',
    portraitId: 'kiku',
    lines: [
      line('KIKU', 'Ash Road holds: medical tents are anchored off the assault stair, and released garrison patrols stand ready to refuse the castle’s muster bell.'),
    ],
  },
  'krh-audience-hall:witness-circle': {
    speaker: 'WITNESS',
    portraitId: 'witness',
    lines: [
      line('WITNESS', 'Cut down both living prisoners before confronting Ujiro’s final ledger. Custody must answer to living witnesses, never an empty throne.'),
    ],
  },
  'krh-blood-conservatory:miyo-refusal': {
    speaker: 'MIYO',
    portraitId: 'miyo',
    lines: [
      line('MIYO', 'Kurozane hung six tailored offers along this gallery to classify each of us by blood or office. Refuse every single offer before ascending the Bell Spine.'),
    ],
  },
  'epi-hoshigawa-archive:aya-epilogue': {
    speaker: 'AYA',
    portraitId: 'aya',
    lines: [
      line('AYA', 'The public testimony table stands open with its corrections shelf right beside it — and blank margins for the names we have not yet learned.'),
    ],
  },
  'epi-sodegaura-storehouse:genta-epilogue': {
    speaker: 'GENTA',
    portraitId: 'genta',
    lines: [
      line('GENTA', 'Medical crates unloaded and signed by the dock council. A harbor runs far better when no court bell decides who eats.'),
    ],
  },
  'epi-takamine-tower:ren-epilogue': {
    speaker: 'REN',
    portraitId: 'ren',
    lines: [
      line('REN', 'One last packet delivered — and the repaired tower lantern burns plain oil, not black ink. Carry the sealed letter; listen when the mountains answer.'),
    ],
  },
});

/**
 * Resolve Storyworld-reactive lines appended to key hub NPCs so the roaming
 * world audibly reflects live Storyworld dynamics (Salt/Ash/Paper road,
 * Enma fate, garrison defection, Kurozane pressure).
 */
export function buildStoryworldFlavorLines(projection = null) {
  if (!projection || typeof projection !== 'object') return [];
  const lines = [];
  const route = projection.act3_paper_priority >= 0.5
    ? 'Paper Road'
    : projection.act3_ash_priority >= 0.5
      ? 'Ash Road'
      : projection.act3_salt_priority >= 0.5
        ? 'Salt Road'
        : null;
  if (route) {
    lines.push(line(
      'NETWORK ELDER',
      `Coalition logistics presently follow the ${route} — Evacuation ${Math.round((projection.evacuation_capacity ?? 0) * 100)}%, Oni Disruption ${Math.round((projection.oni_supply_disruption ?? 0) * 100)}%, Succession Readiness ${Math.round((projection.succession_readiness ?? 0) * 100)}%.`,
    ));
  }
  if ((projection.enma_defected ?? 0) > 0) {
    lines.push(line('AYA', 'Lady Enma’s witnessed compact holds — her palace ciphers are circulating under revocable terms.'));
  } else if ((projection.enma_in_custody ?? 0) > 0) {
    lines.push(line('AYA', 'Lady Enma remains under rotating witness custody; her verified testimony strengthens our case at Kurohana.'));
  } else if ((projection.enma_dead ?? 0) > 0) {
    lines.push(line('NIKOLA', 'Enma fell at the Black Gate. The threat ended, though her living ciphers were lost with her.'));
  }
  return lines;
}

/**
 * Resolve dialogue for any roaming NPC, interactable, or canonical beat.
 */
export function getRoamingDialogue({ mapId, npcId, interactableId, beatId, encounterId, encounterCleared = false, storyworldProjection = null } = {}) {
  if (encounterId && ENCOUNTER_ROAMING_DIALOGUES[encounterId]) {
    const pack = ENCOUNTER_ROAMING_DIALOGUES[encounterId];
    const enc = getEncounter(encounterId);
    return deepFreeze({
      title: enc?.name ?? encounterId,
      kind: encounterCleared ? 'encounter-aftermath' : 'encounter-confrontation',
      encounterId,
      launchesBattle: !encounterCleared,
      lines: encounterCleared ? pack.postVictory : pack.preCombat,
    });
  }

  const key = `${mapId}:${npcId ?? interactableId}`;
  if (MAP_NPC_DIALOGUES[key]) {
    const entry = MAP_NPC_DIALOGUES[key];
    const extra = entry.portraitId === 'network-elder' || npcId?.includes('sayo') || npcId?.includes('aya-epilogue')
      ? buildStoryworldFlavorLines(storyworldProjection)
      : [];
    return deepFreeze({
      title: entry.speaker,
      kind: 'npc-dialogue',
      portraitId: entry.portraitId,
      launchesBattle: false,
      lines: [...entry.lines, ...extra],
    });
  }

  if (interactableId) {
    const copy = getFieldInteractionCopy(mapId, interactableId);
    return deepFreeze({
      title: copy.label,
      kind: 'interactable',
      portraitId: 'witness',
      launchesBattle: false,
      lines: [line('FIELD RECORD', copy.completion)],
    });
  }

  if (beatId) {
    const script = getOpeningSliceDialogue(beatId) ?? getFullDialogue(beatId);
    if (script?.length) {
      return deepFreeze({
        title: beatId,
        kind: 'beat-dialogue',
        launchesBattle: false,
        lines: script.map((entry) => line(entry.speaker, entry.line)),
      });
    }
  }

  return deepFreeze({
    title: 'Field Note',
    kind: 'fallback',
    portraitId: 'witness',
    launchesBattle: false,
    lines: [line('REN', 'Keep moving — every lane here carries a thread back to Takamine and Kurohana.')],
  });
}
