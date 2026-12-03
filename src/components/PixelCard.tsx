import React from 'react';
import { Text, TextStyle, View, ViewStyle } from 'react-native';
import {
  HudBar,
  HudButton,
  HudButtonVariant,
  HudNav,
  Panel,
  Slot,
} from './hud';
import { PixelIcon, PixelIconName } from './PixelIcon';
import { useAppTheme } from '../theme/ThemeContext';
import { AppTheme } from '../theme/pixelDarkTheme';
import { colors } from '../theme/hudTheme';

// Re-exported so screens can import every pixel primitive from one module.
export { PixelIcon, PixelIconName };
export { HudBar, HudButton, HudButtonVariant, HudNav, Panel, Slot };

/** Old accent-name → HUD button variant mapping. */
function accentToVariant(color: string | undefined, emerald: string, gold: string, goldAlt: string, diamond: string): HudButtonVariant {
  switch (color) {
    case emerald:
      return 'verify';
    case gold:
    case goldAlt:
      return 'gold';
    case diamond:
      return 'primary';
    default:
      return 'secondary';
  }
}

interface PixelCardProps {
  title?: string;
  badge?: string;
  badgeColor?: string;
  /** Optional pixel sprite shown before the title. */
  icon?: PixelIconName;
  children?: React.ReactNode;
  style?: ViewStyle;
}

/** Thin wrapper: old PixelCard → HUD notched Panel with a title row. */
export function PixelCard({ title, badge, badgeColor, icon, children, style }: PixelCardProps) {
  const theme = useAppTheme();
  const badgeStyle: ViewStyle = {
    backgroundColor: badgeColor ?? colors.emerald,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 1,
  };
  return (
    <Panel style={[{ marginBottom: 12 }, style]}>
      {(title || badge) && (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              {icon ? <PixelIcon name={icon} size={16} style={{ marginRight: 6 }} /> : null}
              <Text style={hudTitleStyle(theme)} numberOfLines={1}>{title}</Text>
            </View>
          ) : (
            <View />
          )}
          {badge ? (
            <View style={badgeStyle}>
              <Text style={[hudLabelStyle(theme), { color: theme.colors.textPrimary }]}>{badge}</Text>
            </View>
          ) : null}
        </View>
      )}
      {children}
    </Panel>
  );
}

/** Thin wrapper: old PixelSlot → HUD recessed Slot (auto-size, full width). */
export function PixelSlot({ children, style }: { children?: React.ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.slot,
          borderWidth: 2,
          borderColor: colors.border,
          borderBottomWidth: 4,
          borderBottomColor: '#1D3A75',
          borderRadius: 7,
          padding: 12,
          marginBottom: 12,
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

/** Thin wrapper: old PixelProgressBar → HUD segmented HudBar. */
export function PixelProgressBar({ value, max, color }: PixelProgressBarProps) {
  return <HudBar value={value} max={max} color={color ?? colors.cyan} />;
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

/** Thin wrapper: old PixelButton → HUD chunky HudButton. */
export function PixelButton({ label, onPress, color, disabled, inert, style, icon }: PixelButtonProps) {
  const theme = useAppTheme();
  const variant = accentToVariant(
    color,
    theme.colors.emerald,
    theme.colors.gold,
    theme.colors.goldDeep,
    theme.colors.diamond,
  );
  return (
    <HudButton
      label={label}
      onPress={inert ? () => {} : onPress}
      variant={variant}
      disabled={disabled && !inert}
      icon={icon ? <PixelIcon name={icon} size={16} /> : undefined}
      style={[{ marginBottom: 12 }, style]}
    />
  );
}

// ---- Theme-aware text styles ----
// usePixelStyles() is the single hook screens call; it returns all five
// style objects pre-bound to the active theme.
// Pixel font (mono) for headings/numbers/labels; Inter for body text.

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
    fontFamily: theme.typography.monoBold,
    fontSize: theme.typography.hudTitle,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  };
}

export function hudLabelStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.hudLabel,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    letterSpacing: 0.4,
  };
}

export function hudValueStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.monoBold,
    fontSize: theme.typography.hudValue,
    lineHeight: theme.typography.hudValue,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  };
}

export function bodyStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: 'Inter_400Regular',
    fontSize: theme.typography.body,
    color: theme.colors.textPrimary,
  };
}

export function captionStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: 'Inter_400Regular',
    fontSize: theme.typography.caption,
    color: theme.colors.textMuted,
  };
}

/** Subject chip tone lookup for quest tags. */
export function subjectTone(subject: string): { fg: string; border: string; bg: string } {
  switch (subject.toLowerCase()) {
    case 'math':
      return colors.math;
    case 'science':
      return colors.science;
    case 'english':
      return colors.english;
    default:
      return colors.general;
  }
}
