import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  NPC_FIELD_V2_ATLAS,
  NPC_FIELD_V2_DIRECTIONS,
  NPC_FIELD_V2_PHASES,
  NPC_FIELD_V2_ROLES,
  getNpcFieldV2Frame,
  hasNpcFieldV2Role,
  npcFieldV2AtlasImageHasExpectedSize,
} from '../npc-field-atlas-v2.mjs';
import { NPC_FIELD_ROLES } from '../npc-field-atlas.mjs';
import {
  BOSS_NPC_PORTRAIT_ATLAS,
  BOSS_NPC_PORTRAIT_IDS,
  bossNpcPortraitAtlasHasExpectedSize,
  getBossNpcPortraitFrame,
} from '../boss-npc-portraits.mjs';

const GAME_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

test('npc-field-atlas-v2 upgrades all 16 canonical NPC roles plus 4 named story speakers at 64x80 4-direction density', () => {
  assert.equal(NPC_FIELD_V2_ROLES.length, 20);
  for (const legacyRole of NPC_FIELD_ROLES) {
    assert.equal(hasNpcFieldV2Role(legacyRole), true, `missing legacy role ${legacyRole}`);
  }
  for (const namedRole of ['headman', 'collector', 'clerk', 'network-elder']) {
    assert.equal(hasNpcFieldV2Role(namedRole), true, `missing named role ${namedRole}`);
  }
  assert.equal(npcFieldV2AtlasImageHasExpectedSize({ naturalWidth: 768, naturalHeight: 1600 }), true);

  const manifestPath = path.join(GAME_ROOT, 'assets/art/npc-field-suite-v2/manifest.json');
  const atlasPath = path.join(GAME_ROOT, 'assets/art/npc-field-suite-v2/npc-field-atlas-v2.png');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bytes = fs.readFileSync(atlasPath);

  assert.equal(manifest.schema, 'bbc-npc-field-atlas/2');
  assert.equal(bytes.readUInt32BE(16), NPC_FIELD_V2_ATLAS.width);
  assert.equal(bytes.readUInt32BE(20), NPC_FIELD_V2_ATLAS.height);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), manifest.sha256);

  for (const role of NPC_FIELD_V2_ROLES) {
    for (const dir of NPC_FIELD_V2_DIRECTIONS) {
      for (const phase of NPC_FIELD_V2_PHASES) {
        const frame = getNpcFieldV2Frame(role, dir, phase);
        assert.ok(frame);
        assert.ok(frame.x >= 0 && frame.x + frame.width <= NPC_FIELD_V2_ATLAS.width);
        assert.ok(frame.y >= 0 && frame.y + frame.height <= NPC_FIELD_V2_ATLAS.height);
      }
    }
  }
});

test('boss-npc-portraits-v1 provides 16 verified 64x64 pixel-art portraits for bosses and named story speakers', () => {
  assert.equal(BOSS_NPC_PORTRAIT_IDS.length, 16);
  assert.equal(bossNpcPortraitAtlasHasExpectedSize({ naturalWidth: 512, naturalHeight: 128 }), true);
  const manifest = JSON.parse(fs.readFileSync(path.join(GAME_ROOT, 'assets/art/boss-npc-portraits-v1/manifest.json'), 'utf8'));
  const bytes = fs.readFileSync(path.join(GAME_ROOT, 'assets/art/boss-npc-portraits-v1/boss-npc-portraits-v1.png'));
  assert.equal(bytes.readUInt32BE(16), BOSS_NPC_PORTRAIT_ATLAS.width);
  assert.equal(bytes.readUInt32BE(20), BOSS_NPC_PORTRAIT_ATLAS.height);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), manifest.sha256);

  for (const speaker of ['LADY ENMA', 'KUROZANE', 'SAYO', 'HEADMAN', 'COLLECTOR', 'CLERK', 'UJIRO', 'BELL WARDEN CHIYO']) {
    const f = getBossNpcPortraitFrame(speaker);
    assert.ok(f, `portrait missing for ${speaker}`);
  }
});
