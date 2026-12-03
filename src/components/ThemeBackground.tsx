import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Dimensions, View, ViewStyle } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';

/** Full-cover absolute fill (RN 0.88 dropped StyleSheet.absoluteFillObject). */
const FILL: ViewStyle = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };

/** Deep-blue theme: shallow, low-opacity Starry-Night-style drifting sky. */
const STAR_DENSITY = 60;
const STAR_COLOR = '#8FB7E8';
const STAR_GLOW = '#FFE184D';

/** Pink theme: falling sakura petals. */
const PETAL_COUNT = 26;
const PETAL_COLOR = '#F5A8C0';
const PETAL_DEEP = '#ED7FA6';

/**
 * Stable Animated.Value created once per mount. useState (not useRef) so
 * reading `.current`-style access during render stays react-hooks/refs-clean.
 */
function useAnimatedValue(initial: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initial));
  return value;
}

/** Deterministic pseudo-random so layout stays stable across renders. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Star {
  x: number; // 0..1 across width
  y: number; // 0..1 across height
  size: number;
  glow: boolean;
}

/** Scattered tiny stars + a few glowing star orbs — the Starry Night sky. */
function StarrySkyLayer() {
  const stars = useMemo<Star[]>(() => {
    const rand = seededRandom(20261203);
    return Array.from({ length: STAR_DENSITY }, () => ({
      x: rand(),
      y: rand(),
      size: rand() > 0.85 ? 4 : 2,
      glow: rand() > 0.9,
    }));
  }, []);

  // Gentle whole-layer drift + subtle scale so the slow pan never reveals an
  // edge (layer is oversized 124%) — loops via smooth reversal, no jump-cuts.
  const driftX = useAnimatedValue(0);
  const driftY = useAnimatedValue(0);
  const scale = useAnimatedValue(1);
  const twinkle = useAnimatedValue(0);

  useEffect(() => {
    const master = Animated.parallel([
      Animated.loop(
        Animated.sequence([
          Animated.timing(driftX, { toValue: -30, duration: 19000, useNativeDriver: true }),
          Animated.timing(driftX, { toValue: 30, duration: 38000, useNativeDriver: true }),
          Animated.timing(driftX, { toValue: 0, duration: 19000, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(driftY, { toValue: 22, duration: 26000, useNativeDriver: true }),
          Animated.timing(driftY, { toValue: -22, duration: 52000, useNativeDriver: true }),
          Animated.timing(driftY, { toValue: 0, duration: 26000, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.05, duration: 34000, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 34000, useNativeDriver: true }),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(twinkle, { toValue: 1, duration: 1800, useNativeDriver: true }),
          Animated.timing(twinkle, { toValue: 0, duration: 1800, useNativeDriver: true }),
        ]),
      ),
    ]);
    master.start();
    return () => master.stop();
  }, [driftX, driftY, scale, twinkle]);

  const { width, height } = Dimensions.get('window');
  const layerWidth = width * 1.24;
  const layerHeight = height * 1.24;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        FILL,
        {
          opacity: 0.15,
          transform: [{ translateX: driftX }, { translateY: driftY }, { scale }],
        },
      ]}
    >
      {/* Oversized fill so drift/scale never exposes an edge. */}
      <View style={{ position: 'absolute', left: -width * 0.12, top: -height * 0.12, width: layerWidth, height: layerHeight }}>
        {stars.map((star, i) => (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: star.x * layerWidth,
              top: star.y * layerHeight,
              width: star.size,
              height: star.size,
              backgroundColor: star.glow ? STAR_GLOW : STAR_COLOR,
              opacity: twinkle.interpolate({
                inputRange: [0, 1],
                outputRange: star.glow ? [0.5, 0.95] : [0.25, 0.7],
              }),
            }}
          />
        ))}
        {/* Two swirling star orbs with soft halos (painterly accents). */}
        <Animated.View
          style={{
            position: 'absolute',
            left: width * 0.68,
            top: height * 0.18,
            width: 14,
            height: 14,
            backgroundColor: STAR_GLOW,
            opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.8] }),
          }}
        />
        <Animated.View
          style={{
            position: 'absolute',
            left: width * 0.71,
            top: height * 0.21,
            width: 22,
            height: 22,
            borderWidth: 3,
            borderColor: '#B8D4F5',
            opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.4] }),
          }}
        />
        <Animated.View
          style={{
            position: 'absolute',
            left: width * 0.16,
            top: height * 0.52,
            width: 10,
            height: 10,
            backgroundColor: STAR_GLOW,
            opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.7] }),
          }}
        />
      </View>
    </Animated.View>
  );
}

