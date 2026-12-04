import React, { useEffect, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts, readableInk } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';

/** Convert a #RGB/#RRGGBB hex token into an rgba() string with the given alpha. */
export function withAlpha(color: string, alpha: number): string {
  const c = color.trim();
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
  }
  return color;
}

/** Screen background: wrap every screen in this. */
export const HudScreen = ({ children }: { children: React.ReactNode }) => {
  const theme = useAppTheme();
  return (
    <LinearGradient colors={[theme.bgTop, theme.bgBottom]} style={{ flex: 1 }}>
      {children}
    </LinearGradient>
  );
};

/** Notched (corner-cut) polygon points with an optional inset. */
function notch(w: number, h: number, c: number, inset = 0): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  return `${x0 + c},${y0} ${x1 - c},${y0} ${x1},${y0 + c} ${x1},${y1 - c} ${x1 - c},${y1} ${x0 + c},${y1} ${x0},${y1 - c} ${x0},${y0 + c}`;
}

/** Notched (corner-cut) panel with double border + top bevel. */
export const Panel = ({
  children,
  style,
  padding = 14,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padding?: number;
}) => {
  const theme = useAppTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  return (
    // zIndex 0 makes the panel its own stacking context so the background Svg
    // (zIndex -1) stays behind children. Without it, on web the absolutely
    // positioned Svg paints over non-positioned children such as TextInput.
    <View onLayout={onLayout} style={[{ padding: padding + 2, zIndex: 0 }, style]}>
      {size.w > 0 && (
        // react-native-svg drops zIndex on web, so the wrapper View carries it.
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, zIndex: -1 }}>
          <Svg
            width={size.w}
            height={size.h}
          >
            <Polygon points={notch(size.w, size.h, 7, 1)} fill={theme.panel} fillOpacity={0.74} stroke={theme.border} strokeWidth={2} />
            <Polygon points={notch(size.w, size.h, 6, 3.5)} fill="none" stroke={theme.panelInner} strokeWidth={2} />
            <Path d={`M10 5 H${size.w - 10}`} stroke={theme.bevel} strokeWidth={3} />
          </Svg>
        </View>
      )}
      {children}
    </View>
  );
};

/** Recessed square slot for icons (46 default, 40 for stat tiles). */
export const Slot = ({
  children,
  size = 46,
  style,
}: {
  children?: React.ReactNode;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) => {
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: 7,
          backgroundColor: withAlpha(theme.slot, 0.72),
          borderWidth: 2,
          borderColor: theme.border,
          borderBottomWidth: 4,
          borderBottomColor: theme.slotEdge,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

/** Segmented progress bar (10px tall, tick every 9px). Fills once on mount. */
export const HudBar = ({ value, color, max }: { value: number; color: string; max?: number }) => {
  const theme = useAppTheme();
  const ratio = max && max > 0 ? value / max : value;
  const [w, setW] = useState(0);
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.max(0, Math.min(1, ratio)),
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [ratio, anim]);
  const inner = Math.max(0, w - 4);
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{
        height: 10,
        backgroundColor: theme.barTrack,
        borderWidth: 2,
        borderColor: theme.barBorder,
        borderRadius: 3,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          height: '100%',
          width: anim.interpolate({ inputRange: [0, 1], outputRange: [0, inner] }),
          backgroundColor: color,
        }}
      />
      {Array.from({ length: Math.floor(inner / 9) }).map((_, i) => (
        <View
          key={i}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 7 + i * 9, width: 2, backgroundColor: theme.barTrack }}
        />
      ))}
    </View>
  );
};

/** Subject / status chip. Pass a subject tone from the active theme. */
export const Chip = ({ label, tone }: { label: string; tone: { fg: string; border: string; bg: string } }) => (
  <View
    style={{
      borderWidth: 1,
      borderColor: tone.border,
      backgroundColor: tone.bg,
      borderRadius: 5,
      paddingHorizontal: 7,
      paddingVertical: 1,
    }}
  >
    <Text style={{ fontFamily: fonts.px, fontSize: 12, color: tone.fg }}>{label}</Text>
  </View>
);

