import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface KeynoteTitleProps {
  eyebrow?: string;
  headline: string;
  subline?: string;
  align?: 'left' | 'center';
  maxWidth?: number;
  accentColor?: string;
}

/**
 * Apple Keynote masked slide-up kinetic typography:
 * each text block reveals cleanly out of an overflow:hidden clip mask
 * (translateY 105% -> 0%) with crisp staggered spring physics.
 */
export const KeynoteTitle: React.FC<KeynoteTitleProps> = ({
  eyebrow,
  headline,
  subline,
  align = 'center',
  maxWidth = 960,
  accentColor = '#38BDF8',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const eyebrowSpring = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 135, mass: 0.8 },
  });
  const headlineSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 17, stiffness: 120, mass: 0.85 },
  });
  const sublineSpring = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 19, stiffness: 115, mass: 0.9 },
  });

  const eyebrowY = interpolate(eyebrowSpring, [0, 1], [110, 0]);
  const headlineY = interpolate(headlineSpring, [0, 1], [115, 0]);
  const sublineY = interpolate(sublineSpring, [0, 1], [110, 0]);

  return (
    <div
      style={{
        maxWidth,
        textAlign: align,
        display: 'flex',
        flexDirection: 'column',
        alignItems: align === 'center' ? 'center' : 'flex-start',
        gap: 14,
      }}
    >
      {eyebrow ? (
        <div style={{ overflow: 'hidden', padding: '2px 0' }}>
          <div
            style={{
              transform: `translateY(${eyebrowY}%)`,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: 3.2,
              textTransform: 'uppercase',
              color: accentColor,
              padding: '6px 16px',
              borderRadius: 999,
              backgroundColor: 'rgba(255,255,255,0.075)',
              border: '1px solid rgba(255,255,255,0.16)',
            }}
          >
            {eyebrow}
          </div>
        </div>
      ) : null}

      <div style={{ overflow: 'hidden', paddingBottom: 6 }}>
        <div
          style={{
            transform: `translateY(${headlineY}%)`,
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: align === 'center' ? 64 : 58,
            fontWeight: 900,
            lineHeight: 1.07,
            letterSpacing: -1.8,
            color: '#F8FAFC',
            textShadow: '0 12px 44px rgba(0,0,0,0.48)',
          }}
        >
          {headline}
        </div>
      </div>

      {subline ? (
        <div style={{ overflow: 'hidden', paddingBottom: 4 }}>
          <div
            style={{
              transform: `translateY(${sublineY}%)`,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
              fontSize: 24,
              fontWeight: 500,
              lineHeight: 1.4,
              color: '#CBD5E1',
              maxWidth: 740,
            }}
          >
            {subline}
          </div>
        </div>
      ) : null}
    </div>
  );
};

/**
 * Oversized monumental background typography rendered BEHIND the 3D phone (zIndex: 1)
 * with slow opposing parallax so the phone glides across it with true 3D depth.
 */
export const BackgroundKineticWord: React.FC<{
  word: string;
  color?: string;
  direction?: 'left' | 'right';
}> = ({ word, color = 'rgba(255, 255, 255, 0.045)', direction = 'left' }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const shiftX = interpolate(
    frame,
    [0, durationInFrames],
    direction === 'left' ? [90, -110] : [-90, 110],
  );
  const fade = interpolate(frame, [0, 16, durationInFrames - 12, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        pointerEvents: 'none',
        zIndex: 1,
        overflow: 'hidden',
        opacity: fade,
      }}
    >
      <div
        style={{
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: 310,
          fontWeight: 900,
          letterSpacing: -14,
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          color,
          WebkitTextStroke: '1.5px rgba(255, 255, 255, 0.055)',
          transform: `translateX(${shiftX}px)`,
          userSelect: 'none',
        }}
      >
        {word}
      </div>
    </div>
  );
};
