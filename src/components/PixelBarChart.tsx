import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';


export interface PixelBarItem {
  /** Short label under the bar (already trimmed, e.g. "11-28"). */
  label: string;
  /** Bar magnitude. */
  value: number;
  /** Value annotation rendered above/next to the bar (pre-formatted, e.g. "66m"). */
  valueLabel: string;
  /** Render in alert color (e.g. overtime day). */
  alert?: boolean;
}

interface PixelBarChartProps {
  items: PixelBarItem[];
  /** Bar height at the max value; bars scale below it. */
  maxBarHeight?: number;
  /** Solid baseline color for zero/low values so every column stays visible. */
  color?: string;
  alertColor?: string;
}

/**
 * Pure-View pixel bar chart — no chart library, no SVG. Bars are 6px-wide
 * slots (matching the PixelProgressBar segments) with a 2px top highlight,
 * labels stay in the monospace theme font so the data layer stays readable.
 */
export function PixelBarChart({
  items,
  maxBarHeight = 72,
  color,
  alertColor,
}: PixelBarChartProps) {
  const theme = useAppTheme();
  const barColor = color ?? theme.colors.diamond;
  const alertBarColor = alertColor ?? theme.colors.redstone;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: maxBarHeight + 14 }}>
        {items.map((item, index) => {
          const proportion = item.value / max;
          const height = Math.max(4, Math.round(proportion * maxBarHeight));
          const cellColor = item.alert ? alertBarColor : barColor;
          return (
            <View key={`${item.label}-${index}`} style={{ flex: 1, alignItems: 'center', marginHorizontal: 1 }}>
              <Text
                style={{
                  fontFamily: theme.typography.mono,
                  fontSize: 8,
                  fontWeight: '700',
                  color: item.alert ? alertColor : theme.colors.textSecondary,
                  marginBottom: 2,
                }}
                numberOfLines={1}
              >
                {item.valueLabel}
              </Text>
              <View
                style={{
                  width: '78%',
                  maxWidth: 26,
                  height,
                  backgroundColor: cellColor,
                  borderTopWidth: 2,
                  borderTopColor: theme.colors.cardHighlightBorder,
                }}
              />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
        {items.map((item, index) => (
          <View key={`${item.label}-label-${index}`} style={{ flex: 1, alignItems: 'center', marginHorizontal: 1 }}>
            <Text
              style={{
                fontFamily: theme.typography.mono,
                fontSize: 8,
                color: item.alert ? alertColor : theme.colors.textMuted,
              }}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
