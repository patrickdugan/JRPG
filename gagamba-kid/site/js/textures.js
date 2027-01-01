// Procedural PS2-era crisp canvas texture pack for Gagamba Kid: Kalye Skyline.
// Convention for building facade textures: alpha < 0.9 marks lit interior window panes
// so shaders can illuminate skyscraper windows automatically at dusk/midnight.

export const TEX = {
  WHITE: 0,
  GLASS_TOWER: 1,
  BARANGAY_OCHRE: 2,
  SARI_SHOPHOUSE: 3,
  CONCRETE_TOWER: 4,
  BRICK_CORNER: 5,
  ROAD_ASPHALT: 6,
  ROOF_CONCRETE: 7,
  JEEPNEY_LIVERY: 8,
  BILLBOARD_HALOHALO: 9,
  BILLBOARD_PANDESAL: 10,
  PLAZA_COURT: 11,
};

function makeCanvas(w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawNoise(ctx, w, h, alpha = 0.06, seed = 1337) {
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

// Mark lit windows with lower alpha (0.35..0.55) so shader knows they glow at night
function fillLitWindow(ctx, x, y, w, h, dayColor, isLit) {
  ctx.fillStyle = dayColor;
  ctx.fillRect(x, y, w, h);
  if (isLit) {
    const img = ctx.getImageData(x, y, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = 115; // Emissive marker for dusk/night shader
    }
    ctx.putImageData(img, x, y);
  }
}

function createGlassTowerCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  // Steel frame base
  ctx.fillStyle = '#334d63';
  ctx.fillRect(0, 0, 256, 256);
  // Horizontal floor slabs
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    ctx.fillStyle = '#4e6c84';
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = '#223548';
    ctx.fillRect(0, y + 6, 256, 2);
    for (let col = 0; col < 8; col++) {
      const x = col * 32;
      const hash = ((row * 31 + col * 17) ^ (row * col * 7)) & 15;
      const lit = hash < 7;
      const grad = ctx.createLinearGradient(x, y + 8, x + 28, y + 30);
      if (lit) {
        grad.addColorStop(0, '#8cc8e8');
        grad.addColorStop(1, '#5894b8');
      } else {
        grad.addColorStop(0, '#3a6684');
        grad.addColorStop(1, '#25435a');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 8, 28, 22);
      // Subtle specular diagonal highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 4, y + 10, 8, 18);
      if (lit) {
        const img = ctx.getImageData(x + 3, y + 9, 26, 20);
        for (let i = 3; i < img.data.length; i += 4) img.data[i] = 105;
        ctx.putImageData(img, x + 3, y + 9);
      }
    }
  }
  return c;
}

function createBarangayOchreCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9a466';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.08, 42);

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    // Floor concrete ledge
    ctx.fillStyle = '#b98249';
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = '#edd1a8';
    ctx.fillRect(0, y + 6, 256, 3);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = ((row * 7 + col * 11) % 3) !== 0;
      // Window frame
      ctx.fillStyle = '#6f4628';
      ctx.fillRect(x + 12, y + 16, 40, 38);
      fillLitWindow(ctx, x + 16, y + 20, 32, 30, lit ? '#f6d89c' : '#3a4a56', lit);
      // Jalousie slats
      ctx.fillStyle = 'rgba(72,42,20,0.45)';
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(x + 16, y + 22 + s * 6, 32, 2);
      }
      // Small AC box under alternating windows
      if ((row + col) % 2 === 0) {
        ctx.fillStyle = '#c8c4b8';
        ctx.fillRect(x + 42, y + 44, 14, 10);
        ctx.fillStyle = '#4e545c';
        ctx.fillRect(x + 44, y + 46, 10, 6);
      }
    }
  }
  return c;
}

function createSariShophouseCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#73b8a6';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.06, 99);

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    // Festive painted accent stripe
    ctx.fillStyle = row % 2 === 0 ? '#e35f4f' : '#f2c14e';
    ctx.fillRect(0, y, 256, 8);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = ((row * 5 + col * 3) % 2) === 0;
      ctx.fillStyle = '#f6efe0';
      ctx.fillRect(x + 10, y + 16, 44, 38);
      fillLitWindow(ctx, x + 14, y + 20, 36, 30, lit ? '#ffefb3' : '#2f4b52', lit);
      // Striped shop awning
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = k % 2 === 0 ? '#d83a34' : '#fff8e8';
        ctx.fillRect(x + 8 + k * 8, y + 12, 8, 8);
      }
    }
  }
  return c;
}

function createConcreteTowerCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.07, 512);

  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    ctx.fillStyle = '#928d82';
    ctx.fillRect(0, y, 256, 4);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = ((row * 13 + col * 5) % 5) < 2;
      ctx.fillStyle = '#6d6960';
      ctx.fillRect(x + 6, y + 7, 52, 20);
      fillLitWindow(ctx, x + 9, y + 9, 46, 16, lit ? '#cde2ef' : '#3a4650', lit);
      // Vertical mullion
      ctx.fillStyle = '#6d6960';
      ctx.fillRect(x + 31, y + 7, 2, 20);
    }
  }
  return c;
}

function createBrickCornerCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9e4d3a';
  ctx.fillRect(0, 0, 256, 256);
  // Brick courses
  ctx.fillStyle = '#873d2c';
  for (let r = 0; r < 32; r++) {
    const y = r * 8;
    ctx.fillRect(0, y, 256, 1);
    const off = (r % 2) * 12;
    for (let c0 = 0; c0 < 11; c0++) {
      ctx.fillRect((c0 * 24 + off) % 256, y, 1, 8);
    }
  }
  drawNoise(ctx, 256, 256, 0.06, 777);

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.fillStyle = '#c8b89f';
    ctx.fillRect(0, y, 256, 5);
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const lit = ((row * 3 + col * 7) % 3) !== 1;
      ctx.fillStyle = '#d4c6af';
      ctx.fillRect(x + 12, y + 12, 40, 44);
      fillLitWindow(ctx, x + 16, y + 16, 32, 34, lit ? '#ffe2a6' : '#2c323b', lit);
      ctx.fillStyle = '#47362b';
      ctx.fillRect(x + 16, y + 32, 32, 3);
      ctx.fillRect(x + 31, y + 16, 2, 34);
    }
  }
  return c;
}

function createRoadAsphaltCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#363a42';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.09, 202);
  // Subtle sidewalk curbs on edges
  ctx.fillStyle = '#525761';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  // Double yellow center line
  ctx.fillStyle = '#f2be35';
  ctx.fillRect(122, 0, 4, 256);
  ctx.fillRect(130, 0, 4, 256);
  // White lane dashes
  ctx.fillStyle = '#e6e8ec';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(62, y, 4, 30);
    ctx.fillRect(190, y, 4, 30);
  }
  return c;
}

function createRoofConcreteCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7e7d78';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.1, 303);
  ctx.strokeStyle = 'rgba(45,45,45,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  // Subtle parapet rim
  ctx.strokeStyle = '#9d9a91';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  return c;
}

function createJeepneyLiveryCanvas() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  // Festive Manila Jeepney stripes
  ctx.fillStyle = '#e2352d';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffd13b';
  ctx.fillRect(0, 56, 256, 24);
  ctx.fillStyle = '#1b78d6';
  ctx.fillRect(0, 80, 256, 20);
  ctx.fillStyle = '#f8f9fc';
  ctx.fillRect(0, 100, 256, 28);
  // Open passenger windows
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#1b2838';
    ctx.fillRect(16 + i * 58, 12, 46, 36);
    ctx.strokeStyle = '#e4ebf2';
    ctx.lineWidth = 3;
    ctx.strokeRect(16 + i * 58, 12, 46, 36);
  }
  // Bold decorative lightning stripe
  ctx.fillStyle = '#ff6b1a';
  ctx.beginPath();
  ctx.moveTo(0, 72); ctx.lineTo(140, 62); ctx.lineTo(256, 76); ctx.lineTo(256, 84); ctx.lineTo(0, 80);
  ctx.closePath();
  ctx.fill();
  return c;
}

