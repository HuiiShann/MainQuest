import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { PixelIcon, PixelSlot, usePixelStyles } from './PixelCard';
import { THEMES, useAppTheme } from '../theme/ThemeContext';

interface ThemePickerSlotProps {
  activeThemeId: string;
  onThemeChange: (id: string) => void;
}

/** Shared Deep Blue / Pink theme selector used in both Child & Parent settings. */
export function ThemePickerSlot({ activeThemeId, onThemeChange }: ThemePickerSlotProps) {
  const theme = useAppTheme();
  const { hudLabelText } = usePixelStyles();

  return (
    <PixelSlot>
      <Text style={hudLabelText}>THEME</Text>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.xs }}
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme"
      >
        {(['pixel_dark', 'pixel_pink'] as const).map((id, i) => {
          const preview = THEMES[id];
          const selected = activeThemeId === id;
          const swatches = [preview.canvas, preview.cardSurface, preview.gold, preview.emerald];
          return (
            <Pressable
              key={id}
              onPress={() => onThemeChange(id)}
              accessibilityRole="radio"
              accessibilityLabel={preview.name}
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                marginRight: i === 0 ? theme.spacing.sm : 0,
                backgroundColor: preview.cardSurface,
                borderWidth: selected ? 3 : 2,
                borderColor: selected ? theme.gold : theme.outline,
                padding: theme.spacing.xs,
                minHeight: 90,
              }}
            >
              <View style={{ flexDirection: 'row', height: 36 }}>
                {swatches.map((color, j) => (
                  <View key={j} style={{ flex: 1, backgroundColor: color, borderWidth: 1, borderColor: preview.outline }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: theme.spacing.xs }}>
                {selected ? <PixelIcon name="check" size={14} style={{ marginRight: theme.spacing.xs }} /> : null}
                <Text style={[hudLabelText, { color: preview.textPrimary }]}>
                  {id === 'pixel_dark' ? 'DEEP BLUE' : 'PINK'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </PixelSlot>
  );
}
