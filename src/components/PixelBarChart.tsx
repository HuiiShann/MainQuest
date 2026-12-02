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
  const min = Math.min(...items.map((i) => i.value));
  // With many bars a value on every column collides; keep the max and min
  // always, plus every other column when there's room.
  const showValue = (item: PixelBarItem, index: number) =>
    item.value === max || item.value === min || index % 2 === 0;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: maxBarHeight + 14 }}>
        {items.map((item, index) => {
          const proportion = item.value / max;
          const height = Math.max(4, Math.round(proportion * maxBarHeight));
          const cellColor = item.alert ? alertBarColor : barColor;
          return (
            <View key={`${items.length > 10 ? item.label.slice(-2) : item.label}-${index}`} style={{ flex: 1, alignItems: 'center', marginHorizontal: 1 }}>
              <Text
                style={{
                  fontFamily: theme.typography.mono,
                  fontSize: theme.typography.micro,
                  fontWeight: '700',
                  color: item.alert ? alertColor : theme.colors.textSecondary,
                  marginBottom: 2,
                }}
                numberOfLines={1}
              >
                {showValue(item, index) ? item.valueLabel : ''}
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
          <View key={`${items.length > 10 ? item.label.slice(-2) : item.label}-label-${index}`} style={{ flex: 1, alignItems: 'center', marginHorizontal: 1 }}>
            <Text
              style={{
                fontFamily: theme.typography.mono,
                fontSize: theme.typography.micro,
                color: item.alert ? alertColor : theme.colors.textMuted,
              }}
              numberOfLines={1}
            >
              {items.length > 10 ? item.label.slice(-2) : item.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
