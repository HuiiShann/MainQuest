/**
 * ScrollableWorldMap — shared tall vertical pixel-art world background and
 * zig-zag turning-point checkpoint layout helpers for SubjectRoadmapScreen and
 * ChapterBuildingScreen.
 *
 * Uses assets/RaodMapBackground_autumn.png (844 x 1864) rendered at full
 * device width without stretching/distorting the pixel art:
 * - Tile 0 shows the full autumn forest entry with starter cottage and landmarks.
 * - Tiles 1..N crop out the top 12.5% of the image (where baked-in header signs
 *   sit) so continuation zones flow cleanly down the world as chapter count grows.
 * - Checkpoints sit close together in an alternating Left ↔ Right zig-zag right
 *   at each turning point of the background dirt trail (no extra overlay lines).
 */

import React from 'react';
import { Image, View } from 'react-native';

export const ROADMAP_BG_IMAGE = require('../../../assets/RaodMapBackground_autumn.png');

/** Intrinsic dimensions of RaodMapBackground_autumn.png (844 x 1864). */
export const MAP_IMAGE_WIDTH = 844;
export const MAP_IMAGE_HEIGHT = 1864;
export const MAP_IMAGE_ASPECT = MAP_IMAGE_HEIGHT / MAP_IMAGE_WIDTH;

/** Fraction of top height cropped on continuation tiles (removes baked-in signs). */
const CONTINUATION_TOP_CROP_RATIO = 0.125;

/** Bottom breathing room below the final checkpoint. */
export const WORLD_BOTTOM_PADDING = 240;

/** Horizontal margin from left/right screen edges so wooden signs never clip. */
export const CHECKPOINT_EDGE_MARGIN = 72;

/**
 * Zig-zag turning points placed directly at each Left ↔ Right bend of the
 * pixel-art dirt trail on RaodMapBackground_autumn.png (normalized 0..1 coords).
 *
 * Alternating left/right keeps checkpoints closer together along every curve
 * while guaranteeing plenty of diagonal & same-side clearance (zero overlap).
 */
const ZIGZAG_TURNING_POINTS: readonly { x: number; y: number }[] = [
  { x: 0.24, y: 0.275 }, // Turn 1 (Left): mine clearing bend
  { x: 0.75, y: 0.365 }, // Turn 2 (Right): market stall bend
  { x: 0.26, y: 0.495 }, // Turn 3 (Left): potion shop / forest bend
  { x: 0.76, y: 0.605 }, // Turn 4 (Right): eastern pond bend
  { x: 0.28, y: 0.735 }, // Turn 5 (Left): western castle-road bend
  { x: 0.72, y: 0.885 }, // Turn 6 (Right): castle courtyard
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface WorldMetrics {
  worldWidth: number;
  worldHeight: number;
  tileHeight: number;
  continuationCrop: number;
  continuationHeight: number;
  tileCount: number;
  avatarSpawn: WorldPoint;
  points: WorldPoint[];
}

/**
 * Compute full world dimensions, tile counts, avatar starting point, and
 * zig-zag turning-point checkpoint coordinates down the vertical trail.
 */
export function computeWorldMetrics(worldWidth: number, nodeCount: number): WorldMetrics {
  const safeWidth = Math.max(320, Math.round(worldWidth));
  const tileHeight = Math.round(safeWidth * MAP_IMAGE_ASPECT);
  const continuationCrop = Math.round(tileHeight * CONTINUATION_TOP_CROP_RATIO);
  const continuationHeight = Math.max(200, tileHeight - continuationCrop);

  const count = Math.max(0, nodeCount);
  const minX = CHECKPOINT_EDGE_MARGIN;
  const maxX = Math.max(minX + 40, safeWidth - CHECKPOINT_EDGE_MARGIN);
  const turnsPerTile = ZIGZAG_TURNING_POINTS.length;

  const points: WorldPoint[] = [];
  for (let i = 0; i < count; i++) {
    const tileIdx = Math.floor(i / turnsPerTile);
    const turn = ZIGZAG_TURNING_POINTS[i % turnsPerTile];
    const x = Math.round(clamp(safeWidth * turn.x, minX, maxX));
    const y =
      tileIdx === 0
        ? Math.round(turn.y * tileHeight)
        : Math.round(
            tileHeight +
              (tileIdx - 1) * continuationHeight +
              (turn.y - CONTINUATION_TOP_CROP_RATIO) * tileHeight,
          );
    points.push({ x, y });
  }

  const lastY = points.length > 0 ? points[points.length - 1].y : tileHeight;
  // At least 2 stacked panels (~1600-1750px) so the map always feels scrollable,
  // and expands smoothly to fit all zig-zag checkpoints on large textbooks (9-20+ chapters).
  const minWorldHeight = tileHeight + continuationHeight;
  const worldHeight = Math.max(minWorldHeight, lastY + WORLD_BOTTOM_PADDING);

  const extraTiles =
    worldHeight > tileHeight ? Math.ceil((worldHeight - tileHeight) / continuationHeight) : 0;
  const tileCount = 1 + extraTiles;

  // Spawn avatar in front of the starter cottage, right above Turn 1.
  const avatarSpawn: WorldPoint = {
    x: Math.round(safeWidth * 0.52),
    y: Math.max(125, Math.round(tileHeight * 0.175)),
  };

  return {
    worldWidth: safeWidth,
    worldHeight,
    tileHeight,
    continuationCrop,
    continuationHeight,
    tileCount,
    avatarSpawn,
    points,
  };
}

/**
 * Renders the tall vertical pixel-art map image at full device width, stacking
 * cropped continuation panels cleanly as worldHeight grows (zero stretching and
 * zero repeated top header signs).
 */
export const ScrollableWorldMapBackground = React.memo(function ScrollableWorldMapBackground({
  metrics,
}: {
  metrics: WorldMetrics;
}) {
  const { worldWidth, worldHeight, tileHeight, continuationCrop, continuationHeight, tileCount } =
    metrics;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: worldWidth,
        height: worldHeight,
        overflow: 'hidden',
      }}
    >
      {/* Tile 0: full autumn map entry */}
      <Image
        source={ROADMAP_BG_IMAGE}
        resizeMode="cover"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: worldWidth,
          height: tileHeight,
        }}
      />

      {/* Continuation tiles: top 12.5% cropped out so no duplicate Back/+ signs appear */}
      {Array.from({ length: Math.max(0, tileCount - 1) }, (_, idx) => {
        const top = tileHeight + idx * continuationHeight;
        return (
          <View
            key={`map-tile-${idx + 1}`}
            style={{
              position: 'absolute',
              top,
              left: 0,
              width: worldWidth,
              height: continuationHeight,
              overflow: 'hidden',
            }}
          >
            <Image
              source={ROADMAP_BG_IMAGE}
              resizeMode="cover"
              style={{
                position: 'absolute',
                top: -continuationCrop,
                left: 0,
                width: worldWidth,
                height: tileHeight,
              }}
            />
          </View>
        );
      })}
    </View>
  );
});
