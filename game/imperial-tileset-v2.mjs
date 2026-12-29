/**
 * DOM-free addressing and native 48x48 composition for the Suikoden II / Chrono Trigger
 * inspired Imperial Pixel Tileset Suite v2 (3x density per axis = 9x pixel detail).
 *
 * Preserves 100% compatibility with `field-tileset-presentation.mjs` and
 * `field-prop-dressing.mjs` while keeping legacy v1 atlases untouched.
 * Art remains strictly decorative and never owns collision, hazards, or exits.
 */

import { FIELD_PROP_ATLAS, getFieldPropFrame } from './field-prop-atlas.mjs';
import { WORLD_TILESET_THEME_IDS } from './world-tileset-atlas.mjs';

export const IMPERIAL_TILE_SIZE = 48;
export const IMPERIAL_TILESET_V2_SCALE = 3;

export const IMPERIAL_WORLD_TILESET_V2 = Object.freeze({
  id: 'world-tileset-suite-v2:top-down',
  url: './assets/art/world-tileset-suite-v2/imperial-topdown-tiles-v2.png',
  tileWidth: IMPERIAL_TILE_SIZE,
  tileHeight: IMPERIAL_TILE_SIZE,
  columns: 16,
  rows: 8,
  width: 768,
  height: 384,
  scaleFromV1: IMPERIAL_TILESET_V2_SCALE,
  borderBands: Object.freeze({ north: 9, south: 3, west: 6, east: 3, innerCorner: 6 }),
});

export const IMPERIAL_FIELD_PROP_V2 = Object.freeze({
  id: 'field-prop-suite-v2',
  url: './assets/art/field-prop-suite-v2/imperial-field-props-v2.png',
  cell: IMPERIAL_TILE_SIZE,
  columns: FIELD_PROP_ATLAS.columns,
  rows: 26,
  width: 768,
  height: 1248,
  scaleFromV1: IMPERIAL_TILESET_V2_SCALE,
});

export const IMPERIAL_FIELD_TERRAIN_V2 = Object.freeze({
  id: 'field-terrain-overlay-suite-v2',
  url: './assets/art/field-terrain-suite-v2/imperial-field-terrain-v2.png',
  frameWidth: IMPERIAL_TILE_SIZE,
  frameHeight: IMPERIAL_TILE_SIZE,
  columns: 5,
  rows: 4,
  width: 240,
  height: 192,
  scaleFromV1: IMPERIAL_TILESET_V2_SCALE,
});

