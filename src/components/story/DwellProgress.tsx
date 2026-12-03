/**
 * DwellProgress — 2-second circular/linear hold indicator shown on a map
 * checkpoint while the avatar stands on it. At 100% the checkpoint activates.
 */

import React from 'react';
import { View } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';

interface DwellProgressProps {
  /** 0..1 progress through the 2-second dwell. */
  progress: number;
  size?: number;
}

export function DwellProgress({ progress, size = 40 }: DwellProgressProps) {
  const blocks = 8;
  const filled = Math.round(progress * blocks);
  return (
    <View
      style={{
        position: 'absolute',
        top: -18,
        left: -(size * 0.5),
        flexDirection: 'row',
        zIndex: 30,
      }}
    >
      {Array.from({ length: blocks }, (_, i) => (
        <View
          key={i}
          style={{
            width: 5,
            height: 8,
            marginRight: 2,
            backgroundColor: i < filled ? C.goldActive : 'rgba(59,34,22,0.6)',
            borderWidth: 1,
            borderColor: C.umberOutline,
          }}
        />
      ))}
    </View>
  );
}
