import React from 'react';
import { Image, ImageSourcePropType, Text, TextStyle, View, ViewStyle } from 'react-native';
import {
  HudBar,
  HudButton,
  HudButtonVariant,
  HudNav,
  Panel,
  Slot,
  withAlpha,
} from './hud';
import { PixelIcon, PixelIconName } from './PixelIcon';
import { useAppTheme } from '../theme/ThemeContext';
import { AppTheme } from '../theme/pixelDarkTheme';
import { readableInk } from '../theme/hudTheme';

// Re-exported so screens can import every pixel primitive from one module.
export { PixelIcon, PixelIconName };
export { HudBar, HudButton, HudButtonVariant, HudNav, Panel, Slot };

/**
 * Old accent color → HUD button variant. Colors that aren't theme accents
 * (e.g. Story map palette) return null and are drawn as a custom fill.
 */
function accentToVariant(color: string | undefined, theme: AppTheme): HudButtonVariant | null {
  if (color === undefined) return 'secondary';
  switch (color) {
    case theme.success:
      return 'verify';
    case theme.gold:
    case theme.goldText:
      return 'gold';
    case theme.primary:
      return 'primary';
    case theme.danger:
    case theme.redstoneDeep:
      return 'danger';
    case theme.enchanted:
    case theme.enchantedDeep:
      return 'enchanted';
    case theme.slotSurface:
    case theme.cardSurface:
    case theme.secondaryBg:
      return 'secondary';
    default:
      return null;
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

/**
 * Thin wrapper: old PixelCard → HUD notched Panel with a title row.
 * @deprecated Kept for older screens. New code should use `Panel` from ./hud.
 */
export function PixelCard({ title, badge, badgeColor, icon, children, style }: PixelCardProps) {
  const theme = useAppTheme();
  const badgeStyle: ViewStyle = {
    backgroundColor: badgeColor ?? theme.success,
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
              <Text style={[hudLabelStyle(theme), { color: readableInk(badgeStyle.backgroundColor as string) }]}>{badge}</Text>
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
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          backgroundColor: withAlpha(theme.slot, 0.68),
          borderWidth: 2,
          borderColor: theme.border,
          borderBottomWidth: 4,
          borderBottomColor: theme.slotEdge,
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
  const theme = useAppTheme();
  return <HudBar value={value} max={max} color={color ?? theme.barXp} />;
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
  /** Optional PNG asset shown before the label (overrides `icon`). */
  image?: ImageSourcePropType;
  /** Square size of the `image` asset in px. */
  imageSize?: number;
}

/**
 * Thin wrapper: old PixelButton → HUD chunky HudButton.
 * @deprecated Kept for older screens. New code should use `HudButton` from ./hud.
 */
export function PixelButton({ label, onPress, color, disabled, inert, style, textStyle, icon, image, imageSize = 16 }: PixelButtonProps) {
  const theme = useAppTheme();
  const variant = accentToVariant(color, theme);
  const iconNode = icon ? (
    <PixelIcon name={icon} size={16} />
  ) : image ? (
    <Image source={image} resizeMode="contain" style={{ width: imageSize, height: imageSize, marginRight: 6 }} />
  ) : undefined;
  return (
    <HudButton
      label={label}
      onPress={onPress}
      variant={variant ?? 'secondary'}
      fill={variant === null ? color : undefined}
      disabled={disabled}
      inert={inert}
      icon={iconNode}
      labelStyle={textStyle}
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
    color: theme.textHeading,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  };
}

export function hudLabelStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.mono,
    fontSize: theme.typography.hudLabel,
    fontWeight: '600',
    color: theme.textHeading,
    letterSpacing: 0.4,
  };
}

export function hudValueStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: theme.typography.monoBold,
    fontSize: theme.typography.hudValue,
    lineHeight: theme.typography.hudValue,
    fontWeight: '600',
    color: theme.text,
  };
}

export function bodyStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: 'Inter_400Regular',
    fontSize: theme.typography.body,
    color: theme.text,
  };
}

export function captionStyle(theme: AppTheme): TextStyle {
  return {
    fontFamily: 'Inter_400Regular',
    fontSize: theme.typography.caption,
    color: theme.textMuted,
  };
}

/** Subject chip tone lookup for quest tags (from the active theme). */
export function useSubjectTone() {
  const theme = useAppTheme();
  return (subject: string): { fg: string; border: string; bg: string } => {
    switch (subject.toLowerCase()) {
      case 'math':
        return theme.math;
      case 'science':
        return theme.science;
      case 'english':
        return theme.english;
      default:
        return theme.general;
    }
  };
}
