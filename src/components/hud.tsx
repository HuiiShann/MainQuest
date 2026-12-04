import React, { useEffect, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts } from '../theme/hudTheme';
import { useAppTheme } from '../theme/ThemeContext';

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
    <View onLayout={onLayout} style={[{ padding: padding + 2 }, style]}>
      {size.w > 0 && (
        <Svg
          width={size.w}
          height={size.h}
          style={{ position: 'absolute', left: 0, top: 0 }}
          pointerEvents="none"
        >
          <Polygon points={notch(size.w, size.h, 7, 1)} fill={theme.panel} stroke={theme.border} strokeWidth={2} />
          <Polygon points={notch(size.w, size.h, 6, 3.5)} fill="none" stroke={theme.panelInner} strokeWidth={2} />
          <Path d={`M10 5 H${size.w - 10}`} stroke={theme.bevel} strokeWidth={3} />
        </Svg>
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
          backgroundColor: theme.slot,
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
export type HudButtonVariant = 'verify' | 'primary' | 'secondary' | 'gold';

/**
 * Chunky button with a single crisp 2px outline on all four sides — no extra
 * bottom edge/underlay. Pressing sinks the whole button 2px for feedback.
 */
export const HudButton = ({
  label,
  onPress,
  variant = 'verify',
  icon,
  style,
  disabled,
}: {
  label: string;
  onPress?: () => void;
  variant?: HudButtonVariant;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) => {
  const theme = useAppTheme();
  const V: Record<HudButtonVariant, { bg: string; edge: string; fg: string; border?: string }> = {
    verify: { bg: theme.success, edge: theme.successEdge, fg: theme.successInk },
    primary: { bg: theme.primary, edge: theme.primaryEdge, fg: theme.primaryInk },
    secondary: { bg: theme.secondaryBg, edge: theme.secondaryEdge, fg: theme.text, border: theme.border },
    gold: { bg: theme.goldBg, edge: theme.goldEdge, fg: theme.goldText, border: theme.goldBorder },
  };
  const v = V[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={style}
    >
      {({ pressed }) => (
        <View
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 8,
            backgroundColor: v.bg,
            borderWidth: 2,
            borderColor: v.border,
            transform: [{ translateY: pressed ? 2 : 0 }],
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: disabled ? 0.6 : 1,
          }}
        >
          {icon}
          <Text
            style={[{ fontFamily: fonts.px, fontSize: 14 }, { color: v.fg }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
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