function createBillboardCanvas(title, subtitle, bg1, bg2, accent) {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 128);
  g.addColorStop(0, bg1);
  g.addColorStop(1, bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  // Comic sunburst rays
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(128, 64);
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = a0 + 0.22;
    ctx.lineTo(128 + Math.cos(a0) * 200, 64 + Math.sin(a0) * 200);
    ctx.lineTo(128 + Math.cos(a1) * 200, 64 + Math.sin(a1) * 200);
    ctx.closePath();
    ctx.fill();
  }
  // Border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  // Title (padded safely within 256px comic border)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#18121f';
  ctx.font = '900 26px Impact, Arial Black, sans-serif';
  ctx.fillText(title, 130, 61, 224);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, 128, 59, 224);
  // Subtitle
  ctx.fillStyle = accent;
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(subtitle, 128, 94, 224);
  // Slight glow at night
  const img = ctx.getImageData(0, 0, 256, 128);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 175;
  ctx.putImageData(img, 0, 0);
  return c;
}

function createPlazaCourtCanvas() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  // Classic painted Barangay concrete basketball court
  ctx.fillStyle = '#3b73a8';
  ctx.fillRect(0, 0, 256, 256);
  drawNoise(ctx, 256, 256, 0.06, 615);
  // Terracotta border & key
  ctx.fillStyle = '#c45b3e';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 238, 256, 18);
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);
  ctx.fillRect(88, 18, 80, 56);
  ctx.fillRect(88, 182, 80, 56);
  // White court markings
  ctx.strokeStyle = '#f5f2e8';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.beginPath(); ctx.moveTo(18, 128); ctx.lineTo(238, 128); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 128, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(88, 18, 80, 56);
  ctx.strokeRect(88, 182, 80, 56);
  ctx.beginPath(); ctx.arc(128, 18, 82, 0.15, Math.PI - 0.15); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 238, 82, Math.PI + 0.15, Math.PI * 2 - 0.15); ctx.stroke();
  return c;
}

function createWhiteCanvas() {
  const c = makeCanvas(4, 4);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4, 4);
  return c;
}

export function createTextureAtlas(gl) {
  const canvases = {
    [TEX.WHITE]: createWhiteCanvas(),
    [TEX.GLASS_TOWER]: createGlassTowerCanvas(),
    [TEX.BARANGAY_OCHRE]: createBarangayOchreCanvas(),
    [TEX.SARI_SHOPHOUSE]: createSariShophouseCanvas(),
    [TEX.CONCRETE_TOWER]: createConcreteTowerCanvas(),
    [TEX.BRICK_CORNER]: createBrickCornerCanvas(),
    [TEX.ROAD_ASPHALT]: createRoadAsphaltCanvas(),
    [TEX.ROOF_CONCRETE]: createRoofConcreteCanvas(),
    [TEX.JEEPNEY_LIVERY]: createJeepneyLiveryCanvas(),
    [TEX.BILLBOARD_HALOHALO]: createBillboardCanvas("LOLA'S HALO-HALO", 'SUPER COOL • BARANGAY PLAZA', '#7e22ce', '#ec4899', '#fde047'),
    [TEX.BILLBOARD_PANDESAL]: createBillboardCanvas("TITA'S PANDESAL", 'HOT & FRESH • 30 SEC EXPRESS!', '#dc2626', '#f97316', '#fef08a'),
    [TEX.PLAZA_COURT]: createPlazaCourtCanvas(),
  };

  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic')
    || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
    || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4) : 1;

  const textures = {};
  for (const [id, canvas] of Object.entries(canvases)) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (anisoExt && maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
    textures[Number(id)] = tex;
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return textures;
}

export function setTextureRetroFilter(gl, textures, retro, opts = {}) {
  const trilinear = opts.trilinear !== false;
  const maxAnisoWanted = opts.anisotropy ?? 4;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
    || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxA = aniso ? Math.min(maxAnisoWanted, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
  for (const tex of Object.values(textures)) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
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
