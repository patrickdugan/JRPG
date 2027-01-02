// Journey to the Center of Arcanum — Ornate Brass HUD, Character Creation, Dialogue, Desks & Epilogue UI

import {
  RACES, BACKGROUNDS, SPELLS, ITEMS, SCHEMATICS, SHOP_STOCK, DEPTH_LEVELS
} from '../data/lore.js';
import {
  getAptitudeLabel, getEquippedWeapon, countItem, equipItem,
  spendCharacterPoint, craftSchematic, buyShopItem, sellInventoryItem,
  useConsumable, castSpell, transitionZone, generateProceduralContract,
  getDialogueTree, applyDialogueEffects
} from '../engine/sim.js';

export class ArcanumUI {
  constructor(callbacks) {
    this.cb = callbacks; // { onStartGame, onContinueGame, onPlaySfx, onSave, onToggleAudio, onZoom, onToggleMode, onPause, onEndTurn }
    this.ccState = {
      name: 'Investigator Ward',
      race: 'human',
      background: 'tarant_scholar',
      bonusStats: { ST: 0, CN: 0, DX: 0, BE: 0, IN: 0, WP: 0, PE: 0, CH: 0 },
      pointsLeft: 3
    };
    this.activeDialogue = null;
    this.activeDesk = null;
    this.epilogueIndex = 0;
    this._bindStaticControls();
  }

  _bindStaticControls() {
    const $ = (id) => document.getElementById(id);
    $('btn-new-game').onclick = () => { this.cb.onPlaySfx('click'); this.openCharCreate(); };
    $('btn-quick-start').onclick = () => {
      this.cb.onPlaySfx('click');
      this.cb.onStartGame({ name: 'Investigator Ward', race: 'human', background: 'tarant_scholar' });
    };
    $('btn-continue').onclick = () => { this.cb.onPlaySfx('click'); this.cb.onContinueGame(); };

    $('btn-cc-close').onclick = () => this.closeCharCreate();
    $('btn-cc-back').onclick = () => this.closeCharCreate();
    $('btn-cc-begin').onclick = () => {
      this.cb.onPlaySfx('click');
      this.ccState.name = $('cc-name').value.trim() || 'Investigator Ward';
      this.closeCharCreate();
      this.cb.onStartGame({ ...this.ccState, bonusStats: { ...this.ccState.bonusStats } });
    };

    $('btn-open-char').onclick = () => this.openDesk('character');
    $('btn-desk-char').onclick = () => this.openDesk('character');
    $('btn-desk-inv').onclick = () => this.openDesk('inventory');
    $('btn-desk-journal').onclick = () => this.openDesk('journal');
    $('btn-desk-close').onclick = () => this.closeDesk();

    $('btn-combat-mode').onclick = () => this.cb.onToggleMode();
    $('btn-pause').onclick = () => this.cb.onPause();
    $('btn-end-turn').onclick = () => this.cb.onEndTurn();
    $('btn-audio').onclick = () => this.cb.onToggleAudio();
    $('btn-zoom-in').onclick = () => this.cb.onZoom(0.15);
    $('btn-zoom-out').onclick = () => this.cb.onZoom(-0.15);
    $('btn-save').onclick = () => this.cb.onSave();

    $('btn-end-prev').onclick = () => { this.epilogueIndex = Math.max(0, this.epilogueIndex - 1); this.renderEnding(); };
    $('btn-end-next').onclick = () => {
      const ending = this.cb.getState()?.ending;
      if (!ending) return;
      if (this.epilogueIndex < ending.slides.length - 1) {
        this.epilogueIndex++;
        this.renderEnding();
      } else {
        document.getElementById('ending-modal').classList.add('hidden');
      }
    };
  }

  setHasSave(hasSave) {
    document.getElementById('btn-continue').classList.toggle('hidden', !hasSave);
  }

  showTitle() {
    document.getElementById('title-screen').classList.remove('hidden');
    document.getElementById('hud-root').classList.add('hidden');
  }

  showGameHud() {
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('char-create-modal').classList.add('hidden');
    document.getElementById('hud-root').classList.remove('hidden');
  }

