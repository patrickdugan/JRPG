// Authentic 2004 PS2 Treyarch HUD updater + live rotating circular city radar minimap.

import { clamp, m4ProjectToNDC, v3Dist } from './math.js';

export class HUD {
  constructor(city, callbacks) {
    this.city = city;
    this.callbacks = callbacks;

    this.el = {
      hpFill: document.getElementById('hp-fill'),
      reflexFill: document.getElementById('reflex-fill'),
      causticWrap: document.getElementById('caustic-wrap'),
      causticFill: document.getElementById('caustic-fill'),
      causticLabel: document.getElementById('caustic-label'),
      heroPoints: document.getElementById('hero-points'),
      tokenCounter: document.getElementById('token-counter'),
      outfitChip: document.getElementById('outfit-chip'),
      timeChip: document.getElementById('time-chip'),
      perfChip: document.getElementById('perf-chip'),
      missionBar: document.getElementById('mission-bar'),
      missionTitle: document.getElementById('mission-title'),
      missionTimer: document.getElementById('mission-timer'),
      missionSub: document.getElementById('mission-sub'),
      integrityWrap: document.getElementById('integrity-wrap'),
      integrityFill: document.getElementById('integrity-fill'),
      integrityLabel: document.getElementById('integrity-label'),
      heroBanner: document.getElementById('hero-banner'),
      bannerTitle: document.getElementById('banner-title'),
      bannerSub: document.getElementById('banner-sub'),
      styleTicker: document.getElementById('style-ticker'),
      styleName: document.getElementById('style-name'),
      styleMult: document.getElementById('style-mult'),
      chatterText: document.getElementById('chatter-text'),
      speedNum: document.getElementById('speed-num'),
      altReadout: document.getElementById('alt-readout'),
      stateBadge: document.getElementById('state-badge'),
      speedArc: document.getElementById('speed-arc'),
      chargeArc: document.getElementById('charge-arc'),
      anchorReticle: document.getElementById('anchor-reticle'),
      zipReticle: document.getElementById('zip-reticle'),
      beaconMarker: document.getElementById('beacon-marker'),
      beaconDist: document.getElementById('beacon-dist'),
      crtOverlay: document.getElementById('crt-overlay'),
      reflexVignette: document.getElementById('reflex-vignette'),
      controlsPanel: document.getElementById('hud-bottom-left'),
      titleOverlay: document.getElementById('title-overlay'),
      btnStart: document.getElementById('btn-start'),
      btnCarCatch: document.getElementById('btn-car-catch'),
      btnCaustic: document.getElementById('btn-caustic'),
      btnPerf: document.getElementById('btn-perf'),
      btnTouch: document.getElementById('btn-touch'),
      btnRetro: document.getElementById('btn-retro'),
      btnMute: document.getElementById('btn-mute'),
      bossBarWrap: document.getElementById('boss-bar-wrap'),
      bossName: document.getElementById('boss-name'),
      bossFill: document.getElementById('boss-fill'),
      bossStatus: document.getElementById('boss-status'),
      bossShieldWrap: document.getElementById('boss-shield-wrap'),
      bossShieldFill: document.getElementById('boss-shield-fill'),
      bossShieldLabel: document.getElementById('boss-shield-label'),
      minimap: document.getElementById('minimap-canvas'),
    };
    this.mapCtx = this.el.minimap.getContext('2d');
    this.lastTrickName = '';
    this.lastTrickTimer = 0;
    this.mapAccum = 1;
    this.perfAccum = 1;
    this._cache = {};

    // Bind quick buttons
    document.querySelectorAll('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onStartMission(btn.dataset.mission);
      });
    });
    this.el.btnStart.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onStartGame();
    });
    if (this.el.btnCarCatch) {
      this.el.btnCarCatch.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onTriggerCarCatch();
      });
    }
    if (this.el.btnCaustic) {
      this.el.btnCaustic.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onTriggerCaustic();
      });
    }
    if (this.el.btnPerf && callbacks.onCyclePerf) {
      this.el.btnPerf.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onCyclePerf();
      });
    }
    if (this.el.btnTouch) {
      this.el.btnTouch.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onToggleTouch();
      });
    }
    this.el.btnRetro.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleRetro();
    });
    this.el.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleMute();
    });
  }

  hideTitle() {
    this.el.titleOverlay.classList.add('hidden');
  }

  toggleControls() {
    this.el.controlsPanel.classList.toggle('hidden');
  }

  setRetro(on) {
    this.el.crtOverlay.classList.toggle('hidden', !on);
    this.el.btnRetro.textContent = on ? '📺 PS2 ON [P]' : '📺 PS2 [P]';
  }

  setMuted(muted) {
    this.el.btnMute.textContent = muted ? '🔇 [U]' : '🔊 [U]';
  }

  setOutfitLabel(name) {
    const short = name.includes('Tsinelas') ? 'SANDO & TSINELAS [O]' : (name.includes('Suit') ? 'GAGAMBA SUIT [O]' : 'WEB-HOODIE [O]');
    this.el.outfitChip.textContent = short;
  }

  setTimeLabel(name) {
    const short = name.includes('Midday') ? 'NOON [T]' : (name.includes('Twilight') ? 'DUSK [T]' : (name.includes('Midnight') ? 'NIGHT [T]' : 'SUNSET [T]'));
    this.el.timeChip.textContent = short;
  }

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

  flashTrick(name, combo) {
    this.lastTrickName = name;
    this.lastTrickTimer = 1.65;
    this.el.styleName.textContent = name;
    this.el.styleMult.textContent = `x${combo}`;
  }

  update(player, missions, vpMatrix, camYaw, screenW, screenH, dt, perfStats = null) {
    if (this.lastTrickTimer > 0) this.lastTrickTimer = Math.max(0, this.lastTrickTimer - dt);
    if (perfStats) {
      this.perfAccum += dt;
      if (this.perfAccum >= 0.35) {
        this.perfAccum = 0;
        this.setPerfStatus(perfStats.preset, perfStats.fps, perfStats.wasmReady);
      }
    }

    // Bars & Counters
    this.el.hpFill.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
    this.el.reflexFill.style.width = `${clamp((player.reflex / player.maxReflex) * 100, 0, 100)}%`;
    if (this.el.causticWrap) {
      const hasCaustic = (player.causticTimer || 0) > 0;
      this.el.causticWrap.classList.toggle('hidden', !hasCaustic);
      if (hasCaustic) {
        this.el.causticFill.style.width = `${clamp((player.causticTimer / player.maxCaustic) * 100, 0, 100)}%`;
        this.el.causticLabel.textContent = `CAUSTIC BLACK WEBS (${player.causticTimer.toFixed(1)}s)`;
      }
    }
    this.el.heroPoints.textContent = `${Math.floor(player.heroPoints).toLocaleString()} HERO PTS`;
    this.el.tokenCounter.textContent = `TOKENS ${player.tokensCollected}/${this.city.tokens.length}`;
    this.el.reflexVignette.classList.toggle('hidden', !player.reflexActive);

    // Speedometer & Charge Jump / Boost Dial
    const kph = Math.round(player.speedKph);
    this.el.speedNum.textContent = String(kph);
    this.el.altReadout.textContent = `ALT ${Math.round(player.altitude)}m`;

    const speedRatio = clamp(player.speedKph / 135, 0, 1);
    this.el.speedArc.setAttribute('stroke-dasharray', `${(speedRatio * 280).toFixed(1)} 402`);

    const innerVal = player.mode === 'swing'
      ? (1 - clamp(player.swingBoostCooldown / 0.85, 0, 1))
      : player.chargeJump;
    this.el.chargeArc.setAttribute('stroke-dasharray', `${(innerVal * 215).toFixed(1)} 308`);
    this.el.chargeArc.setAttribute('stroke', player.mode === 'swing' ? '#38bdf8' : '#fde047');

    // State Badge
    let badgeText = 'GROUND';
    let badgeCls = 'state-badge';
    if (player.mode === 'faceplant') {
      badgeText = `SPLAT! ${player.faceplantAngleDeg}°`;
      badgeCls = 'state-badge swinging';
    } else if (player.mode === 'car_catch') {
      badgeText = 'CAR CATCH!!';
      badgeCls = 'state-badge swinging';
    } else if (player.mode === 'swing') {
      const hasUfoWeb = player.webs && player.webs.some((w) => w.anchor.kind === 'ufo');
      const hasCaustic = (player.causticTimer || 0) > 0;
      if (player.webs && player.webs.length >= 2) {
        badgeText = hasCaustic ? 'CAUSTIC MUTUAL 2/2!' : (hasUfoWeb ? 'UFO MUTUAL 2/2!' : 'MUTUAL WEBS 2/2');
      } else {
        badgeText = hasCaustic
          ? (hasUfoWeb ? 'CAUSTIC UFO WEB!' : 'CAUSTIC WEB 1/2!')
          : (hasUfoWeb
            ? 'UFO WEB 1/2!'
            : (player.swingBoostCooldown <= 0 ? 'WEB 1/2 • BOOST READY' : 'WEB 1/2'));
      }
      badgeCls = hasCaustic ? 'state-badge caustic' : 'state-badge swinging';
    } else if (player.ridingUfoId) {
      badgeText = 'SURFING UFO!!';
      badgeCls = 'state-badge wall';
    } else if (player.mode === 'wall') {
      badgeText = player.chargeJump > 0.05
        ? `WALL CHARGE ${Math.round(player.chargeJump * 100)}%`
        : (player.wallRunning ? 'WALL-RUN • [SPACE] JUMP' : 'WALL-CLIMB • [SPACE] JUMP');
      badgeCls = 'state-badge wall';
    } else if (player.mode === 'zip') {
      badgeText = 'WEB-ZIP!';
      badgeCls = 'state-badge swinging';
    } else if (player.diving) {
      badgeText = 'DIVE-BOMB!';
      badgeCls = 'state-badge swinging';
    } else if (player.chargeJump > 0.05) {
      badgeText = `CHARGE ${Math.round(player.chargeJump * 100)}%`;
      badgeCls = 'state-badge swinging';
    } else if (player.perched) {
      badgeText = 'PERCHED';
    } else if (player.mode === 'air') {
      badgeText = player.wallJumpChain > 0 ? `WALL-JUMP x${player.wallJumpChain}` : 'AIRBORNE';
    }
    this.el.stateBadge.textContent = badgeText;
    this.el.stateBadge.className = badgeCls;

    // Style Combo Ticker
    const showStyle = this.lastTrickTimer > 0 || player.pendingStyle > 0;
    this.el.styleTicker.classList.toggle('hidden', !showStyle);
    if (showStyle && player.styleCombo > 0) {
      this.el.styleMult.textContent = `x${player.styleCombo}`;
    }

    // Active Mission Bar
    if (missions.active) {
      this.el.missionBar.classList.remove('hidden');
      this.el.missionTitle.textContent = missions.active.title;
      this.el.missionTimer.textContent = `${Math.max(0, missions.active.timer).toFixed(1)}s`;
      this.el.missionSub.textContent = missions.active.subtitle;
      const isPandesal = missions.active.type === 'pandesal';
      this.el.integrityWrap.classList.toggle('hidden', !isPandesal);
      if (isPandesal) {
        this.el.integrityFill.style.width = `${missions.deliveryIntegrity}%`;
        this.el.integrityLabel.textContent = `PANDESAL FRESHNESS ${missions.deliveryIntegrity}%`;
      }
    } else {
      this.el.missionBar.classList.add('hidden');
    }

    // Active Villain Boss Health Bar (supports both EL BERDUGO & ANINO THE SKINWALKER!)
    if (this.el.bossBarWrap) {
      const swActive = missions.skinwalker && !missions.skinwalker.defeated && missions.skinwalkerArc.stage >= 2
        ? missions.skinwalker : null;
      const ebActive = missions.boss && !missions.boss.defeated && missions.villainArc.stage >= 2
        ? missions.boss : null;
      const showSw = swActive && (missions.active?.type === 'skinwalker' || !ebActive);
      const b = showSw ? swActive : ebActive;

      this.el.bossBarWrap.classList.toggle('hidden', !b);
      this.el.bossBarWrap.classList.toggle('skinwalker-mode', !!showSw);
      this.el.bossFill.classList.toggle('skinwalker-fill', !!showSw);

      if (b && showSw) {
        this.el.bossName.textContent = b.phase === 2 ? 'ANINO — PHASE 2 SKINWALKER PACK!' : b.name;
        this.el.bossFill.style.width = `${clamp((b.hp / b.maxHp) * 100, 0, 100)}%`;
        if (b.form === 'disguise') {
          this.el.bossStatus.textContent = 'DISGUISED — WEB-SHOT [K] TO UNMASK!';
        } else if (b.form === 'morphing') {
          this.el.bossStatus.textContent = 'SHEDDING SKIN...';
        } else if (b.stunTimer > 0) {
          this.el.bossStatus.textContent = 'UNMASKED & STUNNED — FIST COMBOS [J]!';
        } else if (b.activeDecoyCount > 0) {
          this.el.bossStatus.textContent = `${b.activeDecoyCount} DECOYS • ${Math.ceil(b.hp)}/${b.maxHp}`;
        } else {
          this.el.bossStatus.textContent = b.exposedTimer > 0
            ? `EXPOSED (${Math.ceil(b.exposedTimer)}s) • ${Math.ceil(b.hp)}/${b.maxHp}`
            : `${Math.ceil(b.hp)}/${b.maxHp}`;
        }

        if (this.el.bossShieldWrap) {
          const showSub = b.form === 'disguise' || b.exposedTimer > 0 || b.activeDecoyCount > 0;
          this.el.bossShieldWrap.classList.toggle('hidden', !showSub);
          if (showSub) {
            this.el.bossShieldFill.classList.remove('draining');
            this.el.bossShieldFill.classList.toggle('disguise', b.form === 'disguise');
            this.el.bossShieldFill.classList.toggle('exposed', b.form !== 'disguise');
            if (b.form === 'disguise') {
              this.el.bossShieldFill.style.width = '100%';
              this.el.bossShieldLabel.textContent = 'DISGUISED AMONG CIVILIANS — SPOT TWITCH & WEB-SHOT [K] OR REFLEX [V]!';
            } else if (b.exposedTimer > 0) {
              this.el.bossShieldFill.style.width = `${clamp((b.exposedTimer / 11.0) * 100, 0, 100)}%`;
              this.el.bossShieldLabel.textContent = `UNMASKED BONUS DAMAGE (${b.exposedTimer.toFixed(1)}s)`;
            } else {
              this.el.bossShieldFill.style.width = '100%';
              this.el.bossShieldLabel.textContent = `MIMIC DECOYS ACTIVE (${b.activeDecoyCount}) — POP CLONES!`;
            }
          }
        }
      } else if (b) {
        this.el.bossName.textContent = b.phase === 2 ? 'EL BERDUGO — ENRAGED PHASE 2!' : b.name;
        this.el.bossFill.style.width = `${clamp((b.hp / b.maxHp) * 100, 0, 100)}%`;
        if (b.invincibleTimer > 0) {
          this.el.bossStatus.textContent = b.rooftopChaseActive
            ? '⚡ ROOFTOP CHASE DRAINING SHIELD!'
            : 'INVINCIBLE! GET UP ON ROOFTOPS!';
        } else if (b.state === 'predating') {
          this.el.bossStatus.textContent = 'FEEDING ON CIVILIAN — INTERRUPT!';
        } else if (b.state === 'guard') {
          this.el.bossStatus.textContent = 'IRON GUARD — WEB-BLIND [K]!';
        } else if (b.stunTimer > 0) {
          this.el.bossStatus.textContent = 'STUNNED — UNLEASH FIST COMBOS [J]!';
        } else {
          this.el.bossStatus.textContent = b.vulnerableTimer > 0
            ? `VULNERABLE (${Math.ceil(b.vulnerableTimer)}s) • ${Math.ceil(b.hp)}/${b.maxHp}`
            : `${Math.ceil(b.hp)}/${b.maxHp}`;
        }

        if (this.el.bossShieldWrap) {
          const showShield = b.invincibleTimer > 0;
          this.el.bossShieldWrap.classList.toggle('hidden', !showShield);
          if (showShield) {
            const pct = clamp((b.invincibleTimer / b.maxInvincible) * 100, 0, 100);
            this.el.bossShieldFill.style.width = `${pct}%`;
            this.el.bossShieldFill.classList.remove('disguise', 'exposed');
            this.el.bossShieldFill.classList.toggle('draining', b.rooftopChaseActive);
            this.el.bossShieldLabel.textContent = b.rooftopChaseActive
              ? `ROOFTOP CHASE DRAINING SHIELD (${b.invincibleTimer.toFixed(1)}s)`
              : `SYMBIOTE INVINCIBILITY — LURE TO ROOFTOPS (${b.invincibleTimer.toFixed(1)}s)`;
          }
        }
      }
    }

    // Center Banner Toast
    if (missions.bannerTimer > 0) {
      this.el.heroBanner.classList.remove('hidden');
      this.el.bannerTitle.textContent = missions.bannerText;
      this.el.bannerSub.textContent = missions.bannerSub;
    } else {
      this.el.heroBanner.classList.add('hidden');
    }

    // Neighborhood Chatter
    this.el.chatterText.textContent = missions.chatterText;

    // 3D Projected World Reticles (Real Building Anchor, Moving UFO Anchor & Rooftop/UFO Web-Zip!)
    const swingPrev = player.mode !== 'swing' ? player.previewAnchor : null;
    this._updateWorldMarker(this.el.anchorReticle, swingPrev, vpMatrix, screenW, screenH);
    if (swingPrev) {
      const isUfo = swingPrev.kind === 'ufo';
      this.el.anchorReticle.classList.toggle('ufo-target', isUfo);
      const tag = this.el.anchorReticle.querySelector('.reticle-tag');
      if (tag) tag.textContent = isUfo ? 'UFO SWING' : 'SWING';
    }
    const zipPrev = player.mode !== 'zip' ? player.previewZip : null;
    this._updateWorldMarker(this.el.zipReticle, zipPrev, vpMatrix, screenW, screenH);
    if (zipPrev) {
      const isUfo = zipPrev.kind === 'ufo';
      this.el.zipReticle.classList.toggle('ufo-target', isUfo);
      const tag = this.el.zipReticle.querySelector('.reticle-tag');
      if (tag) tag.textContent = isUfo ? 'UFO ZIP' : 'ZIP';
    }

    if (missions.beacon) {
      const proj = m4ProjectToNDC(vpMatrix, { x: missions.beacon.x, y: missions.beacon.y + 4, z: missions.beacon.z });
      if (proj.visible) {
        this.el.beaconMarker.classList.remove('hidden');
        this.el.beaconMarker.style.left = `${clamp(proj.x * screenW, 30, screenW - 30)}px`;
        this.el.beaconMarker.style.top = `${clamp(proj.y * screenH, 60, screenH - 50)}px`;
        const d = Math.round(v3Dist(player.pos, missions.beacon));
        this.el.beaconDist.textContent = `${missions.beacon.label} • ${d}m`;
      } else {
        this.el.beaconMarker.classList.add('hidden');
      }
    } else {
      this.el.beaconMarker.classList.add('hidden');
    }

    // Rotating PS2 Circular City Minimap Radar (throttled to preset Hz on Chromebooks!)
    const mapInterval = perfStats?.preset?.minimapHz ? (1 / perfStats.preset.minimapHz) : 0.05;
    this.mapAccum += dt;
    if (this.mapAccum >= mapInterval) {
      this.mapAccum = 0;
      this._drawMinimap(player, missions, camYaw);
    }
  }

  _updateWorldMarker(el, worldPt, vpMatrix, w, h) {
    if (!worldPt) {
      el.classList.add('hidden');
      return;
    }
    const proj = m4ProjectToNDC(vpMatrix, worldPt);
    if (!proj.visible || proj.x < 0.04 || proj.x > 0.96 || proj.y < 0.06 || proj.y > 0.94) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.style.left = `${proj.x * w}px`;
    el.style.top = `${proj.y * h}px`;
  }

  _drawMinimap(player, missions, camYaw) {
    const ctx = this.mapCtx;
    const size = this.el.minimap.width;
    const half = size * 0.5;
    const scale = 0.54; // 1 meter -> 0.54 px (~133m radar radius)

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Dark PS2 radar grid
    ctx.fillStyle = '#0c1528';
    ctx.fillRect(0, 0, size, size);

    // Rotate map relative to camera facing so UP is always forward!
    ctx.translate(half, half);
    ctx.rotate(camYaw - Math.PI);

    // Draw city buildings
    ctx.fillStyle = 'rgba(100, 148, 210, 0.42)';
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
    ctx.lineWidth = 0.8;
    for (const b of this.city.buildings) {
      const rx = (b.cx - player.pos.x) * scale;
      const rz = (b.cz - player.pos.z) * scale;
      if (Math.abs(rx) > half + 24 || Math.abs(rz) > half + 24) continue;
      const rw = b.sx * scale;
      const rh = b.sz * scale;
      ctx.fillStyle = b.isLandmark ? 'rgba(250, 204, 21, 0.55)' : 'rgba(71, 118, 178, 0.48)';
      ctx.fillRect(rx - rw * 0.5, rz - rh * 0.5, rw, rh);
      ctx.strokeRect(rx - rw * 0.5, rz - rh * 0.5, rw, rh);
    }

    // Jeepneys (tiny orange blips)
    ctx.fillStyle = '#fb923c';
    for (const j of this.city.jeepneys) {
      const rx = (j.x - player.pos.x) * scale;
      const rz = (j.z - player.pos.z) * scale;
      if (rx * rx + rz * rz > half * half) continue;
      ctx.fillRect(rx - 1.6, rz - 1.6, 3.2, 3.2);
    }

    // Uncollected golden tokens
    ctx.fillStyle = '#fde047';
    for (const tok of this.city.tokens) {
      if (tok.collected) continue;
      const rx = (tok.x - player.pos.x) * scale;
      const rz = (tok.z - player.pos.z) * scale;
      if (rx * rx + rz * rz > (half - 4) * (half - 4)) continue;
      ctx.beginPath();
      ctx.arc(rx, rz, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Skinwalker Mimic Decoys (eerie pale-green blips!)
    ctx.fillStyle = '#86efac';
    for (const e of missions.enemies) {
      if (!e.isSkinwalkerDecoy || e.defeated) continue;
      const rx = (e.pos.x - player.pos.x) * scale;
      const rz = (e.pos.z - player.pos.z) * scale;
      if (rx * rx + rz * rz > (half - 4) * (half - 4)) continue;
      ctx.beginPath();
      ctx.arc(rx, rz, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gliding Flying-Saucer UFOs (glowing neon-emerald rings!)
    if (this.city.ufos) {
      for (const u of this.city.ufos) {
        if (u.destroyed) continue;
        const rx = (u.x - player.pos.x) * scale;
        const rz = (u.z - player.pos.z) * scale;
        if (rx * rx + rz * rz > (half - 5) * (half - 5)) continue;
        ctx.strokeStyle = u.invasionTarget ? '#4ade80' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, rz, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Collectible Caustic Black Web Powerup Pods (toxic-lime diamonds!)
    if (this.city.powerups) {
      ctx.fillStyle = '#a3e635';
      ctx.strokeStyle = '#050806';
      ctx.lineWidth = 1.4;
      for (const pw of this.city.powerups) {
        if (pw.respawnTimer > 0) continue;
        const rx = (pw.x - player.pos.x) * scale;
        const rz = (pw.z - player.pos.z) * scale;
        if (rx * rx + rz * rz > (half - 5) * (half - 5)) continue;
        ctx.beginPath();
        ctx.moveTo(rx, rz - 4);
        ctx.lineTo(rx + 4, rz);
        ctx.lineTo(rx, rz + 4);
        ctx.lineTo(rx - 4, rz);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Active Mission Beacon (clamped to radar edge if far away!)
    if (missions.beacon) {
      let rx = (missions.beacon.x - player.pos.x) * scale;
      let rz = (missions.beacon.z - player.pos.z) * scale;
      const d = Math.hypot(rx, rz);
      const maxR = half - 9;
      if (d > maxR) { rx = (rx / d) * maxR; rz = (rz / d) * maxR; }
      const c = missions.beacon.color;
      ctx.fillStyle = `rgb(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)})`;
      ctx.beginPath();
      ctx.arc(rx, rz, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();

    // Player chevron in dead center pointing up
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
