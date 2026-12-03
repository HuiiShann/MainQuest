import React from 'react';
import { Pressable, Text, TextStyle, View, ViewStyle } from 'react-native';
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
              <Text style={hudTitleStyle(theme)} numberOfLines={1}>{title}</Text>
            </View>
          ) : (
            <View />
          )}
          {badge ? (
            <View style={badgeStyle}>
              <Text style={[hudLabelStyle(theme), { color: theme.colors.onAccent }]}>{badge}</Text>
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
  /**
   * Not pressable but keeps the caller's colors/icon — for state readouts like
   * battle answers after a reveal, where `disabled` styling (dashed outline,
   * slot surface, muted label) would erase the green/red verdict.
   */
  inert?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  /** Optional pixel-art sprite shown before the label. */
  icon?: PixelIconName;
}

/** Beveled pressable pixel button. */
export function PixelButton({ label, onPress, color, disabled, inert, style, textStyle, icon }: PixelButtonProps) {
  const theme = useAppTheme();
  // Disabled buttons: dashed outline on the slot surface, muted label, so
  // they read as "not pressable right now" instead of just dimmed.
  // `inert` keeps the caller's visuals and only blocks interaction.
  const visuallyDisabled = disabled && !inert;
  const bg = visuallyDisabled ? theme.colors.slotSurface : color ?? theme.colors.emerald;
  const noPress = disabled || inert;
  return (
    <Pressable
      onPress={noPress ? undefined : onPress}
      disabled={noPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!noPress }}
      style={({ pressed }) => [
        {
          overflow: 'hidden',
          borderRadius: 0,
          backgroundColor: theme.colors.cardShadowBorder,
          marginBottom: theme.spacing.sm,
          minHeight: 44,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: bg,
            // Pressed: the pixel button sinks 2px — light bevels grow, dark
            // bevels vanish, mimicking a physical button bottoming out.
            transform: [{ translateY: pressed && !noPress ? 2 : 0 }],
            borderTopWidth: pressed && !noPress ? 4 : 2,
            borderTopColor: 'rgba(255,255,255,0.35)',
            borderLeftWidth: pressed && !noPress ? 4 : 2,
            borderLeftColor: 'rgba(255,255,255,0.25)',
            borderBottomWidth: pressed && !noPress ? 0 : 2,
            borderBottomColor: 'rgba(0,0,0,0.45)',
            borderRightWidth: pressed && !noPress ? 0 : 2,
            borderRightColor: 'rgba(0,0,0,0.45)',
            paddingVertical: theme.spacing.sm + 2,
            paddingHorizontal: theme.spacing.md,
            ...(visuallyDisabled
              ? {
                  // Dashed outline: every edge color must be set explicitly —
                  // per-edge rgba bevels would override a plain borderColor.
                  borderTopWidth: 1,
                  borderBottomWidth: 1,
                  borderLeftWidth: 1,
                  borderRightWidth: 1,
                  borderStyle: 'dashed' as const,
                  borderTopColor: theme.colors.outline,
                  borderBottomColor: theme.colors.outline,
                  borderLeftColor: theme.colors.outline,
                  borderRightColor: theme.colors.outline,
                }
              : null),
          }}
        >
          {icon ? <PixelIcon name={icon} size={16} style={{ marginRight: theme.spacing.xs }} /> : null}
          <Text
            style={[
              {
                fontFamily: theme.typography.mono,
                fontSize: theme.typography.body,
                fontWeight: '700',
                textAlign: 'center',
                // onAccent: readable on every accent fill in both themes.
                // A caller-provided textStyle color still wins.
                color: visuallyDisabled ? theme.colors.textMuted : theme.colors.onAccent,
              },
              textStyle,
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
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
