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

  const enter = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 110, mass: 0.9 },
  });

  const translateY = interpolate(enter, [0, 1], [32, 0]);
  const opacity = interpolate(enter, [0, 1], [0, 1]);

  return (
    <div
      style={{
        maxWidth,
        textAlign: align,
        opacity,
        transform: `translateY(${translateY}px)`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: align === 'center' ? 'center' : 'flex-start',
        gap: 14,
      }}
    >
      {eyebrow ? (
        <div
          style={{
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: 3.2,
            textTransform: 'uppercase',
            color: accentColor,
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          {eyebrow}
        </div>
      ) : null}
      <div
        style={{
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: align === 'center' ? 64 : 56,
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: -1.6,
          color: '#F8FAFC',
          textShadow: '0 10px 40px rgba(0,0,0,0.45)',
        }}
      >
        {headline}
      </div>
      {subline ? (
        <div
          style={{
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 24,
            fontWeight: 500,
            lineHeight: 1.4,
            color: '#94A3B8',
            maxWidth: 720,
          }}
        >
          {subline}
        </div>
      ) : null}
    </div>
  );
};
