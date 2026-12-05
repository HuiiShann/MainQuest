/**
 * Story map wooden boards & speech bubbles backed by pixel-art PNG assets:
 * - WoodenHeaderBoard: top-center title plaque (`woodenBoard.png`) with wrapping.
 * - CheckpointWoodenSign: standable chapter/subchapter sign (`woodenBoard.png`)
 *   with smooth 2-second dwell darkening indicator.
 * - CheckpointSpeechBubble: chapter/subchapter description pill that picks
 *   `short_speech_bubble.png` for short labels and `long_speech_bubble.png`
 *   (with multi-line text wrapping) for longer descriptions.
 */

import React from 'react';
import { Image, ImageSourcePropType, StyleProp, Text, View, ViewStyle } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import { fonts } from '../../theme/hudTheme';

const WOODEN_BOARD_IMG = require('../../../assets/background/woodenBoard.png');
const SHORT_BUBBLE_IMG = require('../../../assets/background/short_speech_bubble.png');
const LONG_BUBBLE_IMG = require('../../../assets/background/long_speech_bubble.png');

/** Max character count that fits cleanly on one line inside short_speech_bubble.png. */
const SHORT_BUBBLE_MAX_CHARS = 13;

export function WoodenHeaderBoard({
  title,
  subtitle,
  titleSize = 15,
  letterSpacing = 0.5,
  minHeight = 58,
  style,
}: {
  title: string;
  subtitle?: string;
  titleSize?: number;
  letterSpacing?: number;
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          flex: 1,
          minHeight,
          paddingVertical: 11,
          paddingHorizontal: 28,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {/* On web an Image with no explicit size renders at the PNG's full
          pixel size, so the frame View sets the box and the image fills it. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '-24%',
          bottom: '-28%',
          left: '-5%',
          right: '-5%',
        }}
      >
        <Image source={WOODEN_BOARD_IMG} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />
      </View>
      <Text
        style={{
          fontFamily: fonts.px,
          fontSize: titleSize,
          fontWeight: '700',
          color: C.signText,
          letterSpacing,
          textAlign: 'center',
          lineHeight: Math.round(titleSize * 1.25),
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            fontFamily: fonts.px,
            fontSize: 10,
            color: C.umberOutline,
            textAlign: 'center',
            marginTop: 2,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Standable chapter / sub-chapter sign backed by `woodenBoard.png`.
 * Keeps all words comfortably inside the wooden plank between the 4 corner bolts
 * and smoothly darkens during the 2-second stand-to-enter dwell.
 */
export function CheckpointWoodenSign({
  label,
  darken = 0,
  minWidth = 104,
  badge,
  badgeSize = 16,
}: {
  label: string;
  /** 0..0.82 dwell darkening opacity while the avatar stands on this checkpoint. */
  darken?: number;
  minWidth?: number;
  /** Optional PNG badge (e.g. crown) drawn after the label text. */
  badge?: ImageSourcePropType;
  /** Square size of the `badge` asset in px. */
  badgeSize?: number;
}) {
  return (
    <View
      style={{
        minWidth,
        maxWidth: 146,
        minHeight: 38,
        paddingVertical: 7,
        paddingHorizontal: 22,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* On web an Image with no explicit size renders at the PNG's full
          pixel size, so the frame View sets the box and the image fills it. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '-24%',
          bottom: '-28%',
          left: '-5%',
          right: '-5%',
        }}
      >
        <Image source={WOODEN_BOARD_IMG} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />
      </View>
      <Text
        style={{
          fontFamily: fonts.px,
          fontSize: 12,
          fontWeight: '700',
          color: C.signText,
          textAlign: 'center',
          lineHeight: 15,
        }}
      >
        {label}
      </Text>
      {badge ? (
        <Image
          source={badge}
          resizeMode="contain"
          pointerEvents="none"
          style={{ width: badgeSize, height: badgeSize, marginLeft: 4 }}
        />
      ) : null}
      {darken > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 2,
            bottom: 2,
            left: 2,
            right: 2,
            borderRadius: 4,
            backgroundColor: C.umberOutline,
            opacity: darken,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Chapter / sub-chapter description bubble:
 * - Short labels (<= 13 chars) use `short_speech_bubble.png`.
 * - Longer descriptions automatically switch to `long_speech_bubble.png` and
 *   wrap onto multiple lines cleanly inside the cream bubble interior above the tail.
 */
export function CheckpointSpeechBubble({
  text,
}: {
  text: string;
}) {
  const clean = text.trim();
  if (!clean) return null;

  const isLong = clean.length > SHORT_BUBBLE_MAX_CHARS;
  const bubbleImg = isLong ? LONG_BUBBLE_IMG : SHORT_BUBBLE_IMG;
  const width = isLong ? 168 : 116;

  return (
    <View
      pointerEvents="none"
      style={{
        width,
        minHeight: isLong ? 44 : 42,
        paddingTop: 8,
        paddingBottom: isLong ? 16 : 15,
        paddingHorizontal: isLong ? 14 : 15,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* On web an Image with no explicit size renders at the PNG's full
          pixel size, so the frame View sets the box and the image fills it. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
        }}
      >
        <Image source={bubbleImg} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />
      </View>
      <Text
        style={{
          fontFamily: fonts.px,
          fontSize: 10,
          fontWeight: '700',
          color: C.signText,
          textAlign: 'center',
          lineHeight: 13,
        }}
      >
        {clean}
      </Text>
    </View>
  );
}
