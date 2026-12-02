import React from 'react';
import { Text, TextStyle, View, ViewStyle } from 'react-native';
import { PixelIcon, PixelIconName } from './PixelIcon';
import { useAppTheme } from '../theme/ThemeContext';
import { AppTheme } from '../theme/pixelDarkTheme';

// Re-exported so screens can import every pixel primitive from one module.
export { PixelIcon, PixelIconName };

interface PixelCardProps {
  title?: string;
  badge?: string;
  badgeColor?: string;
  /** Optional pixel sprite shown before the title. */
  icon?: PixelIconName;
  children?: React.ReactNode;
  style?: ViewStyle;
}

/** Dark game-panel container: single chunky outline, no nested double frame. */
export function PixelCard({ title, badge, badgeColor, icon, children, style }: PixelCardProps) {
  const theme = useAppTheme();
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
          padding: theme.spacing.md,
          marginBottom: theme.spacing.md,
        },
        style,
      ]}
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
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              {icon ? <PixelIcon name={icon} size={16} style={{ marginRight: theme.spacing.xs }} /> : null}
              <Text style={hudTitleStyle(theme)}>{title}</Text>            </View>
          ) : (
            <View />
          )}
          {badge ? (
            <View style={badgeStyle}>
              <Text style={[hudLabelStyle(theme), { color: theme.colors.slotSurface }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
      )}
      {children}
    </View>
  );
}

/** Inner slot container (slightly lighter inset surface). */
export function PixelSlot({ children, style }: { children?: React.ReactNode; style?: ViewStyle }) {
  const theme = useAppTheme();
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
          padding: theme.spacing.md,
          marginBottom: theme.spacing.md,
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
  const theme = useAppTheme();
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
  /** Optional pixel-art sprite shown before the label. */
  icon?: PixelIconName;
}

/** Beveled pressable pixel button. */
export function PixelButton({ label, onPress, color, disabled, style, textStyle, icon }: PixelButtonProps) {
  const theme = useAppTheme();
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
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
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
        }}
      >
        {icon ? <PixelIcon name={icon} size={16} style={{ marginRight: theme.spacing.xs }} /> : null}
        <Text
          onPress={disabled ? undefined : onPress}
          style={[
            {
              fontFamily: theme.typography.mono,
              fontSize: theme.typography.body,
              fontWeight: '700',
              textAlign: 'center',
              color: disabled ? theme.colors.textMuted : theme.colors.slotSurface,
            },
            textStyle,
          ]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

// ---- Theme-aware text styles ----
// usePixelStyles() is the single hook screens call; it returns all five
// style objects pre-bound to the active theme. Screens destructure:
//   const { hudTitleText, bodyText } = usePixelStyles();

export interface PixelStyles {
  hudTitleText: TextStyle;
  hudLabelText: TextStyle;
  hudValueText: TextStyle;
  bodyText: TextStyle;
  captionText: TextStyle;
}

export function usePixelStyles(): PixelStyles {
  const theme = useAppTheme();
  return {
    hudTitleText: hudTitleStyle(theme),
    hudLabelText: hudLabelStyle(theme),
    hudValueText: hudValueStyle(theme),
    bodyText: bodyStyle(theme),
    captionText: captionStyle(theme),
  };
}

export function hudTitleStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.hudTitle,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    letterSpacing: 1,
  };
}

export function hudLabelStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.hudLabel,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    letterSpacing: 1,
  };
}

export function hudValueStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.hudValue,
    fontWeight: '700',
    color: theme.colors.gold,
  };
}

export function bodyStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.body,
    color: theme.colors.textSecondary,
  };
}

export function captionStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.caption,
    color: theme.colors.textMuted,
  };
}
