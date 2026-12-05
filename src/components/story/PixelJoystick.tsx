/**
 * PixelJoystick — true analog virtual joystick (bottom-right of maps).
 * PanResponder tracks touch start/move/release; the thumb knob follows the
 * finger clamped to the outer radius, and a normalized (dx, dy) vector in
 * [-1, 1] plus magnitude [0, 1] (with a small center deadzone) is reported
 * continuously so avatar speed scales smoothly with deflection. Knob snaps
 * back to center on release.
 */

import React, { useMemo, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { FantasyMapColors as C } from '../../theme/storyMapTheme';

export interface JoystickVector {
  dx: number; // -1..1 normalized deflection
  dy: number; // -1..1
  /** 0..1 deflection magnitude after deadzone, for speed scaling. */
  magnitude: number;
}

interface PixelJoystickProps {
  /** Called continuously while the thumb is deflected. */
  onMove: (v: JoystickVector) => void;
  /** Called once on release/cancel — avatar stops, dwell resets. */
  onStop: () => void;
  size?: number;
}

const nowMs = () => Date.now();

/** Deflection below this magnitude reads as centered (no drift). */
const DEADZONE = 0.12;

export function PixelJoystick({ onMove, onStop, size = 108 }: PixelJoystickProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  // Radius computed from prop (constant per instance).
  const max = size / 2;

  const panResponder = useMemo(() => {
    // Per-instance mutable state lives inside the memoized factory so no
    // refs are read during render (react-hooks compliant).
    const state = { moved: false, lastEvent: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Refuse to be stolen while the thumb is actively moving, but give the
      // responder up once it has gone quiet: if the release was swallowed (e.g. a
      // study scroll opened while the stick was held) a stale grant would
      // otherwise block every later touch on the joystick.
      onPanResponderTerminationRequest: () => nowMs() - state.lastEvent > 400,
      onPanResponderGrant: () => {
        state.moved = false;
        state.lastEvent = nowMs();
      },
      onPanResponderMove: (_evt, gesture) => {
        state.lastEvent = nowMs();
        // dx/dy are relative to grant origin, so holding the finger perfectly
        // still keeps reporting the SAME deflection — the movement loop in the
        // screen keeps integrating it every frame until release.
        let dx = gesture.dx;
        let dy = gesture.dy;
        // Clamp the knob inside the outer radius.
        const dist = Math.hypot(dx, dy);
        if (dist > max) {
          dx = (dx / dist) * max;
          dy = (dy / dist) * max;
        }
        setKnob({ x: dx, y: dy });
        // Normalized deflection with deadzone.
        let nx = dx / max;
        let ny = dy / max;
        let magnitude = Math.hypot(nx, ny);
        if (magnitude < DEADZONE) {
          nx = 0;
          ny = 0;
          magnitude = 0;
        } else if (magnitude > 1) {
          nx /= magnitude;
          ny /= magnitude;
          magnitude = 1;
        }
        state.moved = magnitude > 0;
        onMove({ dx: nx, dy: ny, magnitude });
      },
      onPanResponderRelease: () => {
        setKnob({ x: 0, y: 0 }); // snap back to center
        if (state.moved) onStop();
        
      },
      onPanResponderTerminate: () => {
        // Touch cancelled (e.g. parent gesture) — treat as release.
        setKnob({ x: 0, y: 0 });
        if (state.moved) onStop();
      },
    });
  }, [max, onMove, onStop]);

  const knobSize = size * 0.4;

  return (
    <View
      {...panResponder.panHandlers}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: 'rgba(59,34,22,0.85)',
        borderWidth: 3,
        borderColor: C.timberDeep,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* direction hints */}
      <View style={{ position: 'absolute', top: size * 0.09 }}>
        <View style={{ width: 12, height: 4, backgroundColor: C.timberDeep }} />
      </View>
      <View style={{ position: 'absolute', bottom: size * 0.09 }}>
        <View style={{ width: 12, height: 4, backgroundColor: C.timberDeep }} />
      </View>
      <View style={{ position: 'absolute', left: size * 0.09 }}>
        <View style={{ width: 4, height: 12, backgroundColor: C.timberDeep }} />
      </View>
      <View style={{ position: 'absolute', right: size * 0.09 }}>
        <View style={{ width: 4, height: 12, backgroundColor: C.timberDeep }} />
      </View>
      {/* analog thumb knob */}
      <View
        style={{
          position: 'absolute',
          width: knobSize,
          height: knobSize,
          borderRadius: knobSize / 2,
          backgroundColor: C.goldActive,
          borderWidth: 3,
          borderColor: C.umberOutline,
          transform: [{ translateX: knob.x }, { translateY: knob.y }],
        }}
      />
    </View>
  );
}