/** Button variants by importance. Every variant gets a full 4-sided outline. */
export type HudButtonVariant = 'verify' | 'primary' | 'secondary' | 'gold' | 'danger' | 'enchanted';

/**
 * Chunky button with a single crisp 2px outline on all four sides — no extra
 * bottom edge/underlay. Pressing sinks the whole button 2px for feedback.
 * `inert` keeps the colors but drops press feedback (state readouts such as
 * revealed battle answers); `disabled` dims the button.
 */
export const HudButton = ({
  label,
  onPress,
  variant = 'verify',
  icon,
  style,
  labelStyle,
  disabled,
  inert,
  fill,
}: {
  label: string;
  onPress?: () => void;
  variant?: HudButtonVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  disabled?: boolean;
  inert?: boolean;
  /** Custom fill color (overrides the variant's background; label ink is picked for contrast). */
  fill?: string;
}) => {
  const theme = useAppTheme();
  const V: Record<HudButtonVariant, { bg: string; fg: string; border: string }> = {
    verify: { bg: theme.success, fg: theme.successInk, border: theme.successEdge },
    primary: { bg: theme.primary, fg: theme.primaryInk, border: theme.primaryEdge },
    secondary: { bg: theme.secondaryBg, fg: theme.text, border: theme.border },
    gold: { bg: theme.goldBg, fg: theme.goldText, border: theme.goldBorder },
    danger: { bg: theme.danger, fg: theme.dangerInk, border: theme.dangerEdge },
    enchanted: { bg: theme.enchanted, fg: theme.enchantedInk, border: theme.enchantedDeep },
  };
  const v = fill ? { bg: fill, fg: readableInk(fill), border: theme.border } : V[variant];
  const blocked = disabled || inert;
  return (
    <Pressable
      onPress={blocked ? undefined : onPress}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!blocked }}
      style={style}
    >
      {({ pressed }) => (
        <View
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderRadius: 8,
            backgroundColor: v.bg,
            borderWidth: 2,
            borderColor: v.border,
            transform: [{ translateY: pressed && !blocked ? 2 : 0 }],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: disabled && !inert ? 0.6 : 1,
          }}
        >
          {icon}
          {/* Wraps to a second line instead of shrinking: adjustsFontSizeToFit is iOS-only. */}
          <Text style={[{ fontFamily: fonts.px, fontSize: 14, textAlign: 'center', flexShrink: 1 }, { color: v.fg }, labelStyle]} numberOfLines={2}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
};

/** Bottom nav. items: [{ key, label, icon(color) }] */
export const HudNav = ({
  items,
  active,
  onChange,
}: {
  items: { key: string; label: string; icon: (c: string) => React.ReactNode }[];
  active: string;
  onChange: (k: string) => void;
}) => {
  const theme = useAppTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 2,
        backgroundColor: theme.navBg,
        borderTopWidth: 2,
        borderTopColor: theme.border,
        paddingHorizontal: 6,
        paddingTop: 6,
        paddingBottom: 14,
      }}
    >
      {items.map((it) => {
        const on = it.key === active;
        const c = on ? theme.navActiveFg : theme.textMuted;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            accessibilityRole="button"
            accessibilityLabel={it.label}
            style={{
              flex: 1,
              minHeight: 56,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              backgroundColor: on ? theme.navActiveBg : 'transparent',
              borderWidth: on ? 2 : 0,
              borderColor: theme.border,
            }}
          >
            {it.icon(c)}
            <Text style={[{ fontFamily: fonts.px, fontSize: 11 }, { color: c }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/** Recessed slot-style text input look (shared border/bg tokens). */
export const useInputSlotStyle = (): ViewStyle => {
  const theme = useAppTheme();
  return {
    backgroundColor: theme.slot,
    borderWidth: 2,
    borderColor: theme.border,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  };
};
