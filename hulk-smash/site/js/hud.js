// Authentic 2005 PS2 HULK: ULTIMATE DESTRUCTION HUD & Circular Gamma Radar Minimap.

import { clamp, m4ProjectToNDC, v3Dist } from './math.js';

export class HUD {
  constructor(city, callbacks) {
    this.city = city;
    this.el = {
      hpFill: document.getElementById('hp-fill'),
      rageFill: document.getElementById('rage-fill'),
      rageLabel: document.getElementById('rage-label'),
      smashPts: document.getElementById('smash-pts'),
      threatChip: document.getElementById('threat-chip'),
      glovesChip: document.getElementById('gloves-chip'),
      skinChip: document.getElementById('skin-chip'),
      timeChip: document.getElementById('time-chip'),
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
      chatterText: document.getElementById('chatter-text'),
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
      btnGloves: document.getElementById('btn-gloves'),
      btnRage: document.getElementById('btn-rage'),
      btnTouch: document.getElementById('btn-touch'),
      btnRetro: document.getElementById('btn-retro'),
      btnMute: document.getElementById('btn-mute'),
      minimap: document.getElementById('minimap-canvas'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.tickerTimer = 0;

    document.querySelectorAll('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onStartMission(btn.dataset.mission);
      });
    });
    this.el.btnStart.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onStartGame(); });
    this.el.btnGloves.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onInstantGloves(); });
    this.el.btnRage.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onMaxRage(); });
    this.el.btnTouch.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleTouch(); });
    this.el.btnRetro.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleRetro(); });
    this.el.btnMute.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleMute(); });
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

  flashAction(text) {
    this.el.tickerText.textContent = text;
    this.tickerTimer = 1.65;
  }

  update(hulk, mil, vpMatrix, camYaw, w, h, dt) {
    if (this.tickerTimer > 0) this.tickerTimer = Math.max(0, this.tickerTimer - dt);
    this.el.smashTicker.classList.toggle('hidden', this.tickerTimer <= 0);

    this.el.hpFill.style.width = `${clamp((hulk.hp / hulk.maxHp) * 100, 0, 100)}%`;
    const ragePct = clamp((hulk.rage / hulk.maxRage) * 100, 0, 100);
    this.el.rageFill.style.width = `${ragePct}%`;
    const crit = hulk.rage >= hulk.maxRage;
    this.el.rageFill.classList.toggle('critical', crit);
    this.el.rageLabel.textContent = crit ? '☢️ CRITICAL MASS READY! PRESS [V]' : `CRITICAL MASS RAGE ${Math.round(ragePct)}%`;

    this.el.smashPts.textContent = `${Math.floor(hulk.smashPoints).toLocaleString()} SMASH`;
    this.el.threatChip.textContent = `THREAT ${'★'.repeat(mil.threatLevel)}`;
    this.el.glovesChip.classList.toggle('hidden', hulk.steelFistsHits <= 0);
    if (hulk.steelFistsHits > 0) this.el.glovesChip.textContent = `🥊 GLOVES x${hulk.steelFistsHits}`;

    // Speed & Super-Leap Dial
    this.el.speedNum.textContent = String(Math.round(hulk.speedKph));
    this.el.altReadout.textContent = `ALT ${Math.round(hulk.altitude)}m`;
    this.el.speedArc.setAttribute('stroke-dasharray', `${(clamp(hulk.speedKph / 180, 0, 1) * 280).toFixed(1)} 402`);
    this.el.chargeArc.setAttribute('stroke-dasharray', `${(hulk.chargeLeap * 215).toFixed(1)} 308`);

    let badge = 'HULK READY';
    let cls = 'state-badge';
    if (hulk.devastatorTimer > 0) { badge = '☢️ ATOMIC SLAM!'; cls = 'state-badge gamma'; }
    else if (hulk.heldVehicle) { badge = 'CAR HELD • [J] THROW / [X] GLOVES'; cls = 'state-badge gamma'; }
    else if (hulk.airDropActive) { badge = '☄️ ATOMIC AIR DROP!'; cls = 'state-badge gamma'; }
    else if (hulk.chargeLeap > 0.04) { badge = `LEAP CHARGE ${Math.round(hulk.chargeLeap * 100)}%`; cls = 'state-badge gamma'; }
    else if (hulk.mode === 'wall') { badge = 'SKYSCRAPER WALL-RUN!'; cls = 'state-badge wall'; }
    else if (hulk.steelFistsHits > 0) { badge = `🥊 STEEL GLOVES x${hulk.steelFistsHits}`; cls = 'state-badge gamma'; }
    else if (hulk.mode === 'air') { badge = 'SUPER-LEAP • [C] AIR DROP!'; cls = 'state-badge wall'; }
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
      this.el.bossName.textContent = boss.phase === 2 ? 'IRON GUARDIAN MK-IV — OVERDRIVE!' : boss.name;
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

    this._drawMinimap(hulk, mil, camYaw);
  }

  _drawMinimap(hulk, mil, camYaw) {
    const ctx = this.mapCtx;
    const size = this.el.minimap.width, half = size * 0.5, scale = 0.54;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(half, half, half - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#09160e';
    ctx.fillRect(0, 0, size, size);

    ctx.translate(half, half);
    ctx.rotate(camYaw - Math.PI);

    // Indestructible skyscrapers
    ctx.fillStyle = 'rgba(78, 114, 96, 0.45)';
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

    // Army Units & Hulkbuster (red/orange blips!)
    for (const e of mil.enemies) {
      if (e.defeated) continue;
      let rx = (e.pos.x - hulk.pos.x) * scale, rz = (e.pos.z - hulk.pos.z) * scale;
      const dist = Math.hypot(rx, rz);
      if (dist > half - 7) { rx = (rx / dist) * (half - 7); rz = (rz / dist) * (half - 7); }
      ctx.fillStyle = e.isBoss ? '#facc15' : (e.kind === 'chopper' ? '#f97316' : '#ef4444');
      ctx.beginPath(); ctx.arc(rx, rz, e.isBoss ? 5.2 : 3.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    // Hulk green chevron dead center
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
