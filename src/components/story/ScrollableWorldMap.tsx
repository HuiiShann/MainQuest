/**
 * ScrollableWorldMap — shared tall vertical pixel-art world backgrounds and
 * checkpoint layout helpers for SubjectRoadmapScreen (autumn outdoor trail)
 * and ChapterBuildingScreen (cozy library study tables).
 */

import React from 'react';
import { Image, View } from 'react-native';

export const ROADMAP_BG_IMAGE = require('../../../assets/background/RaodMapBackground_autumn.png');
export const SUBCHAPTER_BG_IMAGE = require('../../../assets/background/subchapterRoadmap.png');

/** Intrinsic dimensions of RaodMapBackground_autumn.png (844 x 1864). */
export const MAP_IMAGE_WIDTH = 844;
export const MAP_IMAGE_HEIGHT = 1864;
export const MAP_IMAGE_ASPECT = MAP_IMAGE_HEIGHT / MAP_IMAGE_WIDTH;

/** Intrinsic dimensions of subchapterRoadmap.png (842 x 1869). */
export const SUB_IMAGE_WIDTH = 842;
export const SUB_IMAGE_HEIGHT = 1869;
export const SUB_IMAGE_ASPECT = SUB_IMAGE_HEIGHT / SUB_IMAGE_WIDTH;

/** Fraction of top height cropped on continuation tiles (removes baked-in header/wall). */
const CONTINUATION_TOP_CROP_RATIO = 0.125;
const SUB_CONTINUATION_TOP_CROP_RATIO = 0.135;

/** Bottom breathing room below the final checkpoint on Subject Roadmap. */
export const WORLD_BOTTOM_PADDING = 240;

/** Horizontal margin from left/right screen edges so speech bubbles never clip. */
export const CHECKPOINT_EDGE_MARGIN = 84;

/**
 * Zig-zag turning points placed directly at each Left ↔ Right bend of the
 * pixel-art dirt trail on RaodMapBackground_autumn.png (normalized 0..1 coords).
 */
const ZIGZAG_TURNING_POINTS: readonly { x: number; y: number }[] = [
  { x: 0.24, y: 0.275 }, // Turn 1 (Left): mine clearing bend
  { x: 0.75, y: 0.365 }, // Turn 2 (Right): market stall bend
  { x: 0.26, y: 0.495 }, // Turn 3 (Left): potion shop / forest bend
  { x: 0.76, y: 0.605 }, // Turn 4 (Right): eastern pond bend
  { x: 0.28, y: 0.735 }, // Turn 5 (Left): western castle-road bend
  { x: 0.72, y: 0.885 }, // Turn 6 (Right): castle courtyard
];

/**
 * Exact center coordinates of the 8 wooden study tables in subchapterRoadmap.png
 * (normalized 0..1 coords), alternating Left ↔ Right down the study hall.
 */
const LIBRARY_TABLE_SPOTS: readonly { x: number; y: number }[] = [
  { x: 0.34, y: 0.185 }, // Table 1 (Left): red book + lantern
  { x: 0.725, y: 0.275 }, // Table 2 (Right): green book + quill
  { x: 0.34, y: 0.365 }, // Table 3 (Left): plant + open book
  { x: 0.73, y: 0.425 }, // Table 4 (Right): stacked books + lantern
  { x: 0.345, y: 0.515 }, // Table 5 (Left): blue book + open book
  { x: 0.73, y: 0.595 }, // Table 6 (Right): open red book
  { x: 0.325, y: 0.69 }, // Table 7 (Left): inkwell + book
  { x: 0.715, y: 0.79 }, // Table 8 (Right): books + plant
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
  /** Optional boss spot (used by subchapter library map). */
  bossPoint?: WorldPoint;
}

/**
 * Subject Roadmap (autumn outdoor trail): compute full world dimensions, tile
 * counts, avatar spawn, and zig-zag turning-point chapter coordinates.
 */