interface PetalSpec {
  x: number; // 0..1 across width
  delay: number; // ms offset before the fall loop starts
  duration: number; // ms for one full fall
  size: number;
  deep: boolean;
  swayAmplitude: number; // px horizontal sway
  swayDuration: number; // ms for one sway cycle
  opacity: number;
}

/** Soft pixel-cluster sakura blossom: center square + four petal arms. */
function SakuraPetal({ size, color, sway }: { size: number; color: string; sway: Animated.Value }) {
  const arm = Math.max(3, Math.round(size * 0.55));
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateX: sway }] }}>
      <View style={{ position: 'absolute', left: size / 2 - arm / 2, top: size / 2 - arm / 2, width: arm, height: arm, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: 0, top: 0, width: arm, height: arm, backgroundColor: color, opacity: 0.85 }} />
      <View style={{ position: 'absolute', right: 0, top: 0, width: arm, height: arm, backgroundColor: color, opacity: 0.85 }} />
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: arm, height: arm, backgroundColor: color, opacity: 0.85 }} />
      <View style={{ position: 'absolute', right: 0, bottom: 0, width: arm, height: arm, backgroundColor: color, opacity: 0.85 }} />
    </Animated.View>
  );
}

/** Falling sakura petals for the pink theme — seamless downward loop. */
function SakuraLayer() {
  const specs = useMemo<PetalSpec[]>(() => {
    const rand = seededRandom(12252026);
    return Array.from({ length: PETAL_COUNT }, (_, i) => ({
      x: rand(),
      delay: rand() * 12000,
      duration: 9000 + rand() * 9000,
      size: 8 + Math.round(rand() * 8),
      deep: rand() > 0.5,
      swayAmplitude: 12 + rand() * 22,
      swayDuration: 1600 + rand() * 1800,
      opacity: 0.5 + (i % 3) * 0.15,
    }));
  }, []);

  // One Animated.Value per petal: fall offset + horizontal sway. useState
  // holds the stable array; values are only animated inside the effect.
  const [fallValues] = useState(() => specs.map(() => new Animated.Value(-40)));
  const [swayValues] = useState(() => specs.map(() => new Animated.Value(0)));

  useEffect(() => {
    const master = Animated.parallel(
      specs.map((spec, i) =>
        Animated.parallel([
          Animated.loop(
            Animated.sequence([
              Animated.delay(spec.delay),
              // Fall well past the screen bottom so the loop reset is invisible.
              Animated.timing(fallValues[i], { toValue: 900, duration: spec.duration, isInteraction: false, useNativeDriver: true }),
              Animated.timing(fallValues[i], { toValue: -40, duration: 0, useNativeDriver: true }),
            ]),
          ),
          Animated.loop(
            Animated.sequence([
              Animated.timing(swayValues[i], { toValue: spec.swayAmplitude, duration: spec.swayDuration, useNativeDriver: true }),
              Animated.timing(swayValues[i], { toValue: -spec.swayAmplitude, duration: spec.swayDuration, useNativeDriver: true }),
            ]),
          ),
        ]),
      ),
    );
    master.start();
    return () => master.stop();
  }, [specs, fallValues, swayValues]);

  const { width } = Dimensions.get('window');

  return (
    <View pointerEvents="none" style={[FILL, { backgroundColor: 'transparent' }]}>
      {specs.map((spec, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: spec.x * width,
            top: 0,
            opacity: spec.opacity,
            transform: [{ translateY: fallValues[i] }],
          }}
        >
          <SakuraPetal size={spec.size} color={spec.deep ? PETAL_DEEP : PETAL_COLOR} sway={swayValues[i]} />
        </Animated.View>
      ))}
    </View>
  );
}

/**
 * Theme-aware animated background layer. Non-interactive
 * (`pointerEvents="none"`, absolutely positioned behind app content):
 * a shallow low-opacity drifting starry sky on the deep-blue theme, or
 * continuously falling sakura petals on the pink theme.
 */
export function ThemeBackground() {
  const theme = useAppTheme();
  return theme.name === 'pixel_pink' ? <SakuraLayer /> : <StarrySkyLayer />;
}
