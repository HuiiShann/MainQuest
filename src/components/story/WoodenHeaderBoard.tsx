/**
 * WoodenHeaderBoard — top-center pixel-art wooden title plaque backed by
 * assets/woodenBoard.png (2048x768). Trims the PNG's transparent outer margin
 * so the carved wood edges hug the container cleanly, keeps text inset inside
 * the 4 corner nails, and wraps long titles gracefully onto multiple lines.
 */

import React from 'react';
import { Image, StyleProp, Text, View, ViewStyle } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';
import { fonts } from '../../theme/hudTheme';

const WOODEN_BOARD_IMG = require('../../../assets/woodenBoard.png');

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
      <Image
        source={WOODEN_BOARD_IMG}
        resizeMode="stretch"
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: '-24%',
          bottom: '-28%',
          left: '-5%',
          right: '-5%',
          width: undefined,
          height: undefined,
        }}
      />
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
