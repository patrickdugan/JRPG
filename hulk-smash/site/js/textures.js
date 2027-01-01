// Procedural crisp PS2-era textures for HULK: ULTIMATE SMASH (Gamma Metro City).

export const TEX = {
  WHITE: 0,
  STEEL_TOWER: 1,
  CONCRETE_TOWER: 2,
  BRICK_METRO: 3,
  HAZARD_BASE: 4,
  ROAD_ASPHALT: 5,
  ROOF_CONCRETE: 6,
  HELIPAD_PLAZA: 7,
};

function makeCanvas(w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function addNoise(ctx, w, h, alpha = 0.06, seed = 404) {
  let s = seed >>> 0;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const n = ((s >>> 24) / 255 - 0.5) * 255 * alpha;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function markLit(ctx, x, y, w, h) {
  const img = ctx.getImageData(x, y, w, h);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 108;
  ctx.putImageData(img, x, y);
}

function createSteelTower() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3f52';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    ctx.fillStyle = '#475f78';
    ctx.fillRect(0, y, 256, 6);
    for (let col = 0; col < 8; col++) {
      const x = col * 32;
      const lit = ((r * 23 + col * 13) ^ (r * col * 5)) % 5 < 2;
      ctx.fillStyle = lit ? '#84c5e8' : '#26445c';
      ctx.fillRect(x + 2, y + 8, 28, 22);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 4, y + 10, 7, 18);
      if (lit) markLit(ctx, x + 3, y + 9, 26, 20);
    }
  }
  return c;
}

function createConcreteTower() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8d8c86';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.08, 77);
  for (let r = 0; r < 6; r++) {
    const y = Math.floor(r * 42.6);
    ctx.fillStyle = '#6d6c67';
    ctx.fillRect(0, y, 256, 6);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = (r + col * 3) % 3 === 0;
      ctx.fillStyle = '#333b44';
      ctx.fillRect(x + 8, y + 10, 48, 24);
      ctx.fillStyle = lit ? '#f2d99a' : '#3d5164';
      ctx.fillRect(x + 11, y + 13, 42, 18);
      if (lit) markLit(ctx, x + 11, y + 13, 42, 18);
    }
  }
  return c;
}

function createBrickMetro() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8f4c3d';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.09, 201);
  for (let r = 0; r < 4; r++) {
    const y = r * 64;
    ctx.fillStyle = '#b79f8b';
    ctx.fillRect(0, y, 256, 7);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = (r * 5 + col * 7) % 3 !== 0;
      ctx.fillStyle = '#2d2624';
      ctx.fillRect(x + 14, y + 16, 36, 38);
      ctx.fillStyle = lit ? '#f5cf84' : '#354452';
      ctx.fillRect(x + 18, y + 20, 28, 30);
      if (lit) markLit(ctx, x + 18, y + 20, 28, 30);
    }
  }
  return c;
}

function createHazardBase() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#485046';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.09, 991);
  // Military reinforced concrete ribs + yellow-black hazard stripe band!
  ctx.fillStyle = '#2d332c';
  for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 8, 256);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 198, 256, 44);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 198); ctx.lineTo(x + 16, 198);
    ctx.lineTo(x - 4, 242); ctx.lineTo(x - 20, 242);
    ctx.closePath(); ctx.fill();
  }
  // Glowing radar/gamma vents
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(24, 52, 40, 20);
  ctx.fillRect(152, 52, 40, 20);
  markLit(ctx, 24, 52, 40, 20);
  markLit(ctx, 152, 52, 40, 20);
  return c;
}

function createRoadAsphalt() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2e36';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.07, 512);
  ctx.fillStyle = '#6c727c';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(122, 0, 4, 256);
  ctx.fillRect(130, 0, 4, 256);
  ctx.fillStyle = '#e2e8f0';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(64, y, 4, 30);
    ctx.fillRect(188, y, 4, 30);
  }
  return c;
}

function createRoofConcrete() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6b6f75';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.08, 303);
  ctx.strokeStyle = 'rgba(20,24,30,0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  return c;
}

function createHelipadPlaza() {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#404854';
  ctx.fillRect(0, 0, 256, 256);
  addNoise(ctx, 256, 256, 0.06, 808);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#84cc16';
  ctx.fillRect(86, 72, 18, 112);
  ctx.fillRect(152, 72, 18, 112);
  ctx.fillRect(86, 118, 84, 18);
  return c;
}

function uploadCanvasTexture(gl, canvas, wrapRepeat = true) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) {
    const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
    gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
  }
  const wrap = wrapRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return tex;
}

export function createTextureAtlas(gl) {
  const white = makeCanvas(4, 4);
  const wctx = white.getContext('2d');
  wctx.fillStyle = '#ffffff';
  wctx.fillRect(0, 0, 4, 4);
  return {
    [TEX.WHITE]: uploadCanvasTexture(gl, white, true),
    [TEX.STEEL_TOWER]: uploadCanvasTexture(gl, createSteelTower(), true),
    [TEX.CONCRETE_TOWER]: uploadCanvasTexture(gl, createConcreteTower(), true),
    [TEX.BRICK_METRO]: uploadCanvasTexture(gl, createBrickMetro(), true),
    [TEX.HAZARD_BASE]: uploadCanvasTexture(gl, createHazardBase(), true),
    [TEX.ROAD_ASPHALT]: uploadCanvasTexture(gl, createRoadAsphalt(), true),
    [TEX.ROOF_CONCRETE]: uploadCanvasTexture(gl, createRoofConcrete(), true),
    [TEX.HELIPAD_PLAZA]: uploadCanvasTexture(gl, createHelipadPlaza(), false),
  };
}

export function setTextureRetroFilter(gl, textures, retro, opts = {}) {
  const trilinear = opts.trilinear !== false;
  const maxAnisoWanted = opts.anisotropy ?? 4;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const maxA = aniso ? Math.min(maxAnisoWanted, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
  for (const key of Object.keys(textures)) {
    gl.bindTexture(gl.TEXTURE_2D, textures[key]);
    if (retro) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, trilinear ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, maxA));
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
}