  isModalOpen() {
    return !document.getElementById('dialogue-modal').classList.contains('hidden') ||
      !document.getElementById('desk-modal').classList.contains('hidden') ||
      !document.getElementById('char-create-modal').classList.contains('hidden') ||
      !document.getElementById('ending-modal').classList.contains('hidden');
  }

  // ---- Character Creation ----
  openCharCreate() {
    document.getElementById('char-create-modal').classList.remove('hidden');
    this.renderCharCreate();
  }

  closeCharCreate() {
    document.getElementById('char-create-modal').classList.add('hidden');
  }

  renderCharCreate() {
    const c = this.ccState;
    const race = RACES[c.race];
    const bg = BACKGROUNDS[c.background];
    const apt = Math.max(-100, Math.min(100, race.aptitudeBias + (bg.aptitudeMod || 0)));
    const aptInfo = getAptitudeLabel(apt);

    document.getElementById('cc-portrait').src = `assets/${race.portrait}.webp`;
    const badge = document.getElementById('cc-apt-badge');
    badge.className = `apt-pill ${aptInfo.side}`;
    badge.textContent = `${aptInfo.label} (${apt > 0 ? '+' : ''}${apt})`;
    document.getElementById('cc-points-left').textContent = `${c.pointsLeft} Bonus Pts`;

    // Race choices
    const raceBox = document.getElementById('cc-race-list');
    raceBox.innerHTML = '';
    for (const r of Object.values(RACES)) {
      const btn = document.createElement('button');
      btn.className = `choice-card ${c.race === r.id ? 'selected' : ''}`;
      btn.innerHTML = `<div class="c-name">${r.name}</div><div class="c-sub">${r.bonusText}</div>`;
      btn.onclick = () => { this.cb.onPlaySfx('click'); c.race = r.id; this.renderCharCreate(); };
      raceBox.appendChild(btn);
    }

    // Background choices
    const bgBox = document.getElementById('cc-bg-list');
    bgBox.innerHTML = '';
    for (const b of Object.values(BACKGROUNDS)) {
      const btn = document.createElement('button');
      btn.className = `choice-card ${c.background === b.id ? 'selected' : ''}`;
      btn.innerHTML = `<div class="c-name">${b.name}</div><div class="c-sub">${b.desc}</div>`;
      btn.onclick = () => { this.cb.onPlaySfx('click'); c.background = b.id; this.renderCharCreate(); };
      bgBox.appendChild(btn);
    }

    // Primary stats
    const statList = document.getElementById('cc-stats-list');
    statList.innerHTML = '';
    const labels = ['ST', 'CN', 'DX', 'BE', 'IN', 'WP', 'PE', 'CH'];
    for (const k of labels) {
      const val = Math.max(4, Math.min(20, (race.stats[k] || 8) + (bg.statMods?.[k] || 0) + (c.bonusStats[k] || 0)));
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `<span><strong>${k}</strong> ${val}</span><div><button data-d="-1">−</button> <button data-d="1">+</button></div>`;
      row.querySelector('[data-d="-1"]').onclick = () => {
        if (c.bonusStats[k] > 0) { c.bonusStats[k]--; c.pointsLeft++; this.renderCharCreate(); }
      };
      row.querySelector('[data-d="1"]').onclick = () => {
        if (c.pointsLeft > 0 && val < 20) { c.bonusStats[k]++; c.pointsLeft--; this.renderCharCreate(); }
      };
      statList.appendChild(row);
    }

    document.getElementById('cc-summary').innerHTML =
      `<strong>${race.name} • ${bg.name}</strong> — Starting Gold: <strong>${bg.gold}g</strong> • ` +
      `Spells: ${bg.startingSpells.length ? bg.startingSpells.map((s) => SPELLS[s].name).join(', ') : 'None (Pure Tech / Neutral)'} • ` +
      `Schematics: ${bg.startingSchematics.length ? bg.startingSchematics.map((s) => SCHEMATICS[s].name).join(', ') : 'None'}`;
  }

