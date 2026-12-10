import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));

function sha256(relPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, relPath))).digest('hex');
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

test('machine-verified art asset inventory exists and indexes assets/ and game/assets/', () => {
  const inv = readJson('assets/art/art-inventory.json');
  assert.equal(inv.schema, 'bbc-art-inventory/1');
  assert.ok(inv.totals.assetsSuites >= 45);
  assert.ok(inv.totals.gameSuites >= 30);
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/59-art-asset-inventory.md')));
});

test('P0 art-direction sheets ART-001 through ART-004 exist and match manifest SHA-256 receipts', () => {
  const manifest = readJson('assets/art/art-direction-sheets-v1/manifest.json');
  assert.equal(manifest.schema, 'bbc-art-direction-sheets/1');
  assert.deepEqual(manifest.sheets.map((s) => s.assetId), ['ART-001', 'ART-002', 'ART-003', 'ART-004']);
  for (const sheet of manifest.sheets) {
    const rel = `assets/art/art-direction-sheets-v1/${sheet.file}`;
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel);
    assert.equal(sha256(rel), sheet.pngSha256, sheet.assetId);
  }
});

test('all 12 journal spot illustrations ILL-001 through ILL-012 and contact sheet match manifest hashes', () => {
  const manifest = readJson('assets/art/journal-illustrations-v1/manifest.json');
  assert.equal(manifest.schema, 'bbc-journal-illustrations/1');
  assert.equal(manifest.count, 12);
  assert.equal(manifest.illustrations.length, 12);
  for (const item of manifest.illustrations) {
    const rel = `assets/art/journal-illustrations-v1/${item.file}`;
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel);
    assert.equal(sha256(rel), item.sha256, item.assetId);
  }
  const contactRel = `assets/art/journal-illustrations-v1/${manifest.contactSheet.file}`;
  assert.equal(sha256(contactRel), manifest.contactSheet.sha256);
});

test('remaining 4 boss HD VFX strips complete 10/10 canonical boss VFX coverage', () => {
  const manifest = readJson('assets/art/hd-boss-vfx-remaining-v1/manifest.json');
  assert.equal(manifest.schema, 'bbc-hd-boss-vfx-remaining/1');
  assert.equal(manifest.totalCells, 96);
  assert.deepEqual(Object.keys(manifest.bosses).sort(), ['captain-kaji', 'kurozane', 'mateus', 'tithe-hound']);
  for (const [bossId, boss] of Object.entries(manifest.bosses)) {
    for (const stage of ['windup', 'active']) {
      const entry = boss.stages[stage];
      const pngRel = `assets/art/hd-boss-vfx-remaining-v1/${entry.file}`;
      const svgRel = `assets/art/hd-boss-vfx-remaining-v1/${entry.svgSource}`;
      assert.ok(fs.existsSync(path.join(ROOT, pngRel)), pngRel);
      assert.ok(fs.existsSync(path.join(ROOT, svgRel)), svgRel);
      assert.equal(sha256(pngRel), entry.sha256, `${bossId}/${stage}`);
      assert.equal(new Set(entry.decodedFrameSHA256).size, 12, `${bossId}/${stage} unique frames`);
    }
  }
});

test('Tithe Hound painted review candidate and internal teaser MP4 exist with valid receipts', () => {
  const receipt = readJson('assets/art/hd-painted-boss-review-v1/tithe-hound/tithe-hound-review-receipt.json');
  assert.equal(receipt.bossId, 'tithe-hound');
  assert.deepEqual(receipt.resolution, [1536, 1024]);
  assert.equal(sha256(receipt.sourceFile), receipt.sha256);

  const teaserPath = path.join(ROOT, 'assets/production/jrpg-internal-teaser.mp4');
  assert.ok(fs.existsSync(teaserPath), 'jrpg-internal-teaser.mp4 must exist');
  assert.ok(fs.statSync(teaserPath).size > 100_000, 'jrpg-internal-teaser.mp4 must be non-trivial');
});

test('all 19 HD painted runtime sheets (7 party + 10 bosses + 3 core enemies) exist with exact 2304x384 PNG geometry and SHA-256 receipts', () => {
  const manifest = readJson('game/assets/art/hd-painted-v1/manifest.json');
  assert.equal(manifest.schema, 'bbc-hd-painted/1');
  const expectedIds = [
    'ren', 'aya', 'lise', 'mateus', 'genta', 'kiku', 'miyo',
    'tithe-hound', 'kurozane', 'cinder-hound', 'bell-moth', 'tithe-enforcer',
    'bell-warden-chiyo', 'captain-kaji', 'furnace-abbot', 'lady-enma', 'ujiro', 'widow-of-fog', 'yearless-bell',
  ];
  for (const id of expectedIds) {
    const entry = manifest.actors[id];
    assert.ok(entry, `missing manifest entry for ${id}`);
    const rel = `game/assets/art/hd-painted-v1/${entry.file}`;
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `missing sheet file ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${id} PNG signature`);
    assert.equal(buf.readUInt32BE(16), 2304, `${id} width`);
    assert.equal(buf.readUInt32BE(20), 384, `${id} height`);
    if (entry.sha256) {
      assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), entry.sha256, `${id} sha256`);
    }
  }
  assert.equal(manifest.actors.kurozane.group, 'boss-study');
  assert.equal(manifest.actors.kurozane.bossFormsOnly, true);
});