export function computeWorldMetrics(worldWidth: number, nodeCount: number): WorldMetrics {
  const safeWidth = Math.max(320, Math.round(worldWidth));
  const tileHeight = Math.round(safeWidth * MAP_IMAGE_ASPECT);
  const continuationCrop = Math.round(tileHeight * CONTINUATION_TOP_CROP_RATIO);
  const continuationHeight = Math.max(200, tileHeight - continuationCrop);

  const count = Math.max(0, nodeCount);
  const minX = Math.min(CHECKPOINT_EDGE_MARGIN, Math.round(safeWidth * 0.24));
  const maxX = Math.max(minX + 40, safeWidth - minX);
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
  const minWorldHeight = tileHeight + continuationHeight;
  const worldHeight = Math.max(minWorldHeight, lastY + WORLD_BOTTOM_PADDING);

  const extraTiles =
    worldHeight > tileHeight ? Math.ceil((worldHeight - tileHeight) / continuationHeight) : 0;
  const tileCount = 1 + extraTiles;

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
 * Subchapter Roadmap (library study hall): places each sub-chapter checkpoint
 * directly on top of the study tables in subchapterRoadmap.png, expanding with
 * seamless continuation floor tiles if a chapter has > 8 sub-chapters, and
 * anchors the Boss Gate on the grand green carpet at the bottom of the room.
 */
export function computeSubchapterWorldMetrics(
  worldWidth: number,
  subChapterCount: number,
): WorldMetrics {
  const safeWidth = Math.max(320, Math.round(worldWidth));
  const tileHeight = Math.round(safeWidth * SUB_IMAGE_ASPECT);
  const continuationCrop = Math.round(tileHeight * SUB_CONTINUATION_TOP_CROP_RATIO);
  const continuationHeight = Math.max(200, tileHeight - continuationCrop);

  const count = Math.max(0, subChapterCount);
  const minX = Math.min(CHECKPOINT_EDGE_MARGIN, Math.round(safeWidth * 0.24));
  const maxX = Math.max(minX + 40, safeWidth - minX);
  const tablesPerTile = LIBRARY_TABLE_SPOTS.length;

  const points: WorldPoint[] = [];
  for (let i = 0; i < count; i++) {
    const tileIdx = Math.floor(i / tablesPerTile);
    const table = LIBRARY_TABLE_SPOTS[i % tablesPerTile];
    const x = Math.round(clamp(safeWidth * table.x, minX, maxX));
    const y =
      tileIdx === 0
        ? Math.round(table.y * tileHeight)
        : Math.round(
            tileHeight +
              (tileIdx - 1) * continuationHeight +
              (table.y - SUB_CONTINUATION_TOP_CROP_RATIO) * tileHeight,
          );
    points.push({ x, y });
  }

  const tileCount = Math.max(1, Math.ceil(Math.max(1, count) / tablesPerTile));
  const worldHeight = tileHeight + (tileCount - 1) * continuationHeight;

  // Boss Gate sits cleanly on the green carpet at the bottom of the last room tile.
  const bossPoint: WorldPoint = {
    x: Math.round(safeWidth * 0.5),
    y: Math.round(worldHeight - tileHeight * 0.075),
  };

  // Spawn avatar in the upper open wood floor aisle to the right of Table 1.
  const avatarSpawn: WorldPoint = {
    x: Math.round(safeWidth * 0.62),
    y: Math.max(115, Math.round(tileHeight * 0.165)),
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
    bossPoint,
  };
}

/**
 * Renders the tall vertical pixel-art autumn map image for SubjectRoadmapScreen.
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

/**
 * Renders the cozy library study-hall background (subchapterRoadmap.png) for
 * ChapterBuildingScreen, tiling additional table floors cleanly when a chapter
 * has > 8 sub-chapters.
 */
export const SubchapterWorldMapBackground = React.memo(function SubchapterWorldMapBackground({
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
      <Image
        source={SUBCHAPTER_BG_IMAGE}
        resizeMode="cover"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: worldWidth,
          height: tileHeight,
        }}
      />

      {Array.from({ length: Math.max(0, tileCount - 1) }, (_, idx) => {
        const top = tileHeight + idx * continuationHeight;
        return (
          <View
            key={`sub-tile-${idx + 1}`}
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
              source={SUBCHAPTER_BG_IMAGE}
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
