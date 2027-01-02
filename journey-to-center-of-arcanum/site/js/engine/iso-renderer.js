// Journey to the Center of Arcanum — High-DPI Painterly Isometric Renderer
// Features diamond-mapped hand-painted WebP ground textures, 3D beveled subterranean walls,
// moored Vendigrothian Airship, glowing mycelium & Voltaic pylons, articulated actors & dynamic gaslamp lighting.

import { ITEMS } from '../data/lore.js';

export const TILE_W = 104;
export const TILE_H = 52;

export class IsoRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 1.05, targetZoom: 1.05 };
    this.textures = {};
    this.tileSprites = {}; // key -> array of 4 pre-baked diamond canvases
    this.hoverTile = null;
    this.hoverEntity = null;
    this.ambientMotes = Array.from({ length: 44 }, () => ({
      rx: Math.random(),
      ry: Math.random(),
      s: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 0.015,
      vy: -0.008 - Math.random() * 0.018,
      phase: Math.random() * Math.PI * 2
    }));
    this._loadTextures();
  }

  _loadTextures() {
    const map = {
      cobble: 'assets/tex_cobble.webp',
      mycelium: 'assets/tex_mycelium.webp',
      foundry: 'assets/tex_foundry.webp',
      primeval: 'assets/tex_primeval.webp'
    };
    for (const [key, src] of Object.entries(map)) {
      const img = new Image();
      img.onload = () => {
        this.textures[key] = img;
        this.tileSprites[key] = this._bakeDiamondVariants(img, key);
      };
      img.src = src;
    }
  }

  _bakeDiamondVariants(img, key) {
    const variants = [];
    const offsets = [
      [0, 0],
      [64, 24],
      [24, 72],
      [88, 88]
    ];
    for (let v = 0; v < 4; v++) {
      const c = document.createElement('canvas');
      c.width = TILE_W + 4;
      c.height = TILE_H + 4;
      const g = c.getContext('2d');
      const cx = c.width / 2;
      const cy = c.height / 2;

      g.save();
      g.beginPath();
      g.moveTo(cx, cy - TILE_H / 2);
      g.lineTo(cx + TILE_W / 2, cy);
      g.lineTo(cx, cy + TILE_H / 2);
      g.lineTo(cx - TILE_W / 2, cy);
      g.closePath();
      g.clip();

      // Perspective-squashed draw of painted 256x256 swatch
      g.translate(cx, cy);
      g.scale(1, 0.5);
      g.rotate(Math.PI / 4);
      const ox = offsets[v][0];
      const oy = offsets[v][1];
      g.drawImage(img, ox, oy, 148, 148, -64, -64, 128, 128);
      g.restore();

      // Subtle diamond bevel seam so isometric grid reads crisply without killing painterly flow
      g.strokeStyle = key === 'foundry' ? 'rgba(220, 178, 92, 0.14)' : 'rgba(12, 10, 8, 0.22)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx, cy - TILE_H / 2);
      g.lineTo(cx + TILE_W / 2, cy);
      g.lineTo(cx, cy + TILE_H / 2);
      g.lineTo(cx - TILE_W / 2, cy);
      g.closePath();
      g.stroke();

      variants.push(c);
    }
    return variants;
  }

  worldToScreen(wx, wy, wz = 0) {
    const isoX = (wx - wy) * (TILE_W / 2);
    const isoY = (wx + wy) * (TILE_H / 2) - wz * 34;
    const z = this.camera.zoom;
    return {
      x: (isoX - this.camera.x) * z + this.canvas.clientWidth / 2,
      y: (isoY - this.camera.y) * z + this.canvas.clientHeight / 2
    };
  }

  screenToWorld(sx, sy) {
    const z = this.camera.zoom;
    const isoX = (sx - this.canvas.clientWidth / 2) / z + this.camera.x;
    const isoY = (sy - this.canvas.clientHeight / 2) / z + this.camera.y;
    const wx = (isoX / (TILE_W / 2) + isoY / (TILE_H / 2)) / 2;
    const wy = (isoY / (TILE_H / 2) - isoX / (TILE_W / 2)) / 2;
    return { x: wx, y: wy };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  centerOn(wx, wy, immediate = false) {
    const targetX = (wx - wy) * (TILE_W / 2);
    const targetY = (wx + wy) * (TILE_H / 2) - 18;
    if (immediate) {
      this.camera.x = targetX;
      this.camera.y = targetY;
    } else {
      this.camera.x += (targetX - this.camera.x) * 0.12;
      this.camera.y += (targetY - this.camera.y) * 0.12;
    }
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * 0.15;
  }

  render(state, dt = 0.016) {
    this.resize();
    const ctx = this.ctx;
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    const zone = state.zones[state.currentZoneId];
    const pal = zone.palette;
    const t = state.time;

    this.centerOn(state.player.x, state.player.y, false);

    // Deep atmospheric backdrop
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    bgGrad.addColorStop(0, pal.wallLeft);
    bgGrad.addColorStop(1, pal.fogColor);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    // 1. Draw Floor & Water Tiles (painter's order x+y)
    const groundSprites = this.tileSprites[pal.groundTex];
    const altSprites = this.tileSprites[pal.altTex];

    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        const code = zone.tiles[y][x];
        if (code === 1) continue; // walls drawn in depth-sorted pass with actors
        const sx = (x - y) * (TILE_W / 2);
        const sy = (x + y) * (TILE_H / 2);

        // Quick frustum cull
        const screenX = (sx - this.camera.x) * this.camera.zoom + W / 2;
        const screenY = (sy - this.camera.y) * this.camera.zoom + H / 2;
        if (screenX < -160 || screenX > W + 160 || screenY < -140 || screenY > H + 160) continue;

        const hash = ((x * 73 + y * 151) >>> 0) & 3;

        if (code === 3) {
          this._drawWaterTile(ctx, sx, sy, pal, t, x, y);
        } else {
          const sprites = code === 2 && altSprites ? altSprites : groundSprites;
          if (sprites) {
            ctx.drawImage(sprites[hash], sx - TILE_W / 2 - 2, sy - TILE_H / 2 - 2);
          } else {
            this._drawDiamond(ctx, sx, sy, code === 2 ? pal.wallTop : '#383028', 'rgba(0,0,0,0.22)');
          }

          if (code === 4) {
            this._drawRailOverlay(ctx, sx, sy, pal, zone, x, y);
          } else if (code === 5) {
            this._drawHarmonicPad(ctx, sx, sy, pal, t);
          }
        }
      }
    }

    // Hover tile diamond indicator & path breadcrumbs
    if (this.hoverTile) {
      const { x, y } = this.hoverTile;
      if (x >= 0 && y >= 0 && x < zone.width && y < zone.height && zone.tiles[y][x] !== 1 && zone.tiles[y][x] !== 3) {
        const sx = (x - y) * (TILE_W / 2);
        const sy = (x + y) * (TILE_H / 2);
        this._drawDiamond(ctx, sx, sy, 'rgba(245, 204, 108, 0.14)', 'rgba(245, 204, 108, 0.72)');
      }
    }
    if (state.player.path.length > 0) {
      ctx.fillStyle = 'rgba(245, 208, 120, 0.65)';
      for (const wp of state.player.path) {
        const sx = (wp.x - wp.y) * (TILE_W / 2);
        const sy = (wp.x + wp.y) * (TILE_H / 2);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Depth-Sorted Renderables: Walls, Props, Containers, NPCs, Companions, Enemies, Player
    const drawables = [];

    // Only include border/visible wall tiles adjacent to non-wall tiles for dramatic subterranean silhouettes + speed
    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        if (zone.tiles[y][x] !== 1) continue;
        // Skip interior deep solid rock not near open space
        let nearOpen = false;
        for (let dy = -1; dy <= 1 && !nearOpen; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < zone.width && ny < zone.height && zone.tiles[ny][nx] !== 1) {
              nearOpen = true; break;
            }
          }
        }
        if (!nearOpen) continue;
        const sx = (x - y) * (TILE_W / 2);
        const sy = (x + y) * (TILE_H / 2);
        const screenX = (sx - this.camera.x) * this.camera.zoom + W / 2;
        const screenY = (sy - this.camera.y) * this.camera.zoom + H / 2;
        if (screenX < -160 || screenX > W + 160 || screenY < -180 || screenY > H + 180) continue;
        drawables.push({ depth: x + y - 0.15, draw: () => this._drawWallBlock(ctx, sx, sy, pal, x, y) });
      }
    }

    // Props
    for (const prop of zone.props) {
      drawables.push({
        depth: prop.x + prop.y,
        draw: () => this._drawProp(ctx, prop, pal, t, this.hoverEntity?.ref === prop)
      });
    }

    // Containers
    for (const cont of zone.containers) {
      drawables.push({
        depth: cont.x + cont.y,
        draw: () => this._drawContainer(ctx, cont, t, this.hoverEntity?.ref === cont)
      });
    }

    // NPCs
    for (const npc of zone.npcs) {
      drawables.push({
        depth: npc.x + npc.y,
        draw: () => this._drawHumanoid(ctx, npc.x, npc.y, npc.sprite, {
          name: npc.name,
          subtitle: npc.title,
          ringColor: '#e9c46a',
          hovered: this.hoverEntity?.ref === npc,
          animPhase: t * 1.4,
          facing: 1,
          marker: npc.isMerchant ? '⚖️' : (npc.recruitable ? '★' : '!')
        })
      });
    }

    // Companions
    for (const c of state.companions) {
      if (c.hp <= 0) continue;
      drawables.push({
        depth: c.x + c.y,
        draw: () => this._drawHumanoid(ctx, c.x, c.y, c.sprite, {
          name: c.name,
          hpPct: c.hp / c.maxHp,
          ringColor: '#5eead4',
          animPhase: c.animPhase,
          attackAnim: c.attackAnim,
          facing: c.facing,
          isSpider: c.sprite.hat === 'spider'
        })
      });
    }

    // Enemies
    for (const e of zone.enemies) {
      if (e.dead) continue;
      const dormant = e.dormantUntilFlag && !state.flags[e.dormantUntilFlag];
      if (dormant) continue;
      drawables.push({
        depth: e.x + e.y,
        draw: () => this._drawEnemy(ctx, e, t, state.selectedTargetId === e.uid || this.hoverEntity?.ref === e)
      });
    }

    // Player
    const p = state.player;
    const weapon = ITEMS[p.weaponId];
    drawables.push({
      depth: p.x + p.y,
      draw: () => this._drawHumanoid(ctx, p.x, p.y, p.sprite, {
        name: p.name,
        hpPct: p.hp / p.maxHp,
        ringColor: p.aptitude < -15 ? '#c084fc' : (p.aptitude > 15 ? '#fbbf24' : '#5eead4'),
        isPlayer: true,
        shield: p.shieldTimer > 0,
        animPhase: p.animPhase,
        attackAnim: p.attackAnim,
        facing: p.facing,
        weaponKind: weapon?.kind || 'melee',
        weaponColor: weapon?.magickRating ? '#7dd3fc' : (weapon?.lightning ? '#38bdf8' : '#d6b267')
      })
    });

    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw();

    // 3. Projectiles & Particles
    for (const pr of state.projectiles) {
      const sx = (pr.x - pr.y) * (TILE_W / 2);
      const sy = (pr.x + pr.y) * (TILE_H / 2) - 24;
      ctx.save();
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(sx, sy, pr.isSpell ? 6.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, pr.isSpell ? 3 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pt of state.particles) {
      const sx = (pt.x - pt.y) * (TILE_W / 2);
      const sy = (pt.x + pt.y) * (TILE_H / 2) - pt.z * 28;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sx, sy, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Dynamic Gaslamp / Bioluminescent / Voltaic Additive Light Halos
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of zone.lights) {
      const lx = (l.x - l.y) * (TILE_W / 2);
      const ly = (l.x + l.y) * (TILE_H / 2) - 10;
      const flicker = 0.94 + 0.06 * Math.sin(t * 4.5 + l.x * 2.1);
      const rad = l.r * 52 * flicker;
      const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
      grad.addColorStop(0, l.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Player's warm brass lantern aura
    const plx = (p.x - p.y) * (TILE_W / 2);
    const ply = (p.x + p.y) * (TILE_H / 2) - 20;
    const pGrad = ctx.createRadialGradient(plx, ply, 6, plx, ply, 175);
    pGrad.addColorStop(0, p.aptitude < -20 ? 'rgba(168, 120, 255, 0.24)' : 'rgba(255, 198, 108, 0.24)');
    pGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(plx, ply, 175, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Floating Serif Combat & Loot Callouts
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    for (const fl of state.floaters) {
      const sx = (fl.x - fl.y) * (TILE_W / 2);
      const rise = (1 - fl.life / fl.maxLife) * 42;
      const sy = (fl.x + fl.y) * (TILE_H / 2) - 48 - rise;
      ctx.globalAlpha = Math.min(1, fl.life * 2);
      ctx.fillStyle = 'rgba(10, 8, 6, 0.85)';
      ctx.fillText(fl.text, sx + 1.5, sy + 1.5);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, sx, sy);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 6. Screen-Space Ambient Subterranean Spores / Steam Motes + Victorian Edge Vignette
    for (const m of this.ambientMotes) {
      m.rx = (m.rx + m.vx * dt + 1) % 1;
      m.ry = (m.ry + m.vy * dt + 1) % 1;
      const alpha = 0.16 + 0.22 * Math.abs(Math.sin(t * 1.4 + m.phase));
      ctx.fillStyle = pal.glowTint;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(m.rx * W, m.ry * H, m.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8, 6, 4, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  _drawDiamond(ctx, sx, sy, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - TILE_H / 2);
    ctx.lineTo(sx + TILE_W / 2, sy);
    ctx.lineTo(sx, sy + TILE_H / 2);
    ctx.lineTo(sx - TILE_W / 2, sy);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
  }

  _drawWaterTile(ctx, sx, sy, pal, t, x, y) {
    const wave = Math.sin(t * 2.2 + x * 0.7 + y * 0.9) * 0.5 + 0.5;
    const g = ctx.createLinearGradient(sx - TILE_W / 2, sy - TILE_H / 2, sx + TILE_W / 2, sy + TILE_H / 2);
    g.addColorStop(0, pal.waterA);
    g.addColorStop(0.5, pal.waterB);
    g.addColorStop(1, pal.waterA);
    this._drawDiamond(ctx, sx, sy + 7, g, 'rgba(255,255,255,0.06)');
    // Shimmer line
    ctx.strokeStyle = `rgba(210, 255, 250, ${0.12 + wave * 0.2})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx - 16 + wave * 8, sy + 6);
    ctx.lineTo(sx + 12 + wave * 8, sy + 6);
    ctx.stroke();
  }

  _drawRailOverlay(ctx, sx, sy, pal, zone, x, y) {
    // Timber deck / sleepers + tarnished brass twin rails
    const horiz = (x > 0 && zone.tiles[y][x - 1] === 4) || (x < zone.width - 1 && zone.tiles[y][x + 1] === 4);
    ctx.save();
    ctx.strokeStyle = 'rgba(58, 38, 22, 0.75)';
    ctx.lineWidth = 5;
    for (let i = -2; i <= 2; i++) {
      const f = i * 0.18;
      if (horiz) {
        const rx = sx + f * (TILE_W / 2);
        const ry = sy + f * (TILE_H / 2);
        ctx.beginPath(); ctx.moveTo(rx - 14, ry + 7); ctx.lineTo(rx + 14, ry - 7); ctx.stroke();
      } else {
        const rx = sx - f * (TILE_W / 2);
        const ry = sy + f * (TILE_H / 2);
        ctx.beginPath(); ctx.moveTo(rx - 14, ry - 7); ctx.lineTo(rx + 14, ry + 7); ctx.stroke();
      }
    }
    ctx.strokeStyle = pal.railColor;
    ctx.lineWidth = 2.2;
    const dx = horiz ? TILE_W / 2 : -TILE_W / 2;
    const dy = TILE_H / 2;
    for (const off of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(sx - dx * 0.5 + (horiz ? off : off), sy - dy * 0.5 + (horiz ? -off * 0.5 : off * 0.5));
      ctx.lineTo(sx + dx * 0.5 + (horiz ? off : off), sy + dy * 0.5 + (horiz ? -off * 0.5 : off * 0.5));
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHarmonicPad(ctx, sx, sy, pal, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    ctx.save();
    ctx.strokeStyle = pal.glowTint;
    ctx.globalAlpha = 0.35 + pulse * 0.38;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 28, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawWallBlock(ctx, sx, sy, pal, x, y) {
    const h = 44 + ((x * 31 + y * 17) % 14);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    // Left extruded cliff face
    ctx.fillStyle = pal.wallLeft;
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy);
    ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx, sy + hh - h);
    ctx.lineTo(sx - hw, sy - h);
    ctx.closePath();
    ctx.fill();

    // Right extruded cliff face (darker shadow side)
    ctx.fillStyle = pal.wallRight;
    ctx.beginPath();
    ctx.moveTo(sx, sy + hh);
    ctx.lineTo(sx + hw, sy);
    ctx.lineTo(sx + hw, sy - h);
    ctx.lineTo(sx, sy + hh - h);
    ctx.closePath();
    ctx.fill();

    // Top crown diamond
    ctx.fillStyle = pal.wallTop;
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh - h);
    ctx.lineTo(sx + hw, sy - h);
    ctx.lineTo(sx, sy + hh - h);
    ctx.lineTo(sx - hw, sy - h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 194, 118, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Subtle stone masonry courses on cliff faces
    ctx.strokeStyle = 'rgba(8, 6, 4, 0.28)';
    ctx.lineWidth = 1;
    for (let row = 1; row <= 2; row++) {
      const ry = (h / 3) * row;
      ctx.beginPath();
      ctx.moveTo(sx - hw, sy - ry);
      ctx.lineTo(sx, sy + hh - ry);
      ctx.lineTo(sx + hw, sy - ry);
      ctx.stroke();
    }

    // Occasional bioluminescent or brass mineral vein on cliff face
    if ((x + y * 3) % 4 === 0) {
      ctx.strokeStyle = pal.glowTint;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx - hw * 0.6, sy - h * 0.72);
      ctx.lineTo(sx - hw * 0.25, sy - h * 0.35);
      ctx.lineTo(sx - hw * 0.12, sy - h * 0.15);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  _drawProp(ctx, prop, pal, t, hovered) {
    const sx = (prop.x - prop.y) * (TILE_W / 2);
    const sy = (prop.x + prop.y) * (TILE_H / 2);
    ctx.save();

    if (hovered && prop.interactive) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 34, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    switch (prop.kind) {
      case 'gaslamp': {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(sx, sy + 2, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#2c2520'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 54); ctx.stroke();
        ctx.strokeStyle = '#c59748'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, sy - 54); ctx.lineTo(sx + 10, sy - 54); ctx.stroke();
        // Glowing warm lantern cage
        ctx.fillStyle = '#ffdf8e';
        ctx.shadowColor = '#ffae42'; ctx.shadowBlur = 18;
        ctx.beginPath(); ctx.arc(sx + 10, sy - 49, 6, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'airship_dock': {
        // Moored 1935 Vendigrothian Airship V.A.S. Concord bobbing at the northern gantry!
        const bob = Math.sin(t * 1.4) * 5;
        // Mooring tower mast
        ctx.strokeStyle = '#8b6a37'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(sx - 34, sy + 8); ctx.lineTo(sx - 34, sy - 68); ctx.stroke();
        ctx.strokeStyle = '#d9b25a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx - 34, sy - 62); ctx.lineTo(sx + 6, sy - 68 + bob); ctx.stroke();

        // Airship shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.ellipse(sx + 28, sy + 6, 62, 22, 0, 0, Math.PI * 2); ctx.fill();

        // Gondola cabin
        ctx.fillStyle = '#4e3322';
        ctx.strokeStyle = '#d6a852'; ctx.lineWidth = 1.8;
        ctx.fillRect(sx + 6, sy - 40 + bob, 44, 16);
        ctx.strokeRect(sx + 6, sy - 40 + bob, 44, 16);
        // Illuminated cabin portholes
        ctx.fillStyle = '#ffe18c';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.arc(sx + 14 + i * 9, sy - 32 + bob, 2.3, 0, Math.PI * 2); ctx.fill();
        }
        // Suspension cables
        ctx.strokeStyle = '#bfa065'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + 10, sy - 40 + bob); ctx.lineTo(sx + 4, sy - 62 + bob);
        ctx.moveTo(sx + 46, sy - 40 + bob); ctx.lineTo(sx + 54, sy - 62 + bob);
        ctx.stroke();

        // Sleek copper-ribbed dirigible hull + tail fins & spinning brass propeller
        ctx.fillStyle = '#5e3c22';
        ctx.strokeStyle = '#d9b25a'; ctx.lineWidth = 1.6;
        // Rear dorsal & ventral stabilizer fins
        ctx.beginPath();
        ctx.moveTo(sx + 84, sy - 76 + bob);
        ctx.lineTo(sx + 106, sy - 98 + bob);
        ctx.lineTo(sx + 96, sy - 68 + bob);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        const hullGrad = ctx.createLinearGradient(sx - 20, sy - 102 + bob, sx + 80, sy - 44 + bob);
        hullGrad.addColorStop(0, '#e3ba6e');
        hullGrad.addColorStop(0.35, '#9d6838');
        hullGrad.addColorStop(0.75, '#59361e');
        hullGrad.addColorStop(1, '#26170f');
        ctx.fillStyle = hullGrad;
        ctx.beginPath();
        ctx.ellipse(sx + 30, sy - 72 + bob, 66, 26, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f0cf80'; ctx.lineWidth = 2;
        ctx.stroke();
        // Horizontal paneling seams
        ctx.strokeStyle = 'rgba(240, 207, 128, 0.35)'; ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx - 32, sy - 68 + bob); ctx.quadraticCurveTo(sx + 30, sy - 82 + bob, sx + 92, sy - 76 + bob);
        ctx.moveTo(sx - 30, sy - 64 + bob); ctx.quadraticCurveTo(sx + 30, sy - 58 + bob, sx + 90, sy - 70 + bob);
        ctx.stroke();
        // Glowing Vendigrothian aether containment ring + animated propeller blur
        ctx.strokeStyle = 'rgba(94, 242, 230, 0.82)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(sx + 30, sy - 72 + bob, 14, 24, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 224, 150, 0.72)'; ctx.lineWidth = 2;
        const propH = 7 + Math.abs(Math.sin(t * 24)) * 7;
        ctx.beginPath();
        ctx.moveTo(sx + 54, sy - 32 + bob - propH);
        ctx.lineTo(sx + 54, sy - 32 + bob + propH);
        ctx.stroke();
        break;
      }

      case 'bore_lift': {
        // Brass-and-iron steam elevator gantry
        ctx.fillStyle = '#29221c';
        this._drawDiamond(ctx, sx, sy, '#352c24', '#d8ae58');
        ctx.strokeStyle = '#c59748'; ctx.lineWidth = 3;
        // 4 corner vertical cage beams
        const posts = [[-22, -4], [22, -4], [0, 10], [0, -14]];
        for (const [px, py] of posts) {
          ctx.beginPath(); ctx.moveTo(sx + px, sy + py); ctx.lineTo(sx + px, sy + py - 58); ctx.stroke();
        }
        // Top crossbeam + pulley chain
        ctx.strokeStyle = '#e7c572'; ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(sx - 24, sy - 62); ctx.lineTo(sx + 24, sy - 62);
        ctx.moveTo(sx, sy - 62); ctx.lineTo(sx, sy - 110);
        ctx.stroke();
        // Glowing beacon crystal on gantry
        ctx.fillStyle = pal.glowTint;
        ctx.shadowColor = pal.glowTint; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(sx, sy - 66, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'aether_mole': {
        // Franklin Payne's gigantic wrecked steam boring engine!
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.ellipse(sx + 6, sy + 8, 66, 30, 0, 0, Math.PI * 2); ctx.fill();
        // Riveted brass boiler hull
        const grad = ctx.createLinearGradient(sx - 46, sy - 58, sx + 30, sy + 8);
        grad.addColorStop(0, '#c8974c');
        grad.addColorStop(0.6, '#6d4b26');
        grad.addColorStop(1, '#312113');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.ellipse(sx - 12, sy - 26, 44, 26, -0.18, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ecc674'; ctx.lineWidth = 2; ctx.stroke();
        // Conical spiral rotary drill head!
        ctx.fillStyle = '#5c6066';
        ctx.beginPath();
        ctx.moveTo(sx + 22, sy - 46);
        ctx.lineTo(sx + 74, sy - 22);
        ctx.lineTo(sx + 26, sy - 4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#d4d8df'; ctx.lineWidth = 2; ctx.stroke();
        // Glowing coal furnace window
        ctx.fillStyle = '#ff8a3d';
        ctx.shadowColor = '#ff6a1a'; ctx.shadowBlur = 14;
        ctx.fillRect(sx - 42, sy - 28, 16, 12);
        ctx.shadowBlur = 0;
        break;
      }

      case 'giant_mushroom': {
        const tint = prop.tint || '#48f0dc';
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(sx, sy + 4, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
        // Curved stalk
        ctx.fillStyle = '#9db5ad';
        ctx.beginPath();
        ctx.moveTo(sx - 7, sy + 2);
        ctx.quadraticCurveTo(sx - 11, sy - 28, sx - 5, sy - 54);
        ctx.lineTo(sx + 6, sy - 54);
        ctx.quadraticCurveTo(sx + 10, sy - 24, sx + 8, sy + 2);
        ctx.closePath();
        ctx.fill();
        // Bioluminescent dome cap
        const capG = ctx.createRadialGradient(sx - 6, sy - 64, 4, sx, sy - 54, 34);
        capG.addColorStop(0, '#ffffff');
        capG.addColorStop(0.35, tint);
        capG.addColorStop(1, '#123e44');
        ctx.fillStyle = capG;
        ctx.shadowColor = tint; ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 52, 32, 16, 0, Math.PI, Math.PI * 2);
        ctx.quadraticCurveTo(sx, sy - 42, sx - 32, sy - 52);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'voltaic_pylon': {
        ctx.fillStyle = '#1f1d2b';
        ctx.strokeStyle = '#d8b058'; ctx.lineWidth = 2;
        ctx.fillRect(sx - 12, sy - 56, 24, 58);
        ctx.strokeRect(sx - 12, sy - 56, 24, 58);
        // Copper rings
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(sx, sy - 18 - i * 14, 17, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Crackling Voltaic orb
        const pulse = 0.7 + 0.3 * Math.sin(t * 7 + prop.x);
        ctx.fillStyle = '#7dd3fc';
        ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 22 * pulse;
        ctx.beginPath(); ctx.arc(sx, sy - 64, 8 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'core_heart': {
        // Colossal Floating Concordium Core of Arcanum!
        const hover = Math.sin(t * 2.2) * 8;
        // Rotating brass astrolabe rings
        ctx.strokeStyle = '#f2c86b'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 64 + hover, 52, 20, Math.sin(t * 0.9) * 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#5ef2e6'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 64 + hover, 40, 28, -Math.cos(t * 1.1) * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        // Faceted glowing crystal spire
        const cGrad = ctx.createLinearGradient(sx, sy - 115 + hover, sx, sy - 18 + hover);
        cGrad.addColorStop(0, '#ffffff');
        cGrad.addColorStop(0.4, '#5ef2e6');
        cGrad.addColorStop(0.75, '#f5c451');
        cGrad.addColorStop(1, '#a855f7');
        ctx.fillStyle = cGrad;
        ctx.shadowColor = '#5ef2e6'; ctx.shadowBlur = 32;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 118 + hover);
        ctx.lineTo(sx + 24, sy - 64 + hover);
        ctx.lineTo(sx, sy - 16 + hover);
        ctx.lineTo(sx - 24, sy - 64 + hover);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }

      case 'workbench': {
        ctx.fillStyle = '#5a3b23';
        ctx.strokeStyle = '#d4a652'; ctx.lineWidth = 1.8;
        ctx.fillRect(sx - 24, sy - 24, 48, 22);
        ctx.strokeRect(sx - 24, sy - 24, 48, 22);
        // Brass anvil & glowing blueprint
        ctx.fillStyle = '#4f9bff';
        ctx.fillRect(sx - 16, sy - 21, 16, 10);
        ctx.fillStyle = '#d8b058';
        ctx.beginPath(); ctx.arc(sx + 12, sy - 16, 6, 0, Math.PI * 2); ctx.fill();
        break;
      }

      case 'steam_boiler': {
        ctx.fillStyle = '#6c4927';
        ctx.strokeStyle = '#deb560'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(sx - 20, sy - 50, 40, 50, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff9842';
        ctx.fillRect(sx - 10, sy - 20, 20, 12);
        // Rising steam puff
        const puffY = (t * 24) % 36;
        ctx.fillStyle = `rgba(220, 225, 230, ${0.35 - puffY / 110})`;
        ctx.beginPath(); ctx.arc(sx, sy - 56 - puffY, 7 + puffY * 0.25, 0, Math.PI * 2); ctx.fill();
        break;
      }

      case 'crystal_cluster': {
        ctx.shadowColor = '#5ef2e6'; ctx.shadowBlur = 14;
        const spikes = [[-10, 32], [0, 44], [11, 28]];
        for (const [ox, hh] of spikes) {
          ctx.fillStyle = ox === 0 ? '#7ef9ee' : '#32c8c8';
          ctx.beginPath();
          ctx.moveTo(sx + ox - 6, sy);
          ctx.lineTo(sx + ox, sy - hh);
          ctx.lineTo(sx + ox + 6, sy);
          ctx.closePath();
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        break;
      }

      case 'primeval_fern': {
        ctx.strokeStyle = '#2d8a4e'; ctx.lineWidth = 3.2;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + i * 14, sy - 26, sx + i * 22, sy - 10 - Math.abs(i) * 4);
          ctx.stroke();
        }
        break;
      }

      case 'precursor_mural': {
        ctx.fillStyle = '#383024';
        ctx.strokeStyle = '#f2c86b'; ctx.lineWidth = 2.4;
        ctx.fillRect(sx - 28, sy - 66, 56, 66);
        ctx.strokeRect(sx - 28, sy - 66, 56, 66);
        // Glowing twin-helix glyph
        ctx.strokeStyle = '#5ef2e6'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy - 34, 16, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#f5c451';
        ctx.beginPath(); ctx.arc(sx, sy - 34, 9, 0, Math.PI * 2); ctx.stroke();
        break;
      }

      case 'signpost': {
        ctx.fillStyle = '#5a3b22';
        ctx.fillRect(sx - 3, sy - 36, 6, 36);
        ctx.fillStyle = '#2b2017';
        ctx.strokeStyle = '#e5bd66'; ctx.lineWidth = 1.8;
        ctx.fillRect(sx - 20, sy - 44, 40, 20);
        ctx.strokeRect(sx - 20, sy - 44, 40, 20);
        break;
      }

      case 'crates': {
        ctx.fillStyle = '#684828'; ctx.strokeStyle = '#2e1d10'; ctx.lineWidth = 1.6;
        ctx.fillRect(sx - 18, sy - 22, 22, 22); ctx.strokeRect(sx - 18, sy - 22, 22, 22);
        ctx.fillStyle = '#7d5932';
        ctx.fillRect(sx - 2, sy - 16, 18, 18); ctx.strokeRect(sx - 2, sy - 16, 18, 18);
        break;
      }

      default:
        break;
    }

    if (hovered && prop.label) {
      this._drawNameplate(ctx, sx, sy - 74, prop.label, '#fde68a');
    }
    ctx.restore();
  }

  _drawContainer(ctx, cont, t, hovered) {
    const sx = (cont.x - cont.y) * (TILE_W / 2);
    const sy = (cont.x + cont.y) * (TILE_H / 2);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 3, 18, 9, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = cont.opened ? '#3a2d22' : '#6f4824';
    ctx.strokeStyle = hovered ? '#fde047' : '#d8ae58';
    ctx.lineWidth = hovered ? 2.6 : 1.8;
    ctx.fillRect(sx - 14, sy - 18, 28, 18);
    ctx.strokeRect(sx - 14, sy - 18, 28, 18);
    // Brass clasp / gleam
    if (!cont.opened) {
      const gleam = 0.65 + 0.35 * Math.sin(t * 4 + cont.x);
      ctx.fillStyle = cont.locked ? '#f87171' : `rgba(253, 224, 71, ${gleam})`;
      ctx.fillRect(sx - 3, sy - 11, 6, 6);
    }
    if (hovered) {
      const status = cont.opened ? '(Looted)' : (cont.locked ? '(Locked)' : '(Open)');
      this._drawNameplate(ctx, sx, sy - 30, `${cont.name} ${status}`, '#fde68a');
    }
    ctx.restore();
  }

  _drawHumanoid(ctx, wx, wy, sp, opts = {}) {
    const sx = (wx - wy) * (TILE_W / 2);
    const sy = (wx + wy) * (TILE_H / 2);
    const h = sp.height || 1.0;
    const stride = Math.sin(opts.animPhase || 0) * 3.2;
    const bob = Math.abs(Math.cos(opts.animPhase || 0)) * 2.2;
    const lunge = opts.attackAnim ? Math.sin(opts.attackAnim * 11) * 8 * (opts.facing || 1) : 0;

    ctx.save();
    // Foot ring & contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = opts.ringColor || '#e9c46a';
    ctx.lineWidth = opts.hovered || opts.isPlayer ? 2.4 : 1.5;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 19, 9.5, 0, 0, Math.PI * 2); ctx.stroke();

    if (opts.isSpider) {
      // Clockwork Arachnid Ally!
      ctx.strokeStyle = '#d4a348'; ctx.lineWidth = 2.2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx, sy - 10);
        ctx.lineTo(sx + i * 10, sy - 16 + Math.sin((opts.animPhase || 0) + i) * 3);
        ctx.lineTo(sx + i * 13, sy + 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#a87832';
      ctx.beginPath(); ctx.ellipse(sx, sy - 12, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(sx + 4, sy - 13, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    const bx = sx + lunge;
    const by = sy - bob;

    // Boots & Trousers
    ctx.strokeStyle = '#1b1511'; ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 4.5, by - 14 * h); ctx.lineTo(bx - 5 - stride, by - 1);
    ctx.moveTo(bx + 4.5, by - 14 * h); ctx.lineTo(bx + 5 + stride, by - 1);
    ctx.stroke();

    // Flowing Victorian overcoat / cloak with volumetric gradient & brass lapels
    const coatGrad = ctx.createLinearGradient(bx - 12, by - 38 * h, bx + 12, by - 10 * h);
    coatGrad.addColorStop(0, sp.coat || '#4b382c');
    coatGrad.addColorStop(1, '#19130f');
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(bx - 12.5, by - 10 * h);
    ctx.lineTo(bx - 11, by - 34 * h);
    ctx.quadraticCurveTo(bx, by - 39 * h, bx + 11, by - 34 * h);
    ctx.lineTo(bx + 12.5, by - 10 * h);
    ctx.quadraticCurveTo(bx, by - 7 * h, bx - 12.5, by - 10 * h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = sp.trim || '#c79a4b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Waistcoat V-lapel + brass belt buckle
    ctx.fillStyle = 'rgba(245, 226, 186, 0.22)';
    ctx.beginPath();
    ctx.moveTo(bx - 4, by - 35 * h);
    ctx.lineTo(bx, by - 25 * h);
    ctx.lineTo(bx + 4, by - 35 * h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = sp.trim || '#d8b058';
    ctx.fillRect(bx - 9, by - 21 * h, 18, 2.5);

    // Held weapon & off-hand brass expedition lantern (on player)
    const dir = opts.facing || 1;
    ctx.strokeStyle = opts.weaponColor || '#d6b267';
    ctx.lineWidth = opts.weaponKind === 'firearm' ? 3.2 : 2.6;
    ctx.beginPath();
    ctx.moveTo(bx + dir * 9, by - 25 * h);
    ctx.lineTo(bx + dir * (opts.weaponKind === 'firearm' ? 24 : 21), by - (opts.weaponKind === 'firearm' ? 27 : 38) * h);
    ctx.stroke();
    if (opts.isPlayer) {
      ctx.fillStyle = '#ffe082';
      ctx.shadowColor = '#ffae42'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(bx - dir * 13, by - 24 * h, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Head with warm chiaroscuro shading
    const headGrad = ctx.createRadialGradient(bx - 2, by - 45 * h, 1, bx, by - 43 * h, 9);
    headGrad.addColorStop(0, sp.skin || '#e2b997');
    headGrad.addColorStop(1, '#6f4e37');
    ctx.fillStyle = headGrad;
    ctx.beginPath(); ctx.arc(bx, by - 43 * h, 8.4, 0, Math.PI * 2); ctx.fill();
    // Subtle eyes
    ctx.fillStyle = '#1b140e';
    ctx.fillRect(bx + dir * 1.2 - 3, by - 44 * h, 1.8, 1.8);
    ctx.fillRect(bx + dir * 1.2 + 1.5, by - 44 * h, 1.8, 1.8);

    // Beard for dwarves
    if (sp.beard) {
      ctx.fillStyle = sp.beard;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by - 40 * h);
      ctx.lineTo(bx, by - 29 * h);
      ctx.lineTo(bx + 7, by - 40 * h);
      ctx.closePath();
      ctx.fill();
    }

    // Distinct Victorian Headgear & Automaton Face
    if (sp.hat === 'pith_helmet') {
      ctx.fillStyle = '#c8b282';
      ctx.beginPath(); ctx.ellipse(bx, by - 49 * h, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx, by - 50 * h, 8.5, Math.PI, 0); ctx.fill();
    } else if (sp.hat === 'goggles' || sp.hat === 'miner_lamp') {
      ctx.fillStyle = '#4e3c2c';
      ctx.beginPath(); ctx.arc(bx, by - 47 * h, 8.6, Math.PI, 0); ctx.fill();
      ctx.fillStyle = sp.hat === 'miner_lamp' ? '#ffe07d' : '#f2c86b';
      ctx.beginPath(); ctx.arc(bx + dir * 2, by - 49 * h, 3.2, 0, Math.PI * 2); ctx.fill();
    } else if (sp.hat === 'automaton') {
      ctx.fillStyle = '#b98842';
      ctx.beginPath(); ctx.arc(bx, by - 43 * h, 8.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2cf7e'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#ffdf78';
      ctx.beginPath();
      ctx.arc(bx - 2.5, by - 43 * h, 2, 0, Math.PI * 2);
      ctx.arc(bx + 3.2, by - 43 * h, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (sp.hat === 'hood') {
      ctx.fillStyle = sp.coat;
      ctx.beginPath(); ctx.arc(bx, by - 44 * h, 9.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    } else if (sp.hat === 'circlet') {
      ctx.fillStyle = sp.hair || '#d8dde6';
      ctx.beginPath(); ctx.arc(bx, by - 46 * h, 8.5, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e6f7f5'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(bx - 7, by - 47 * h); ctx.lineTo(bx + 7, by - 47 * h); ctx.stroke();
    } else {
      ctx.fillStyle = sp.hair || '#3a2618';
      ctx.beginPath(); ctx.arc(bx, by - 46 * h, 8.4, Math.PI, 0); ctx.fill();
    }

    // Arcane Force Shield aura
    if (opts.shield) {
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.78)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(bx, by - 27 * h, 18, 28 * h, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Compact health bar or NPC quest marker
    if (opts.hpPct !== undefined && opts.hpPct < 0.999) {
      this._drawHealthBar(ctx, bx, by - 60 * h, opts.hpPct, opts.isPlayer ? '#4ade80' : '#5eead4');
    }
    if (opts.marker) {
      ctx.font = 'bold 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(opts.marker, bx, by - 58 * h);
    }
    if (opts.hovered || opts.isPlayer) {
      this._drawNameplate(ctx, bx, by - 68 * h, opts.name, opts.isPlayer ? '#f6e7c1' : '#fde68a');
    }
    ctx.restore();
  }

  _drawEnemy(ctx, e, t, highlighted) {
    const sx = (e.x - e.y) * (TILE_W / 2);
    const sy = (e.x + e.y) * (TILE_H / 2);
    const st = e.style;
    const sc = st.scale || 1.0;
    const bob = Math.sin(e.animPhase + t * 3) * 2.5;

    ctx.save();
    // Hostile crimson ring
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 18 * sc, 9 * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = highlighted ? '#fde047' : (e.isBoss ? '#f43f5e' : 'rgba(248, 113, 113, 0.78)');
    ctx.lineWidth = highlighted || e.isBoss ? 2.6 : 1.6;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 21 * sc, 10.5 * sc, 0, 0, Math.PI * 2); ctx.stroke();

    const by = sy - bob;
    if (st.kind === 'arachnid' || st.kind === 'crawler') {
      ctx.strokeStyle = st.secondary; ctx.lineWidth = 2.4;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx, by - 14 * sc);
        ctx.lineTo(sx + i * 12 * sc, by - 20 * sc);
        ctx.lineTo(sx + i * 15 * sc, by + 2);
        ctx.stroke();
      }
      ctx.fillStyle = st.primary;
      ctx.beginPath(); ctx.ellipse(sx, by - 16 * sc, 15 * sc, 10 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.glow;
      ctx.beginPath(); ctx.arc(sx, by - 18 * sc, 4 * sc, 0, Math.PI * 2); ctx.fill();
    } else if (st.kind === 'raptor') {
      // Prehistoric subterranean Arcanosaur!
      ctx.fillStyle = st.primary;
      ctx.beginPath();
      ctx.ellipse(sx - 4, by - 24 * sc, 18 * sc, 10 * sc, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - 18 * sc, by - 20 * sc);
      ctx.lineTo(sx - 34 * sc, by - 28 * sc);
      ctx.lineTo(sx - 14 * sc, by - 15 * sc);
      ctx.fill();
      // Head + snout
      ctx.fillStyle = st.secondary;
      ctx.beginPath(); ctx.ellipse(sx + 14 * sc, by - 38 * sc, 10 * sc, 6 * sc, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.glow;
      ctx.beginPath(); ctx.arc(sx + 15 * sc, by - 39 * sc, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (st.kind === 'boss_core') {
      // Hovering Concordium Core Guardian!
      const h2 = Math.sin(t * 2.8) * 6;
      ctx.strokeStyle = st.secondary; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(sx, by - 44 + h2, 34, 15, t * 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = st.glow;
      ctx.shadowColor = st.glow; ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.moveTo(sx, by - 80 + h2);
      ctx.lineTo(sx + 20, by - 44 + h2);
      ctx.lineTo(sx, by - 12 + h2);
      ctx.lineTo(sx - 20, by - 44 + h2);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      // Humanoid / Brute / Automaton / Boss Mage & Mech
      ctx.fillStyle = st.primary;
      ctx.strokeStyle = st.secondary; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - 12 * sc, by - 42 * sc, 24 * sc, 36 * sc, 6);
      ctx.fill(); ctx.stroke();
      // Head / Core visor
      ctx.fillStyle = st.secondary;
      ctx.beginPath(); ctx.arc(sx, by - 48 * sc, 8.5 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.glow;
      ctx.shadowColor = st.glow; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(sx, by - 48 * sc, 3.6 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Status rings
    if (e.rootTimer > 0) {
      ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(sx, sy, 22 * sc, 10 * sc, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (e.stunTimer > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ STUNNED', sx, by - 64 * sc);
    }

    this._drawHealthBar(ctx, sx, by - 58 * sc, e.hp / e.maxHp, e.isBoss ? '#f43f5e' : '#ef4444');
    if (highlighted || e.isBoss) {
      this._drawNameplate(ctx, sx, by - 70 * sc, e.name, e.isBoss ? '#fda4af' : '#fecaca');
    }
    ctx.restore();
  }

  _drawHealthBar(ctx, x, y, pct, color) {
    const w = 42, h = 5;
    ctx.fillStyle = 'rgba(12, 8, 6, 0.85)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y, Math.max(0, Math.min(1, pct)) * w, h);
  }

  _drawNameplate(ctx, x, y, text, color) {
    ctx.font = '600 12px Georgia, serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(15, 11, 8, 0.82)';
    ctx.strokeStyle = 'rgba(214, 174, 96, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 12, w, 18, 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 1);
  }

  // Hit-testing for clicking NPCs, enemies, props, and containers
  pickEntity(state, sx, sy) {
    const zone = state.zones[state.currentZoneId];
    let best = null;
    let bestDist = 42;

    const test = (kind, ref, wx, wy, yOff = -24) => {
      const p = this.worldToScreen(wx, wy);
      const d = Math.hypot(sx - p.x, sy - (p.y + yOff * this.camera.zoom));
      if (d < bestDist) { bestDist = d; best = { kind, ref }; }
    };

    for (const e of zone.enemies) {
      if (e.dead) continue;
      if (e.dormantUntilFlag && !state.flags[e.dormantUntilFlag]) continue;
      test('enemy', e, e.x, e.y, -26);
    }
    for (const npc of zone.npcs) test('npc', npc, npc.x, npc.y, -26);
    for (const cont of zone.containers) test('container', cont, cont.x, cont.y, -10);
    for (const prop of zone.props) {
      if (prop.interactive) test('prop', prop, prop.x, prop.y, -30);
    }
    return best;
  }

  renderMinimap(miniCanvas, state) {
    const ctx = miniCanvas.getContext('2d');
    const w = miniCanvas.width;
    const h = miniCanvas.height;
    const zone = state.zones[state.currentZoneId];
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0e0b09';
    ctx.fillRect(0, 0, w, h);

    const sx = w / zone.width;
    const sy = h / zone.height;
    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        const c = zone.tiles[y][x];
        if (c === 1) continue;
        ctx.fillStyle = c === 3 ? '#1a4c5c' : (c === 5 ? '#4ef2de' : (c === 4 ? '#c79748' : '#4a3f34'));
        ctx.fillRect(x * sx, y * sy, sx + 0.5, sy + 0.5);
      }
    }
    // Portals / Props
    for (const pr of zone.props) {
      if (pr.kind === 'bore_lift' || pr.kind === 'core_heart') {
        ctx.fillStyle = '#5ef2e6';
        ctx.fillRect(pr.x * sx - 2.5, pr.y * sy - 2.5, 5, 5);
      }
    }
    // NPCs
    ctx.fillStyle = '#fde047';
    for (const n of zone.npcs) {
      ctx.beginPath(); ctx.arc(n.x * sx, n.y * sy, 3, 0, Math.PI * 2); ctx.fill();
    }
    // Enemies
    ctx.fillStyle = '#ef4444';
    for (const e of zone.enemies) {
      if (e.dead || (e.dormantUntilFlag && !state.flags[e.dormantUntilFlag])) continue;
      ctx.beginPath(); ctx.arc(e.x * sx, e.y * sy, e.isBoss ? 3.8 : 2.5, 0, Math.PI * 2); ctx.fill();
    }
    // Player
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(state.player.x * sx, state.player.y * sy, 3.6, 0, Math.PI * 2); ctx.fill();
  }
}
