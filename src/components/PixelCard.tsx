import React from 'react';
import { Text, TextStyle, View, ViewStyle } from 'react-native';
import { PixelDarkTheme } from '../theme/pixelDarkTheme';

const theme = PixelDarkTheme;

interface PixelCardProps {
  title?: string;
  badge?: string;
  badgeColor?: string;
  children?: React.ReactNode;
  style?: ViewStyle;
}

/** Dark game-panel container: 2px outer outline + inner bevel (highlight top/left, shadow bottom/right). */
export function PixelCard({ title, badge, badgeColor, children, style }: PixelCardProps) {
  const badgeStyle: ViewStyle = {
    backgroundColor: badgeColor ?? theme.colors.emerald,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
  };
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.cardSurface,
          borderWidth: theme.borders.outline,
          borderColor: theme.colors.outline,
          padding: theme.borders.outline,
          marginBottom: theme.spacing.md,
        },
        style,
      ]}
    >
      <View
        style={{
          backgroundColor: theme.colors.cardSurface,
          borderWidth: theme.borders.bevel,
          borderTopColor: theme.colors.cardHighlightBorder,
          borderLeftColor: theme.colors.cardHighlightBorder,
          borderBottomColor: theme.colors.cardShadowBorder,
          borderRightColor: theme.colors.cardShadowBorder,
          padding: theme.spacing.md,
        }}
      >
        {(title || badge) && (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: theme.spacing.sm,
            }}
          >
            {title ? (
              <Text style={hudTitleText}>{title}</Text>
            ) : (
              <View />
            )}
            {badge ? (
              <View style={badgeStyle}>
                <Text style={[hudLabelText, { color: '#0A1428' }]}>{badge}</Text>
              </View>
            ) : null}
          </View>
        )}
        {children}
      </View>
    </View>
  );
}

/** Inner slot container (slightly lighter inset surface). */
export function PixelSlot({ children, style }: { children?: React.ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.slotSurface,
          borderWidth: theme.borders.slotBevel,
          borderTopColor: theme.colors.slotShadowBorder,
          borderLeftColor: theme.colors.slotShadowBorder,
          borderBottomColor: theme.colors.slotHighlightBorder,
          borderRightColor: theme.colors.slotHighlightBorder,
          padding: theme.spacing.sm,
          marginBottom: theme.spacing.sm,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface PixelProgressBarProps {
  value: number;
  max: number;
  color?: string;
  blocks?: number;
}

/** Segmented 12-block progress bar in the emerald palette. */
export function PixelProgressBar({ value, max, color, blocks = 12 }: PixelProgressBarProps) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const filled = Math.round(ratio * blocks);
  return (
    <View style={{ flexDirection: 'row', marginVertical: theme.spacing.xs }}>
      {Array.from({ length: blocks }).map((_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 12,
            marginRight: i < blocks - 1 ? 2 : 0,
            backgroundColor: i < filled ? color ?? theme.colors.emerald : theme.colors.slotSurface,
            borderTopWidth: 1,
            borderTopColor: i < filled ? 'rgba(255,255,255,0.35)' : theme.colors.slotHighlightBorder,
            borderBottomWidth: 1,
            borderBottomColor: i < filled ? theme.colors.cardShadowBorder : theme.colors.slotHighlightBorder,
          }}
        />
      ))}
    </View>
  );
}

interface PixelButtonProps {
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

/** Beveled pressable pixel button. */
export function PixelButton({ label, onPress, color, disabled, style, textStyle }: PixelButtonProps) {
  const bg = disabled ? theme.colors.slotSurface : color ?? theme.colors.emerald;
  return (
    <View
      style={[
        {
          overflow: 'hidden',
          borderRadius: 0,
          backgroundColor: theme.colors.cardShadowBorder,
          marginBottom: theme.spacing.sm,
        },
        style,
      ]}
    >
      <Text
        onPress={disabled ? undefined : onPress}
        style={[
          {
            fontFamily: theme.typography.mono,
            fontSize: theme.typography.body,
            fontWeight: '700',
            textAlign: 'center',
            color: disabled ? theme.colors.textMuted : '#0A1428',
            backgroundColor: bg,
            borderTopWidth: 2,
            borderTopColor: 'rgba(255,255,255,0.35)',
            borderLeftWidth: 2,
            borderLeftColor: 'rgba(255,255,255,0.25)',
            borderBottomWidth: 2,
            borderBottomColor: 'rgba(0,0,0,0.45)',
            borderRightWidth: 2,
            borderRightColor: 'rgba(0,0,0,0.45)',
            paddingVertical: theme.spacing.sm + 2,
            paddingHorizontal: theme.spacing.md,
            opacity: disabled ? 0.6 : 1,
          },
          textStyle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export const hudTitleText: TextStyle = {
  fontFamily: theme.typography.mono,
  fontSize: theme.typography.hudTitle,
  fontWeight: '700',
  color: theme.colors.textPrimary,
  letterSpacing: 1,
};

export const hudLabelText: TextStyle = {
  fontFamily: theme.typography.mono,
  fontSize: theme.typography.hudLabel,
  fontWeight: '700',
  color: theme.colors.textSecondary,
  letterSpacing: 1,
};

export const hudValueText: TextStyle = {
  fontFamily: theme.typography.mono,
  fontSize: theme.typography.hudValue,
  fontWeight: '700',
  color: theme.colors.gold,
};

export const bodyText: TextStyle = {
  fontFamily: theme.typography.mono,
  fontSize: theme.typography.body,
  color: theme.colors.textSecondary,
};

export const captionText: TextStyle = {
  fontFamily: theme.typography.mono,
  fontSize: theme.typography.caption,
  color: theme.colors.textMuted,
};