  // ---- Main HUD Sync ----
  syncHud(state) {
    if (!state) return;
    const p = state.player;
    const zone = state.zones[state.currentZoneId];

    document.getElementById('hud-zone-thumb').src = `assets/${zone.banner}.webp`;
    document.getElementById('hud-zone-name').textContent = zone.name;
    document.getElementById('hud-zone-sub').textContent = `${zone.subtitle} • 1935`;
    const activeQuest = state.quests.find((q) => !q.completed) || state.quests[0];
    document.getElementById('hud-active-quest').textContent = activeQuest
      ? `⚑ ${activeQuest.title}: ${activeQuest.stage}`
      : '⚑ Explore the Heart of Arcanum';

    document.getElementById('hud-gold').textContent = `${state.gold}g`;
    document.getElementById('hud-ammo').textContent = `🔸 ${countItem(state, 'bullets')}`;
    document.getElementById('hud-lvl').textContent = `Lv ${p.level}`;

    document.getElementById('hud-hero-portrait').src = `assets/${p.portrait}.webp`;
    document.getElementById('hud-cp-badge').classList.toggle('hidden', p.cp <= 0);
    document.getElementById('hud-cp-badge').textContent = `+${p.cp} CP`;

    document.getElementById('hud-hp-fill').style.width = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`;
    document.getElementById('hud-hp-text').textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
    document.getElementById('hud-ftg-fill').style.width = `${Math.max(0, Math.min(100, (p.fatigue / p.maxFatigue) * 100))}%`;
    document.getElementById('hud-ftg-text').textContent = `${Math.ceil(p.fatigue)}/${p.maxFatigue}`;

    const pct = ((p.aptitude + 100) / 200) * 100;
    document.getElementById('hud-apt-needle').style.left = `${pct}%`;
    document.getElementById('hud-apt-val').textContent = `${p.aptitude > 0 ? '+' : ''}${p.aptitude}`;

    const w = getEquippedWeapon(p);
    document.getElementById('hud-weapon-pill').textContent = `${w.icon || '⚔️'} ${w.name}`;

    const modeBtn = document.getElementById('btn-combat-mode');
    modeBtn.textContent = state.combatMode === 'turnbased' ? '⏳ Turn-Based' : '⚔️ Real-Time';
    document.getElementById('btn-pause').textContent = state.paused ? '▶ Resume' : '⏸ Pause';
    document.getElementById('btn-end-turn').classList.toggle('hidden', state.combatMode !== 'turnbased');
    document.getElementById('hud-ap').textContent = p.ap;

    const banner = document.getElementById('status-banner');
    if (state.paused) {
      banner.classList.remove('hidden');
      banner.textContent = '⏸ TACTICAL PAUSE — Click targets or cast spells, press P to resume';
    } else if (state.combatMode === 'turnbased') {
      banner.classList.remove('hidden');
      banner.textContent = `⏳ TACTICAL TURN-BASED MODE — ${p.ap}/${p.maxAp} AP Remaining (Press E to End Turn, Space for Real-Time)`;
    } else {
      banner.classList.add('hidden');
    }

    // Companions
    const compRow = document.getElementById('hud-companions');
    compRow.innerHTML = '';
    for (const c of state.companions) {
      if (c.hp <= 0) continue;
      const chip = document.createElement('div');
      chip.className = 'comp-chip';
      chip.innerHTML = `<img src="assets/${c.portrait}.webp" alt="${c.name}" /><span>${c.name.split(' ')[0]} <strong>${Math.ceil(c.hp)}/${c.maxHp}</strong></span>`;
      compRow.appendChild(chip);
    }

    // Quickbar (up to 6 slots: learned spells + top consumables)
    const slots = [];
    for (const sId of p.knownSpells) {
      if (slots.length >= 4) break;
      const sp = SPELLS[sId];
      slots.push({ kind: 'spell', id: sId, icon: sp.icon, label: sp.name, cls: 'magick', title: `${sp.name} (${sp.fatigueCost} FTG)` });
    }
    for (const cId of ['healing_salve', 'fatigue_restorer', 'molotov_cocktail', 'stun_grenade', 'clockwork_spider']) {
      if (slots.length >= 6) break;
      const qty = countItem(state, cId);
      if (qty > 0) {
        const it = ITEMS[cId];
        slots.push({ kind: 'item', id: cId, icon: it.icon, label: `${it.name.split(' ')[0]} ×${qty}`, cls: 'tech', title: it.desc });
      }
    }

    const qb = document.getElementById('hud-quickbar');
    qb.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const sl = slots[i];
      const btn = document.createElement('button');
      btn.className = `quick-slot ${sl ? sl.cls : ''}`;
      if (!sl) {
        btn.disabled = true;
        btn.innerHTML = `<span class="q-key">${i + 1}</span><span class="q-icon">·</span><span class="q-label">Empty</span>`;
      } else {
        btn.title = sl.title;
        btn.innerHTML = `<span class="q-key">${i + 1}</span><span class="q-icon">${sl.icon}</span><span class="q-label">${sl.label}</span>`;
        btn.onclick = () => this.triggerQuickSlot(state, i);
      }
      qb.appendChild(btn);
    }
    this._quickSlots = slots;

    // Narrative log
    const logEl = document.getElementById('hud-log');
    logEl.innerHTML = state.log.slice(0, 14)
      .map((l) => `<div class="log-line ${l.kind}">${l.text}</div>`)
      .join('');
  }

  triggerQuickSlot(state, idx) {
    const sl = this._quickSlots?.[idx];
    if (!sl) return;
    const zone = state.zones[state.currentZoneId];
    const selectedEnemy = zone.enemies.find((e) => e.uid === state.selectedTargetId && !e.dead) || null;
    if (sl.kind === 'spell') {
      const res = castSpell(state, sl.id, selectedEnemy);
      if (res.ok) this.cb.onPlaySfx(res.sfx || 'spell');
    } else {
      const res = useConsumable(state, sl.id, selectedEnemy);
      if (res.ok) this.cb.onPlaySfx(res.sfx || 'tech');
    }
    this.syncHud(state);
  }

  // ---- Branching Dialogue ----
  openDialogue(state, dialogueId) {
    const tree = getDialogueTree(dialogueId, state);
    this.activeDialogue = { tree, nodeKey: 'start' };
    document.getElementById('dialogue-modal').classList.remove('hidden');
    this.renderDialogueNode(state);
  }

  renderDialogueNode(state) {
    if (!this.activeDialogue) return;
    const node = this.activeDialogue.tree[this.activeDialogue.nodeKey];
    if (!node) { this.closeDialogue(); return; }

    document.getElementById('dlg-speaker').textContent = node.speaker;
    document.getElementById('dlg-portrait').src = `assets/${node.portrait || 'npc_samantha'}.webp`;
    document.getElementById('dlg-text').textContent = node.text;

    const list = document.getElementById('dlg-choices');
    list.innerHTML = '';
    for (const ch of node.choices) {
      const btn = document.createElement('button');
      btn.className = 'dlg-choice-btn';
      btn.innerHTML = `${ch.tag ? `<span class="dlg-tag">${ch.tag}</span>` : ''}<span>${ch.text}</span>`;
      btn.onclick = () => {
        this.cb.onPlaySfx('click');
        const actions = applyDialogueEffects(state, ch.effects || []);
        this.syncHud(state);
        for (const act of actions) {
          if (act.type === 'open_shop') {
            this.closeDialogue();
            this.openDesk('shop');
            return;
          }
          if (act.type === 'show_ending') {
            this.closeDialogue();
            this.openEnding();
            return;
          }
        }
        if (ch.next) {
          this.activeDialogue.nodeKey = ch.next;
          this.renderDialogueNode(state);
        } else {
          this.closeDialogue();
        }
      };
      list.appendChild(btn);
    }
  }

  closeDialogue() {
    this.activeDialogue = null;
    document.getElementById('dialogue-modal').classList.add('hidden');
  }

  // ---- Desk Modals (Character / Inventory+Schematics / Journal+Atlas / Shop) ----
  openDesk(tab = 'character') {
    this.activeDesk = tab;
    document.getElementById('desk-modal').classList.remove('hidden');
    this.renderDesk();
  }

  closeDesk() {
    this.activeDesk = null;
    document.getElementById('desk-modal').classList.add('hidden');
  }

  renderDesk() {
    const state = this.cb.getState();
    if (!state || !this.activeDesk) return;
    const tabs = [
      { id: 'character', label: 'Character & Level-Up' },
      { id: 'inventory', label: 'Pack & Schematics' },
      { id: 'journal', label: 'Journal, Telegraph & Airship Atlas' },
      ...(this.activeDesk === 'shop' ? [{ id: 'shop', label: 'Cogswell Trade Ledger' }] : [])
    ];
    const tabBar = document.getElementById('desk-tabs');
    tabBar.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.className = `desk-tab ${this.activeDesk === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.onclick = () => { this.cb.onPlaySfx('click'); this.activeDesk = t.id; this.renderDesk(); };
      tabBar.appendChild(btn);
    }

    const body = document.getElementById('desk-body');
    body.innerHTML = '';

    if (this.activeDesk === 'character') {
      document.getElementById('desk-title').textContent = `${state.player.name} — Level ${state.player.level} ${RACES[state.player.race].name}`;
      this._renderCharacterDesk(body, state);
    } else if (this.activeDesk === 'inventory') {
      document.getElementById('desk-title').textContent = `Expedition Pack & Tech Schematics (${state.gold}g)`;
      this._renderInventoryDesk(body, state);
    } else if (this.activeDesk === 'journal') {
      document.getElementById('desk-title').textContent = '1935 Expedition Journal, Telegraph Contracts & Airship Atlas';
      this._renderJournalDesk(body, state);
    } else if (this.activeDesk === 'shop') {
      document.getElementById('desk-title').textContent = `Barnaby Cogswell's Outfitting (${state.gold}g)`;
      this._renderShopDesk(body, state);
    }
  }