/** Regional warm-window glow color & ambient tint used for Suikoden/CT architectural lighting. */
export const IMPERIAL_THEME_AMBIENCE = Object.freeze({
  'takamine-rain-village': Object.freeze({
    shojiGlow: 'rgba(248, 194, 96, 0.22)',
    castShadow: 'rgba(6, 10, 20, 0.36)',
    vignette: 'rgba(8, 14, 28, 0.28)',
    waterHighlight: 'rgba(182, 224, 248, 0.34)',
  }),
  'hoshigawa-river-ward': Object.freeze({
    shojiGlow: 'rgba(252, 202, 108, 0.24)',
    castShadow: 'rgba(6, 12, 22, 0.36)',
    vignette: 'rgba(6, 16, 26, 0.26)',
    waterHighlight: 'rgba(246, 204, 118, 0.36)',
  }),
  'sodegaura-relay-road': Object.freeze({
    shojiGlow: 'rgba(255, 208, 112, 0.25)',
    castShadow: 'rgba(18, 12, 8, 0.34)',
    vignette: 'rgba(18, 12, 8, 0.22)',
    waterHighlight: 'rgba(186, 226, 242, 0.30)',
  }),
  'kagura-ash-pass': Object.freeze({
    shojiGlow: 'rgba(248, 142, 58, 0.24)',
    castShadow: 'rgba(10, 8, 14, 0.40)',
    vignette: 'rgba(16, 12, 18, 0.30)',
    waterHighlight: 'rgba(255, 138, 52, 0.42)',
  }),
  'kurohana-black-castle': Object.freeze({
    shojiGlow: 'rgba(252, 196, 98, 0.24)',
    castShadow: 'rgba(8, 5, 16, 0.44)',
    vignette: 'rgba(14, 6, 22, 0.34)',
    waterHighlight: 'rgba(196, 72, 108, 0.32)',
  }),
  'hidden-archive-chapel': Object.freeze({
    shojiGlow: 'rgba(252, 204, 114, 0.25)',
    castShadow: 'rgba(10, 12, 18, 0.36)',
    vignette: 'rgba(10, 12, 20, 0.26)',
    waterHighlight: 'rgba(176, 218, 238, 0.32)',
  }),
  'oni-forge': Object.freeze({
    shojiGlow: 'rgba(255, 132, 46, 0.28)',
    castShadow: 'rgba(14, 6, 6, 0.44)',
    vignette: 'rgba(24, 8, 6, 0.32)',
    waterHighlight: 'rgba(255, 146, 54, 0.46)',
  }),
  'black-bell-engine': Object.freeze({
    shojiGlow: 'rgba(182, 136, 252, 0.24)',
    castShadow: 'rgba(6, 8, 20, 0.44)',
    vignette: 'rgba(8, 8, 24, 0.32)',
    waterHighlight: 'rgba(194, 146, 255, 0.42)',
  }),
});

export function imperialWorldTilesV2Ready(image) {
  return Boolean(image)
    && Number(image.naturalWidth) === IMPERIAL_WORLD_TILESET_V2.width
    && Number(image.naturalHeight) === IMPERIAL_WORLD_TILESET_V2.height;
}

export function imperialFieldPropsV2Ready(image) {
  return Boolean(image)
    && Number(image.naturalWidth) === IMPERIAL_FIELD_PROP_V2.width
    && Number(image.naturalHeight) === IMPERIAL_FIELD_PROP_V2.height;
}

export function imperialFieldTerrainV2Ready(image) {
  return Boolean(image)
    && Number(image.naturalWidth) === IMPERIAL_FIELD_TERRAIN_V2.width
    && Number(image.naturalHeight) === IMPERIAL_FIELD_TERRAIN_V2.height;
}

export function imperialLayoutPixelSizeV2(layout) {
  return {
    width: layout.width * IMPERIAL_TILE_SIZE,
    height: layout.height * IMPERIAL_TILE_SIZE,
  };
}

export function canDrawImperialTileLayoutV2(layout, worldTilesV2Image) {
  return Boolean(
    layout
    && WORLD_TILESET_THEME_IDS.includes(layout.themeId)
    && layout.cells?.length === layout.width * layout.height
    && imperialWorldTilesV2Ready(worldTilesV2Image),
  );
}

/**
 * Paint a resolved `field-tileset-presentation.mjs` layout at true 48x48 native
 * pixel density (3x v1 coordinates) with soft RGBA directional wall shadows,
 * 48x48 terrain overlays, and optional architectural cast shadows beneath props.
 */
