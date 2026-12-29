import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BOSS_FIELD_ATLAS,
  BOSS_FIELD_DIRECTIONS,
  BOSS_FIELD_IDS,
  BOSS_FIELD_PHASES,
  bossFieldAtlasImageHasExpectedSize,
  getBossFieldFrame,
  hasBossFieldSprite,
} from '../boss-field-atlas.mjs';

const GAME_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

test('boss-field-atlas-v1 covers all 10 canonical non-party bosses with exact 768x800 geometry and SHA-256 receipt', () => {
  assert.equal(BOSS_FIELD_IDS.length, 10);
  assert.deepEqual(BOSS_FIELD_DIRECTIONS, ['north', 'east', 'south', 'west']);
  assert.deepEqual(BOSS_FIELD_PHASES, ['idle', 'step-a', 'step-b']);
  assert.equal(bossFieldAtlasImageHasExpectedSize({ naturalWidth: 768, naturalHeight: 800 }), true);
  assert.equal(bossFieldAtlasImageHasExpectedSize({ naturalWidth: 64, naturalHeight: 80 }), false);

  const manifestPath = path.join(GAME_ROOT, 'assets/art/boss-field-suite-v1/manifest.json');
  const atlasPath = path.join(GAME_ROOT, 'assets/art/boss-field-suite-v1/boss-field-atlas-v1.png');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bytes = fs.readFileSync(atlasPath);

  assert.equal(manifest.schema, 'bbc-boss-field-atlas/1');
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16), BOSS_FIELD_ATLAS.width);
  assert.equal(bytes.readUInt32BE(20), BOSS_FIELD_ATLAS.height);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), manifest.sha256);

  for (const bossId of BOSS_FIELD_IDS) {
    assert.equal(hasBossFieldSprite(bossId), true);
    for (const dir of BOSS_FIELD_DIRECTIONS) {
      for (const phase of BOSS_FIELD_PHASES) {
        const frame = getBossFieldFrame(bossId, dir, phase);
        assert.ok(frame, `${bossId}/${dir}/${phase}`);
        assert.ok(frame.x >= 0 && frame.x + frame.width <= BOSS_FIELD_ATLAS.width);
        assert.ok(frame.y >= 0 && frame.y + frame.height <= BOSS_FIELD_ATLAS.height);
      }
    }
  }
  assert.equal(getBossFieldFrame('unknown-boss'), null);
});