  _renderCharacterDesk(root, state) {
    const p = state.player;
    const aptInfo = getAptitudeLabel(p.aptitude);
    const wrap = document.createElement('div');
    wrap.className = 'desk-grid-2';

    // Left: Stats & Skills
    const left = document.createElement('div');
    left.className = 'desk-panel';
    left.innerHTML = `
      <h3>Attributes &amp; Aptitude <span class="gold-tag">${p.cp} CP Available</span></h3>
      <p class="item-meta">Background: <strong>${BACKGROUNDS[p.background].name}</strong> • XP: ${p.xp}/${p.nextLevelXp} • Aptitude: <strong style="color:${aptInfo.color}">${aptInfo.label} (${p.aptitude})</strong></p>
      <div id="char-stat-grid" class="stat-rows"></div>
      <h3 style="margin-top:14px;">Trained Skills</h3>
      <div id="char-skill-grid" class="stat-rows"></div>
    `;
    const sg = left.querySelector('#char-stat-grid');
    for (const [k, v] of Object.entries(p.stats)) {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `<span><strong>${k}</strong>: ${v}</span><button ${p.cp <= 0 || v >= 20 ? 'disabled' : ''}>+</button>`;
      row.querySelector('button').onclick = () => {
        if (spendCharacterPoint(state, 'stat', k).ok) { this.cb.onPlaySfx('click'); this.syncHud(state); this.renderDesk(); }
      };
      sg.appendChild(row);
    }
    const skg = left.querySelector('#char-skill-grid');
    for (const [k, v] of Object.entries(p.skills)) {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `<span style="text-transform:capitalize"><strong>${k}</strong>: ${v}/5</span><button ${p.cp <= 0 || v >= 5 ? 'disabled' : ''}>+</button>`;
      row.querySelector('button').onclick = () => {
        if (spendCharacterPoint(state, 'skill', k).ok) { this.cb.onPlaySfx('click'); this.syncHud(state); this.renderDesk(); }
      };
      skg.appendChild(row);
    }

    // Right: Learn Magick Spells vs Tech Schematics!
    const right = document.createElement('div');
    right.className = 'desk-panel';
    right.innerHTML = `<h3>✦ Magick Colleges (Spend 1 CP → Shifts Magick)</h3><div id="char-spells"></div><h3 style="margin-top:12px;">⚙ Tech Disciplines (Spend 1 CP → Shifts Tech)</h3><div id="char-techs"></div>`;
    const spBox = right.querySelector('#char-spells');
    for (const sp of Object.values(SPELLS)) {
      const known = p.knownSpells.includes(sp.id);
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div><strong>${sp.icon} ${sp.name}</strong> <span class="item-meta">(${sp.college})</span><div class="item-meta">${sp.desc}</div></div>
        <button class="brass-btn compact" ${known || p.cp <= 0 ? 'disabled' : ''}>${known ? 'Known' : 'Learn (1 CP)'}</button>`;
      row.querySelector('button').onclick = () => {
        if (spendCharacterPoint(state, 'spell', sp.id).ok) { this.cb.onPlaySfx('spell'); this.syncHud(state); this.renderDesk(); }
      };
      spBox.appendChild(row);
    }
    const tkBox = right.querySelector('#char-techs');
    for (const sc of Object.values(SCHEMATICS)) {
      const known = p.knownSchematics.includes(sc.id);
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div><strong>⚙ ${sc.name}</strong> <span class="item-meta">(${sc.discipline})</span><div class="item-meta">${sc.desc}</div></div>
        <button class="brass-btn compact" ${known || p.cp <= 0 ? 'disabled' : ''}>${known ? 'Known' : 'Learn (1 CP)'}</button>`;
      row.querySelector('button').onclick = () => {
        if (spendCharacterPoint(state, 'schematic', sc.id).ok) { this.cb.onPlaySfx('tech'); this.syncHud(state); this.renderDesk(); }
      };
      tkBox.appendChild(row);
    }

    wrap.appendChild(left);
    wrap.appendChild(right);
    root.appendChild(wrap);
  }