export function drawImperialTileLayoutV2(
  context,
  layout,
  images = {},
  { originX = 0, originY = 0, propDressing = null } = {},
) {
  const world = images.worldTopDownV2;
  if (!context || !canDrawImperialTileLayoutV2(layout, world)) return 0;
  const terrainV2 = imperialFieldTerrainV2Ready(images.fieldTerrainV2) ? images.fieldTerrainV2 : null;
  const scale = IMPERIAL_TILESET_V2_SCALE;
  const tilePx = IMPERIAL_TILE_SIZE;
  const prevSmooth = context.imageSmoothingEnabled;
  context.imageSmoothingEnabled = false;
  let draws = 0;

  for (const cell of layout.cells) {
    const cellX = originX + cell.x * tilePx;
    const cellY = originY + cell.y * tilePx;
    for (const layer of cell.layers) {
      const image = layer.atlas === 'world-top-down' ? world : terrainV2;
      if (!image) continue;
      context.drawImage(
        image,
        layer.sx * scale,
        layer.sy * scale,
        layer.sw * scale,
        layer.sh * scale,
        cellX + layer.dx * scale,
        cellY + layer.dy * scale,
        layer.sw * scale,
        layer.sh * scale,
      );
      draws += 1;
    }
  }

  // Suikoden II / Chrono Trigger architectural depth pass: cast soft directional
  // ground shadows + subtle warm shoji lantern spill onto walkable cells directly
  // south/east of dressed structures.
  if (propDressing?.placements?.length) {
    const ambience = IMPERIAL_THEME_AMBIENCE[layout.themeId] ?? IMPERIAL_THEME_AMBIENCE['takamine-rain-village'];
    const walkableSet = new Set(layout.cells.filter((c) => !c.impassable).map((c) => c.key));

    for (const p of propDressing.placements) {
      const frame = getFieldPropFrame(p.frameId);
      if (!frame || frame.kind !== 'structure') continue;
      const bottomY = p.y + p.heightCells;
      const rightX = p.x + p.widthCells;

      // South-facing cast shadow + warm shoji light spill onto wet flagstones
      for (let dx = 0; dx < p.widthCells; dx += 1) {
        const sx = p.x + dx;
        if (!walkableSet.has(`${sx},${bottomY}`)) continue;
        const px = originX + sx * tilePx;
        const py = originY + bottomY * tilePx;
        const grad = context.createLinearGradient(px, py, px, py + 16);
        grad.addColorStop(0, ambience.castShadow);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        context.fillStyle = grad;
        context.fillRect(px, py, tilePx, 16);

        // Warm shoji glow pool below building doorways / windows (skip narrow walls)
        if (!frame.name.startsWith('wall-')) {
          const cx = px + tilePx / 2;
          const g = context.createRadialGradient(cx, py + 4, 2, cx, py + 8, tilePx * 0.62);
          g.addColorStop(0, ambience.shojiGlow);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          context.fillStyle = g;
          context.fillRect(px - 6, py, tilePx + 12, 28);
        }
      }

      // Soft eastern flank shadow
      for (let dy = 0; dy < p.heightCells; dy += 1) {
        const sy = p.y + dy;
        if (!walkableSet.has(`${rightX},${sy}`)) continue;
        const px = originX + rightX * tilePx;
        const py = originY + sy * tilePx;
        const grad = context.createLinearGradient(px, py, px + 10, py);
        grad.addColorStop(0, ambience.castShadow);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        context.fillStyle = grad;
        context.fillRect(px, py, 10, tilePx);
      }
    }
  }

  context.imageSmoothingEnabled = prevSmooth;
  return draws;
}

/**
 * Draw resolved `field-prop-dressing.mjs` placements from the 48x48 v2 imperial
 * architectural & prop atlas (exact 3x scale of every v1 frame rectangle).
 */
export function drawImperialPropDressingV2(ctx, image, dressing, originX, originY, cell) {
  if (!ctx || !imperialFieldPropsV2Ready(image) || !dressing?.placements?.length || !(cell > 0)) return 0;
  const scale = IMPERIAL_TILESET_V2_SCALE;
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  let drawn = 0;
  for (const placement of dressing.placements) {
    const frame = getFieldPropFrame(placement.frameId);
    if (!frame) continue;
    ctx.drawImage(
      image,
      frame.x * scale,
      frame.y * scale,
      frame.width * scale,
      frame.height * scale,
      originX + placement.x * cell,
      originY + placement.y * cell,
      placement.widthCells * cell,
      placement.heightCells * cell,
    );
    drawn += 1;
  }
  ctx.imageSmoothingEnabled = prevSmooth;
  return drawn;
}
