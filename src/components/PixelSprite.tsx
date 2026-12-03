import React from 'react';
import { View, ViewStyle } from 'react-native';

export type PixelPalette = Record<string, string | null>;

interface RunSegment {
  color: string | null;
  span: number;
}

interface PixelSpriteProps {
  /** Sprite grid: one string per row, one palette key per cell. */
  rows: string[];
  palette: PixelPalette;
  /** Size of one sprite pixel-cell in dp. */
  cellSize: number;
  style?: ViewStyle;
}

/**
 * Renders a string-grid pixel sprite with crisp square View cells.
 * Consecutive same-color cells in a row are run-length merged into a single
 * View so large sprites stay cheap to render.
 */
export function PixelSprite({ rows, palette, cellSize, style }: PixelSpriteProps) {
  const columns = rows[0]?.length ?? 0;
  return (
    <View style={[{ width: columns * cellSize, height: rows.length * cellSize }, style]}>
      {rows.map((row, rIdx) => {
        const segments: RunSegment[] = [];
        for (let i = 0; i < row.length; i++) {
          const color = palette[row[i]] ?? null;
          const last = segments[segments.length - 1];
          if (last && last.color === color) {
            last.span += 1;
          } else {
            segments.push({ color, span: 1 });
          }
        }
        return (
          <View key={rIdx} style={{ flexDirection: 'row', height: cellSize }}>
            {segments.map((seg, sIdx) => (
              <View
                key={sIdx}
                style={{
                  width: seg.span * cellSize,
                  height: cellSize,
                  backgroundColor: seg.color ?? 'transparent',
                }}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}
