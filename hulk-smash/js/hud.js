// Authentic 2005 PS2 HULK: ULTIMATE DESTRUCTION HUD & Circular Gamma Radar Minimap.

import { clamp, m4ProjectToNDC, v3Dist } from './math.js';

export class HUD {
  constructor(city, callbacks) {
    this.city = city;
    this.el = {
      portraitHulk: document.getElementById('portrait-hulk'),
      portraitIronMan: document.getElementById('portrait-ironman'),
      heroName: document.getElementById('hero-name'),
      hpLabel: document.getElementById('hp-label'),
      hpFill: document.getElementById('hp-fill'),
      rageFill: document.getElementById('rage-fill'),
      rageLabel: document.getElementById('rage-label'),
      smashPts: document.getElementById('smash-pts'),
      threatChip: document.getElementById('threat-chip'),
      glovesChip: document.getElementById('gloves-chip'),
      skinChip: document.getElementById('skin-chip'),
      timeChip: document.getElementById('time-chip'),
      perfChip: document.getElementById('perf-chip'),
      missionBar: document.getElementById('mission-bar'),
      missionTitle: document.getElementById('mission-title'),
      missionTimer: document.getElementById('mission-timer'),
      missionSub: document.getElementById('mission-sub'),
      bossBarWrap: document.getElementById('boss-bar-wrap'),
      bossName: document.getElementById('boss-name'),
      bossFill: document.getElementById('boss-fill'),
      bossStatus: document.getElementById('boss-status'),
      heroBanner: document.getElementById('hero-banner'),
      bannerTitle: document.getElementById('banner-title'),
      bannerSub: document.getElementById('banner-sub'),
      smashTicker: document.getElementById('smash-ticker'),
      tickerText: document.getElementById('ticker-text'),
      chatterBadge: document.getElementById('chatter-badge'),
      chatterText: document.getElementById('chatter-text'),
      radarCaption: document.getElementById('radar-caption'),
      ctrlTitle: document.getElementById('ctrl-title'),
      ctrlGrid: document.getElementById('ctrl-grid'),
      speedNum: document.getElementById('speed-num'),
      altReadout: document.getElementById('alt-readout'),
      stateBadge: document.getElementById('state-badge'),
      speedArc: document.getElementById('speed-arc'),
      chargeArc: document.getElementById('charge-arc'),
      beaconMarker: document.getElementById('beacon-marker'),
      beaconDist: document.getElementById('beacon-dist'),
      crtOverlay: document.getElementById('crt-overlay'),
      controlsPanel: document.getElementById('hud-bottom-left'),
      titleOverlay: document.getElementById('title-overlay'),
      btnStart: document.getElementById('btn-start'),
      btnStartIronMan: document.getElementById('btn-start-ironman'),
      btnIronMan: document.getElementById('btn-ironman'),
      btnBoss: document.getElementById('btn-boss'),
      btnGloves: document.getElementById('btn-gloves'),
      btnHammer: document.getElementById('btn-hammer'),
      btnRage: document.getElementById('btn-rage'),
      btnPerf: document.getElementById('btn-perf'),
      btnTouch: document.getElementById('btn-touch'),
      btnRetro: document.getElementById('btn-retro'),
      btnMute: document.getElementById('btn-mute'),
      minimap: document.getElementById('minimap-canvas'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.tickerTimer = 0;
    this.mapAccum = 1;
    this.perfAccum = 1;
    this._cache = {};

    document.querySelectorAll('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onStartMission(btn.dataset.mission);
      });
    });
    this.el.btnStart.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onStartGame(); });
    if (this.el.btnStartIronMan) {
      this.el.btnStartIronMan.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onStartIronMan(); });
    }
    if (this.el.btnIronMan) {
      this.el.btnIronMan.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleIronMan(); });
    }
    this.el.btnGloves.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onInstantGloves(); });
    if (this.el.btnHammer && callbacks.onHulkHammer) {
      this.el.btnHammer.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onHulkHammer(); });
    }
    this.el.btnRage.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onMaxRage(); });
    if (this.el.btnPerf && callbacks.onCyclePerf) {
      this.el.btnPerf.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onCyclePerf(); });
    }
    this.el.btnTouch.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleTouch(); });
    this.el.btnRetro.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleRetro(); });
    this.el.btnMute.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleMute(); });
  }

  setHeroMode(mode, skinName) {
    const isIron = mode === 'ironman';
    document.body.classList.toggle('ironman-mode', isIron);
    if (this.el.portraitHulk) this.el.portraitHulk.classList.toggle('hidden', isIron);
    if (this.el.portraitIronMan) this.el.portraitIronMan.classList.toggle('hidden', !isIron);
    if (this.el.heroName) this.el.heroName.textContent = isIron ? 'IRON MAN MK-85' : 'THE HULK';
    if (this.el.hpLabel) this.el.hpLabel.textContent = isIron ? 'ARMOR INTEGRITY' : 'GAMMA HEALTH';
    if (this.el.btnIronMan) this.el.btnIronMan.textContent = isIron ? '💚 Hulk [F7]' : '🦾 Iron Man [F7]';
    if (this.el.btnBoss) this.el.btnBoss.textContent = isIron ? '💚 Savage Hulk [F4]' : '🤖 Hulkbuster [F4]';
    if (this.el.btnGloves) this.el.btnGloves.textContent = isIron ? '🚀 Missiles [F5]' : '🥊 Gloves [F5]';
    if (this.el.btnRage) this.el.btnRage.textContent = isIron ? '⚡ Full Arc [F6]' : '☢️ Max Rage [F6]';
    if (this.el.chatterBadge) this.el.chatterBadge.textContent = isIron ? 'J.A.R.V.I.S.' : 'GAMMA';
    if (this.el.radarCaption) this.el.radarCaption.textContent = isIron ? 'STARK TACTICAL' : 'GAMMA METRO';
    if (this.el.ctrlTitle) this.el.ctrlTitle.textContent = isIron ? 'IRON MAN MK-85 CONTROLS' : 'HULK CONTROLS';
    if (this.el.ctrlGrid) {
      this.el.ctrlGrid.innerHTML = isIron
        ? `<span><b>SPACE</b> Liftoff / Ascend</span>
           <span><b>C / CTRL</b> Descend / Hover</span>
           <span><b>WASD</b> 3D Repulsor Flight</span>
           <span><b>SHIFT</b> Supersonic Mach Boost!</span>
           <span><b>LMB / J</b> Dual Palm Repulsors!</span>
           <span><b>RMB / K</b> 6x Homing Missiles!</span>
           <span><b>E / F (Air)</b> 3-Point Dive-Slam!</span>
           <span><b>V / R (100%)</b> Chest Unibeam!</span>
           <span><b>F4</b> Savage Hulk Boss Fight!</span>
           <span><b>I / F7</b> Swap Back to Hulk</span>
           <span><b>O / T / P</b> Armor / Sky / CRT</span>
           <span><b>Mouse / Q Z</b> Aim &amp; Orbit</span>`
        : `<span><b>WASD</b> Stomp / Wall-Climb</span>
           <span><b>SHIFT</b> Plow-Sprint / Wall-Run</span>
           <span><b>HOLD SPACE</b> 65m Super-Leap!</span>
           <span><b>C / CTRL (Air)</b> Atomic Air Drop</span>
           <span><b>LMB / J</b> 3-Hit Hulk Smash</span>
           <span><b>RMB / K</b> Gamma Thunderclap!</span>
           <span><b>E / F</b> Grab &amp; Hurl Cars!</span>
           <span><b>G / F8</b> 🔨 Hulk Hammer Special!</span>
           <span><b>X (Hold Car)</b> Boxing Gloves!</span>
           <span><b>V / R (100%)</b> Atomic Devastator</span>
           <span><b>I / F7</b> Toggle Iron Man Mode!</span>
           <span><b>O / T / P</b> Skin / Sky / PS2 CRT</span>`;
    }
    const setHtml = (id, html) => { const n = document.getElementById(id); if (n) n.innerHTML = html; };
    setHtml('tbtn-run', isIron ? 'MACH' : 'RUN');
    setHtml('tbtn-drop', isIron ? 'DESC' : 'DROP');
    setHtml('tbtn-atom', isIron ? '⚡ BEAM' : '☢️ ATOM');
    setHtml('tbtn-smash', isIron ? '⚡<br/>BLAST' : '👊<br/>SMASH');
    setHtml('tbtn-leap', isIron ? '🚀<br/>FLY' : '⬆️<br/>LEAP');
    setHtml('tbtn-clap', isIron ? '🚀<br/>SALVO' : '👏<br/>CLAP');
    setHtml('tbtn-grab', isIron ? '☄️<br/>SLAM' : '🚗<br/>GRAB');
    setHtml('tbtn-gloves', isIron ? '🛡️<br/>ARMOR' : '🥊<br/>GLOVE');
    if (skinName) this.setSkinLabel(skinName);
  }

  hideTitle() { this.el.titleOverlay.classList.add('hidden'); }
  toggleControls() { this.el.controlsPanel.classList.toggle('hidden'); }
  setRetro(on) {
    this.el.crtOverlay.classList.toggle('hidden', !on);
    this.el.btnRetro.textContent = on ? '📺 PS2 ON [P]' : '📺 [P]';
  }
  setMuted(m) { this.el.btnMute.textContent = m ? '🔇' : '🔊'; }
  setSkinLabel(name) { this.el.skinChip.textContent = `${name.split(' ')[0].toUpperCase()} [O]`; }
  setTimeLabel(name) { this.el.timeChip.textContent = `${name.split(' ')[0].toUpperCase()} [T]`; }
  setPerfStatus(preset, fps = 60, wasmReady = false) {
    if (this.el.btnPerf && this._cache.perfBtn !== preset.buttonLabel) {
      this.el.btnPerf.textContent = preset.buttonLabel;
      this.el.btnPerf.title = preset.title;
      this._cache.perfBtn = preset.buttonLabel;
    }
    if (this.el.perfChip) {
      const txt = `${fps} FPS • ${wasmReady ? 'WASM • ' : ''}${preset.label}`;
      if (this._cache.perfChip !== txt) {
        this.el.perfChip.textContent = txt;
        this._cache.perfChip = txt;
      }
    }
  }

  flashAction(text) {
    this.el.tickerText.textContent = text;
    this.tickerTimer = 1.65;
  }

  update(hulk, mil, vpMatrix, camYaw, w, h, dt, perfStats = null) {
    if (this.tickerTimer > 0) this.tickerTimer = Math.max(0, this.tickerTimer - dt);
    this.el.smashTicker.classList.toggle('hidden', this.tickerTimer <= 0);
    if (perfStats) {
      this.perfAccum += dt;
      if (this.perfAccum >= 0.35) {
        this.perfAccum = 0;
        this.setPerfStatus(perfStats.preset, perfStats.fps, perfStats.wasmReady);
      }
    }

    const isIron = hulk.heroMode === 'ironman';
    this.el.hpFill.style.width = `${clamp((hulk.hp / hulk.maxHp) * 100, 0, 100)}%`;
    const ragePct = clamp((hulk.rage / hulk.maxRage) * 100, 0, 100);
    this.el.rageFill.style.width = `${ragePct}%`;
    const crit = hulk.rage >= hulk.maxRage;
    this.el.rageFill.classList.toggle('critical', crit);
    if (isIron) {
      this.el.rageLabel.textContent = crit ? '⚡ CHEST UNIBEAM READY! PRESS [V]' : `ARC REACTOR OUTPUT ${Math.round(ragePct)}%`;
    } else {
      this.el.rageLabel.textContent = crit ? '☢️ CRITICAL MASS READY! PRESS [V]' : `CRITICAL MASS RAGE ${Math.round(ragePct)}%`;
    }

    this.el.smashPts.textContent = `${Math.floor(hulk.smashPoints).toLocaleString()} ${isIron ? 'PTS' : 'SMASH'}`;
    this.el.threatChip.textContent = `THREAT ${'★'.repeat(mil.threatLevel)}`;
    if (isIron) {
      const mReady = (hulk.missileCooldown || 0) <= 0.05;
      this.el.glovesChip.classList.remove('hidden');
      this.el.glovesChip.textContent = mReady ? '🚀 MISSILES [K]' : `🚀 RELOAD ${(hulk.missileCooldown || 0).toFixed(1)}s`;
    } else if ((hulk.hammerHits || 0) > 0) {
      this.el.glovesChip.classList.remove('hidden');
      this.el.glovesChip.textContent = `🔨 HAMMER x${hulk.hammerHits}`;
    } else {
      this.el.glovesChip.classList.toggle('hidden', hulk.steelFistsHits <= 0);
      if (hulk.steelFistsHits > 0) this.el.glovesChip.textContent = `🥊 GLOVES x${hulk.steelFistsHits}`;
    }

    // Speed & Charge / Arc Reactor Dial
    this.el.speedNum.textContent = String(Math.round(hulk.speedKph));
    this.el.altReadout.textContent = `ALT ${Math.round(hulk.altitude)}m`;
    this.el.speedArc.setAttribute('stroke-dasharray', `${(clamp(hulk.speedKph / (isIron ? 245 : 180), 0, 1) * 280).toFixed(1)} 402`);
    const innerRing = isIron ? clamp(hulk.rage / hulk.maxRage, 0, 1) : hulk.chargeLeap;
    this.el.chargeArc.setAttribute('stroke-dasharray', `${(innerRing * 215).toFixed(1)} 308`);

    let badge = isIron ? 'MK-85 STANDBY' : 'HULK READY';
    let cls = 'state-badge';
    if (isIron) {
      if (hulk.unibeamTimer > 0) { badge = '⚡ CHEST UNIBEAM!!'; cls = 'state-badge gamma'; }
      else if (hulk.airDropActive) { badge = '🦾 3-POINT DIVE!'; cls = 'state-badge gamma'; }
      else if (hulk.afterburner) { badge = '🔥 SUPERSONIC MACH!'; cls = 'state-badge gamma'; }
      else if (hulk.mode === 'fly') { badge = '🚀 REPULSOR FLIGHT'; cls = 'state-badge wall'; }
    } else {
      if (hulk.devastatorTimer > 0) { badge = '☢️ ATOMIC SLAM!'; cls = 'state-badge gamma'; }
      else if (hulk.hammerTimer > 0) { badge = '🔨 HULK HAMMER!!'; cls = 'state-badge gamma'; }
      else if (hulk.heldVehicle) { badge = 'CAR HELD • [J] THROW / [X] GLOVES'; cls = 'state-badge gamma'; }
      else if (hulk.airDropActive) { badge = '☄️ ATOMIC AIR DROP!'; cls = 'state-badge gamma'; }
      else if (hulk.chargeLeap > 0.04) { badge = `LEAP CHARGE ${Math.round(hulk.chargeLeap * 100)}%`; cls = 'state-badge gamma'; }
      else if (hulk.mode === 'wall') { badge = 'SKYSCRAPER WALL-RUN!'; cls = 'state-badge wall'; }
      else if ((hulk.hammerHits || 0) > 0) { badge = `🔨 HULK HAMMER x${hulk.hammerHits}`; cls = 'state-badge gamma'; }
      else if (hulk.steelFistsHits > 0) { badge = `🥊 STEEL GLOVES x${hulk.steelFistsHits}`; cls = 'state-badge gamma'; }
      else if (hulk.mode === 'air') { badge = 'SUPER-LEAP • [C] AIR DROP!'; cls = 'state-badge wall'; }
    }
    this.el.stateBadge.textContent = badge;
    this.el.stateBadge.className = cls;

    if (mil.activeMission) {
      this.el.missionBar.classList.remove('hidden');
      this.el.missionTitle.textContent = mil.activeMission.title;
      this.el.missionTimer.textContent = `${Math.max(0, mil.activeMission.timer).toFixed(1)}s`;
      this.el.missionSub.textContent = mil.activeMission.subtitle;
    } else {
      this.el.missionBar.classList.add('hidden');
    }

    const boss = mil.boss && !mil.boss.defeated ? mil.boss : null;
    this.el.bossBarWrap.classList.toggle('hidden', !boss);
    if (boss) {
      if (boss.kind === 'savage_hulk') {
        this.el.bossName.textContent = boss.phase === 2 ? 'SAVAGE HULK — WORLD BREAKER RAGE!' : boss.name;
      } else {
        this.el.bossName.textContent = boss.phase === 2 ? 'IRON GUARDIAN MK-IV — OVERDRIVE!' : boss.name;
      }
      this.el.bossFill.style.width = `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
      this.el.bossStatus.textContent = `${Math.ceil(boss.hp)}/${boss.maxHp}`;
    }

    if (mil.bannerTimer > 0) {
      this.el.heroBanner.classList.remove('hidden');
      this.el.bannerTitle.textContent = mil.bannerTitle;
      this.el.bannerSub.textContent = mil.bannerSub;
    } else {
      this.el.heroBanner.classList.add('hidden');
    }
    this.el.chatterText.textContent = mil.chatter;

    if (mil.beacon) {
      const proj = m4ProjectToNDC(vpMatrix, mil.beacon);
      if (proj.visible) {
        this.el.beaconMarker.classList.remove('hidden');
        this.el.beaconMarker.style.left = `${clamp(proj.x * w, 30, w - 30)}px`;
        this.el.beaconMarker.style.top = `${clamp(proj.y * h, 60, h - 50)}px`;
        this.el.beaconDist.textContent = `${mil.beacon.label} • ${Math.round(v3Dist(hulk.pos, mil.beacon))}m`;
      } else this.el.beaconMarker.classList.add('hidden');
    } else this.el.beaconMarker.classList.add('hidden');

    const mapInterval = perfStats?.preset?.minimapHz ? (1 / perfStats.preset.minimapHz) : 0.05;
    this.mapAccum += dt;
    if (this.mapAccum >= mapInterval) {
      this.mapAccum = 0;
      this._drawMinimap(hulk, mil, camYaw);
    }
  }

  _drawMinimap(hulk, mil, camYaw) {
    const ctx = this.mapCtx;
    const size = this.el.minimap.width, half = size * 0.5, scale = 0.54;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(half, half, half - 2, 0, Math.PI * 2); ctx.clip();
    const isIron = hulk.heroMode === 'ironman';
    ctx.fillStyle = isIron ? '#061524' : '#09160e';
    ctx.fillRect(0, 0, size, size);

    ctx.translate(half, half);
    ctx.rotate(camYaw - Math.PI);

    // Indestructible skyscrapers
    ctx.fillStyle = isIron ? 'rgba(56, 189, 248, 0.32)' : 'rgba(78, 114, 96, 0.45)';
    for (const b of this.city.buildings) {
      const rx = (b.cx - hulk.pos.x) * scale, rz = (b.cz - hulk.pos.z) * scale;
      if (Math.abs(rx) > half + 24 || Math.abs(rz) > half + 24) continue;
      ctx.fillRect(rx - b.sx * scale * 0.5, rz - b.sz * scale * 0.5, b.sx * scale, b.sz * scale);
    }

    // Destructible military towers & fuel silos (glowing amber squares!)
    ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
    for (const d of this.city.destructibles) {
      if (d.destroyed) continue;
      const rx = (d.cx - hulk.pos.x) * scale, rz = (d.cz - hulk.pos.z) * scale;
      if (Math.abs(rx) > half + 18 || Math.abs(rz) > half + 18) continue;
      ctx.fillRect(rx - d.sx * scale * 0.5, rz - d.sz * scale * 0.5, d.sx * scale, d.sz * scale);
    }

    // Gamma Orbs (bright lime dots)
    ctx.fillStyle = '#84cc16';
    for (const orb of this.city.gammaOrbs) {
      if (orb.collected) continue;
      const rx = (orb.x - hulk.pos.x) * scale, rz = (orb.z - hulk.pos.z) * scale;
      if (rx * rx + rz * rz > (half - 4) * (half - 4)) continue;
      ctx.beginPath(); ctx.arc(rx, rz, 2.4, 0, Math.PI * 2); ctx.fill();
    }

    // Army Units, Hulkbuster & Savage Hulk Boss!
    for (const e of mil.enemies) {
      if (e.defeated) continue;
      let rx = (e.pos.x - hulk.pos.x) * scale, rz = (e.pos.z - hulk.pos.z) * scale;
      const dist = Math.hypot(rx, rz);
      if (dist > half - 7) { rx = (rx / dist) * (half - 7); rz = (rz / dist) * (half - 7); }
      ctx.fillStyle = e.kind === 'savage_hulk' ? '#4ade80' : (e.isBoss ? '#facc15' : (e.kind === 'chopper' ? '#f97316' : '#ef4444'));
      ctx.beginPath(); ctx.arc(rx, rz, e.isBoss ? 5.2 : 3.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    // Hero chevron dead center
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = isIron ? '#38bdf8' : '#4ade80';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
