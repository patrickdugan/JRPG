import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { LEVELS } from '../content/levels.mjs';
import { resolveFieldTileLayout } from '../field-tileset-presentation.mjs';
import { resolveFieldPropDressing } from '../field-prop-dressing.mjs';
import { WORLD_TILESET_THEME_IDS } from '../world-tileset-atlas.mjs';
import {
  IMPERIAL_FIELD_PROP_V2,
  IMPERIAL_FIELD_TERRAIN_V2,
  IMPERIAL_THEME_AMBIENCE,
  IMPERIAL_TILE_SIZE,
  IMPERIAL_TILESET_V2_SCALE,
  IMPERIAL_WORLD_TILESET_V2,
  canDrawImperialTileLayoutV2,
  drawImperialPropDressingV2,
  drawImperialTileLayoutV2,
  imperialFieldPropsV2Ready,
  imperialFieldTerrainV2Ready,
  imperialLayoutPixelSizeV2,
  imperialWorldTilesV2Ready,
} from '../imperial-tileset-v2.mjs';

const GAME_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function readPngGeometry(absPath) {
  const buf = fs.readFileSync(absPath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${path.basename(absPath)} PNG magic`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
}

function fakeContext() {
  const calls = [];
  const fills = [];
  const grad = () => ({ addColorStop() {} });
  return {
    imageSmoothingEnabled: true,
    fillStyle: '',
    calls,
    fills,
    drawImage: (...args) => calls.push(args),
    createLinearGradient: grad,
    createRadialGradient: grad,
    fillRect: (...args) => fills.push(args),
  };
}

test('all three 48x48 Imperial Pixel Tileset v2 atlases exist with exact geometry and SHA-256 manifest receipts', () => {
  assert.equal(IMPERIAL_TILE_SIZE, 48);
  assert.equal(IMPERIAL_TILESET_V2_SCALE, 3);

  const suites = [
    {
      dir: 'assets/art/world-tileset-suite-v2',
      schema: 'bbc-imperial-tileset/2',
      contract: IMPERIAL_WORLD_TILESET_V2,
      readyFn: imperialWorldTilesV2Ready,
    },
    {
      dir: 'assets/art/field-prop-suite-v2',
      schema: 'bbc-imperial-field-props/2',
      contract: IMPERIAL_FIELD_PROP_V2,
      readyFn: imperialFieldPropsV2Ready,
    },
    {
      dir: 'assets/art/field-terrain-suite-v2',
      schema: 'bbc-imperial-field-terrain/2',
      contract: IMPERIAL_FIELD_TERRAIN_V2,
      readyFn: imperialFieldTerrainV2Ready,
    },
  ];

  for (const s of suites) {
    const manifestPath = path.join(GAME_DIR, s.dir, 'manifest.json');
    assert.ok(fs.existsSync(manifestPath), `missing ${manifestPath}`);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.schema, s.schema);
    assert.equal(manifest.width, s.contract.width);
    assert.equal(manifest.height, s.contract.height);

    const pngPath = path.join(GAME_DIR, s.dir, manifest.file);
    assert.ok(fs.existsSync(pngPath), `missing ${pngPath}`);
    const geom = readPngGeometry(pngPath);
    assert.equal(geom.width, s.contract.width, manifest.file);
    assert.equal(geom.height, s.contract.height, manifest.file);
    assert.equal(geom.sha256, manifest.sha256, `${manifest.file} SHA-256`);

    assert.equal(s.readyFn({ naturalWidth: s.contract.width, naturalHeight: s.contract.height }), true);
    assert.equal(s.readyFn({ naturalWidth: s.contract.width - 1, naturalHeight: s.contract.height }), false);
    assert.equal(s.readyFn(null), false);
  }

  for (const themeId of WORLD_TILESET_THEME_IDS) {
    assert.ok(IMPERIAL_THEME_AMBIENCE[themeId], `missing ambience for ${themeId}`);
  }
});

test('drawImperialTileLayoutV2 and drawImperialPropDressingV2 compose all 48 levels at exact 48x48 pixel bounds', () => {
  const worldImg = { naturalWidth: IMPERIAL_WORLD_TILESET_V2.width, naturalHeight: IMPERIAL_WORLD_TILESET_V2.height };
  const terrainImg = { naturalWidth: IMPERIAL_FIELD_TERRAIN_V2.width, naturalHeight: IMPERIAL_FIELD_TERRAIN_V2.height };
  const propImg = { naturalWidth: IMPERIAL_FIELD_PROP_V2.width, naturalHeight: IMPERIAL_FIELD_PROP_V2.height };

  assert.equal(LEVELS.length, 48);
  for (const level of LEVELS) {
    const dressing = resolveFieldPropDressing(level);
    const layout = resolveFieldTileLayout(level, { dressedCells: dressing.dressedCells });
    assert.equal(canDrawImperialTileLayoutV2(layout, worldImg), true, level.id);
    assert.deepEqual(imperialLayoutPixelSizeV2(layout), { width: level.width * 48, height: level.height * 48 });

    const tileCtx = fakeContext();
    const draws = drawImperialTileLayoutV2(
      tileCtx,
      layout,
      { worldTopDownV2: worldImg, fieldTerrainV2: terrainImg },
      { propDressing: dressing },
    );
    assert.ok(draws >= level.width * level.height, `${level.id} draws`);
    assert.equal(tileCtx.imageSmoothingEnabled, true, 'restores smoothing');
    for (const [img, sx, sy, sw, sh, dx, dy, dw, dh] of tileCtx.calls) {
      const maxW = img === worldImg ? worldImg.naturalWidth : terrainImg.naturalWidth;
      const maxH = img === worldImg ? worldImg.naturalHeight : terrainImg.naturalHeight;
      assert.ok(sx >= 0 && sy >= 0 && sx + sw <= maxW && sy + sh <= maxH, `${level.id} tile src bounds`);
      assert.ok(dx >= 0 && dy >= 0 && dx + dw <= level.width * 48 && dy + dh <= level.height * 48, `${level.id} tile dst bounds`);
    }

    const propCtx = fakeContext();
    const propDraws = drawImperialPropDressingV2(propCtx, propImg, dressing, 0, 0, 48);
    assert.equal(propDraws, dressing.placements.length, `${level.id} prop draws`);
    for (const [, sx, sy, sw, sh] of propCtx.calls) {
      assert.ok(sx >= 0 && sy >= 0 && sx + sw <= propImg.naturalWidth && sy + sh <= propImg.naturalHeight, `${level.id} prop bounds`);
    }
  }

  // Fail closed checks
  const sample = resolveFieldTileLayout(LEVELS[0]);
  const badCtx = fakeContext();
  assert.equal(drawImperialTileLayoutV2(badCtx, sample, { worldTopDownV2: { naturalWidth: 256, naturalHeight: 128 } }), 0);
  assert.equal(drawImperialPropDressingV2(badCtx, { naturalWidth: 256, naturalHeight: 416 }, resolveFieldPropDressing(LEVELS[0]), 0, 0, 48), 0);
});

test('overworld.js and campaign.js both integrate imperial-tileset-v2 with v1 fallback intact', () => {
  const overworldSrc = fs.readFileSync(path.join(GAME_DIR, 'overworld.js'), 'utf8');
  const campaignSrc = fs.readFileSync(path.join(GAME_DIR, 'campaign.js'), 'utf8');
  assert.match(overworldSrc, /imperial-tileset-v2\.mjs/u);
  assert.match(overworldSrc, /drawImperialTileLayoutV2/u);
  assert.match(overworldSrc, /drawImperialPropDressingV2/u);
  assert.match(campaignSrc, /imperial-tileset-v2\.mjs/u);
  assert.match(campaignSrc, /drawImperialTileLayoutV2/u);
  assert.match(campaignSrc, /drawImperialPropDressingV2/u);
});