  _renderInventoryDesk(root, state) {
    const p = state.player;
    const wrap = document.createElement('div');
    wrap.className = 'desk-grid-2';

    const left = document.createElement('div');
    left.className = 'desk-panel';
    left.innerHTML = `<h3>Inventory &amp; Equipped Gear</h3><div id="inv-list"></div>`;
    const list = left.querySelector('#inv-list');
    for (const entry of state.inventory) {
      const def = ITEMS[entry.id];
      if (!def) continue;
      const isEq = p.weaponId === entry.id || p.armorId === entry.id;
      const row = document.createElement('div');
      row.className = 'item-row';
      let actionHtml = '';
      if (def.slot === 'weapon' || def.slot === 'armor') {
        actionHtml = `<button class="brass-btn compact" ${isEq ? 'disabled' : ''}>${isEq ? 'Equipped' : 'Equip'}</button>`;
      } else if (def.slot === 'consumable') {
        actionHtml = `<button class="brass-btn compact">Use</button>`;
      }
      row.innerHTML = `<div><strong>${def.icon || '📦'} ${def.name}</strong> ${entry.qty > 1 ? `×${entry.qty}` : ''}
        <div class="item-meta">${def.desc}</div></div><div>${actionHtml}</div>`;
      const btn = row.querySelector('button');
      if (btn) {
        btn.onclick = () => {
          if (def.slot === 'consumable') {
            const res = useConsumable(state, entry.id);
            if (res.ok) this.cb.onPlaySfx(res.sfx || 'heal');
          } else {
            equipItem(state, entry.id);
            this.cb.onPlaySfx('click');
          }
          this.syncHud(state);
          this.renderDesk();
        };
      }
      list.appendChild(row);
    }

    // Right: Arcanum Schematics Workbench
    const right = document.createElement('div');
    right.className = 'desk-panel';
    right.innerHTML = `<h3>⚙ Technological Schematics Workbench</h3><div id="craft-list"></div>`;
    const cl = right.querySelector('#craft-list');
    for (const scId of p.knownSchematics) {
      const sc = SCHEMATICS[scId];
      if (!sc) continue;
      const ingText = sc.ingredients.map((i) => {
        const have = countItem(state, i.item);
        return `<span style="color:${have >= i.qty ? '#86efac' : '#fca5a5'}">${ITEMS[i.item].name} (${have}/${i.qty})</span>`;
      }).join(' + ');
      const canCraft = p.stats.IN >= sc.reqIn && sc.ingredients.every((i) => countItem(state, i.item) >= i.qty);
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div><strong>${sc.name}</strong> <span class="item-meta">(IN ≥ ${sc.reqIn} • ${sc.discipline})</span>
        <div class="item-meta">${ingText}</div></div>
        <button class="brass-btn compact primary" ${canCraft ? '' : 'disabled'}>Craft</button>`;
      row.querySelector('button').onclick = () => {
        const res = craftSchematic(state, sc.id);
        if (res.ok) { this.cb.onPlaySfx('tech'); this.syncHud(state); this.renderDesk(); }
      };
      cl.appendChild(row);
    }

    wrap.appendChild(left);
    wrap.appendChild(right);
    root.appendChild(wrap);
  }

  _renderJournalDesk(root, state) {
    const wrap = document.createElement('div');
    wrap.className = 'desk-grid-2';

    const left = document.createElement('div');
    left.className = 'desk-panel';
    left.innerHTML = `
      <h3>Expedition Quests</h3>
      <div id="j-quests"></div>
      <h3 style="margin-top:12px;">1935 Pneumatic Telegraph Contracts <button id="btn-pull-contract" class="brass-btn compact" style="float:right">+ Pull Contract</button></h3>
      <div id="j-contracts"></div>
      <h3 style="margin-top:12px;">Tarantian Times Broadsheet</h3>
      <div id="j-headlines"></div>
    `;
    left.querySelector('#btn-pull-contract').onclick = () => {
      generateProceduralContract(state);
      this.cb.onPlaySfx('tech');
      this.syncHud(state);
      this.renderDesk();
    };
    left.querySelector('#j-quests').innerHTML = state.quests.map((q) =>
      `<div class="item-row"><div><strong>${q.completed ? '✅' : '⚑'} ${q.title}</strong><div class="item-meta">${q.stage}</div></div></div>`
    ).join('');
    left.querySelector('#j-contracts').innerHTML = state.contracts.map((c) =>
      `<div class="item-row"><div><strong>${c.completed ? '✅' : '📡'} ${c.title}</strong> <span class="item-meta">(${c.sponsor})</span>
       <div class="item-meta">${c.desc} — Reward: ${c.rewardGold}g + ${ITEMS[c.bonusItem]?.name} (${c.kills}/${c.needKills})</div></div></div>`
    ).join('');
    left.querySelector('#j-headlines').innerHTML = state.headlines.slice(0, 4).map((h) => `<div class="broadsheet-box">${h}</div>`).join('');

    // Right: Subterranean Strata Fast-Travel & Vendigrothian Airship New Continent Chart
    const right = document.createElement('div');
    right.className = 'desk-panel';
    right.innerHTML = `<h3>Subterranean Borehole Strata &amp; Airship Atlas</h3><div id="j-atlas"></div>`;
    const atlas = right.querySelector('#j-atlas');
    for (const d of DEPTH_LEVELS) {
      const unlocked = state.discoveredZones.includes(d.id);
      const isHere = state.currentZoneId === d.id;
      const card = document.createElement('div');
      card.className = 'atlas-card';
      card.innerHTML = `
        <img src="assets/${d.banner}.webp" alt="${d.name}" />
        <div style="flex:1">
          <strong>${d.name}</strong> <span class="gold-tag">${d.depth}</span>
          <div class="item-meta">${isHere ? 'Current Expedition Location' : (unlocked ? 'Discovered — Steam Bore-Lift Ready' : 'Undiscovered Stratum')}</div>
        </div>
        <button class="brass-btn compact" ${!unlocked || isHere ? 'disabled' : ''}>${isHere ? 'Here' : 'Travel'}</button>
      `;
      card.querySelector('button').onclick = () => {
        const res = transitionZone(state, d.id, 'down');
        if (res.ok) {
          this.cb.onPlaySfx('tech');
          this.closeDesk();
          this.cb.onZoneChanged(d.id);
          this.syncHud(state);
        }
      };
      atlas.appendChild(card);
    }

    // Airship New Continent Expansion Chart
    const frontier = document.createElement('div');
    frontier.className = 'broadsheet-box';
    frontier.innerHTML = `<strong>🎈 V.A.S. Concord — Vendigrothian Airship Frontier Route (1935)</strong><br/>
      <em>Trans-Oceanic Bearing:</em> Tarant Shaft One → Eastern New Continent (Aethelgard).<br/>
      <em>GOG Arcanum Bridge Ready:</em> Run <code>tools/gog_arcanum_importer.py</code> against your local GOG Arcanum install to import classic .DAT/.MES lore into this clean-room engine.`;
    atlas.appendChild(frontier);

    wrap.appendChild(left);
    wrap.appendChild(right);
    root.appendChild(wrap);
  }

  _renderShopDesk(root, state) {
    const wrap = document.createElement('div');
    wrap.className = 'desk-grid-2';

    const left = document.createElement('div');
    left.className = 'desk-panel';
    left.innerHTML = `<h3>Buy from Barnaby Cogswell</h3><div id="shop-buy"></div>`;
    const buyList = left.querySelector('#shop-buy');
    for (const id of SHOP_STOCK) {
      const def = ITEMS[id];
      const discount = Math.min(0.28, (state.player.skills.persuasion || 0) * 0.05 + Math.max(0, state.player.stats.CH - 8) * 0.02);
      const price = Math.max(5, Math.round(def.value * (1 - discount)));
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div><strong>${def.icon || '📦'} ${def.name}</strong><div class="item-meta">${def.desc}</div></div>
        <button class="brass-btn compact" ${state.gold < price ? 'disabled' : ''}>Buy ${price}g</button>`;
      row.querySelector('button').onclick = () => {
        if (buyShopItem(state, id).ok) { this.cb.onPlaySfx('click'); this.syncHud(state); this.renderDesk(); }
      };
      buyList.appendChild(row);
    }

    const right = document.createElement('div');
    right.className = 'desk-panel';
    right.innerHTML = `<h3>Sell from Expedition Pack</h3><div id="shop-sell"></div>`;
    const sellList = right.querySelector('#shop-sell');
    for (const entry of state.inventory) {
      const def = ITEMS[entry.id];
      if (!def || def.slot === 'quest') continue;
      const price = Math.max(3, Math.round(def.value * 0.5));
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `<div><strong>${def.icon || '📦'} ${def.name}</strong> ${entry.qty > 1 ? `×${entry.qty}` : ''}</div>
        <button class="brass-btn compact">Sell +${price}g</button>`;
      row.querySelector('button').onclick = () => {
        if (sellInventoryItem(state, entry.id).ok) { this.cb.onPlaySfx('click'); this.syncHud(state); this.renderDesk(); }
      };
      sellList.appendChild(row);
    }

    wrap.appendChild(left);
    wrap.appendChild(right);
    root.appendChild(wrap);
  }

  // ---- Epilogue Slides ----
  openEnding() {
    this.epilogueIndex = 0;
    document.getElementById('ending-modal').classList.remove('hidden');
    this.renderEnding();
  }

  renderEnding() {
    const ending = this.cb.getState()?.ending;
    if (!ending) return;
    const slide = ending.slides[this.epilogueIndex];
    document.getElementById('end-slide-title').textContent = slide.title;
    document.getElementById('end-slide-banner').src = `assets/${slide.banner}.webp`;
    document.getElementById('end-slide-text').textContent = slide.text;
    document.getElementById('end-slide-meta').textContent =
      `${ending.heroName} • Level ${ending.level} ${ending.race} (${ending.background}) • Aptitude: ${ending.aptitude} • Contracts Completed: ${ending.contractsCompleted}`;
    document.getElementById('end-slide-counter').textContent = `${this.epilogueIndex + 1} / ${ending.slides.length}`;
    document.getElementById('btn-end-prev').disabled = this.epilogueIndex === 0;
    document.getElementById('btn-end-next').textContent = this.epilogueIndex === ending.slides.length - 1 ? 'Continue Exploring' : 'Next Slide →';
  }
}
