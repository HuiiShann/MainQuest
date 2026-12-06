import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { KeynoteTitle } from './KeynoteTitle';

const PIXEL_BADGES = [
  { label: 'QUESTS', color: '#38BDF8', x: -420, y: -180, delay: 4 },
  { label: 'FOCUS', color: '#A78BFA', x: 420, y: -170, delay: 8 },
  { label: 'COINS', color: '#FBBF24', x: -460, y: 120, delay: 12 },
  { label: 'STORY', color: '#34D399', x: 460, y: 130, delay: 16 },
  { label: 'STREAK', color: '#FB7185', x: 0, y: -250, delay: 20 },
];

export const PixelLogoIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoScale = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  const fadeOut = interpolate(frame, [205, 240], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 45%, #162038 0%, #070A12 70%)',
        justifyContent: 'center',
        alignItems: 'center',
        opacity: fadeOut,
      }}
    >
      {PIXEL_BADGES.map((b) => {
        const pop = spring({
          frame: Math.max(0, frame - b.delay),
          fps,
          config: { damping: 14, stiffness: 140 },
        });
        const floatY = Math.sin((frame + b.delay * 3) / 16) * 8;
        return (
          <div
            key={b.label}
            style={{
              position: 'absolute',
              transform: `translate(${b.x * pop}px, ${b.y * pop + floatY}px) scale(${pop})`,
              padding: '10px 18px',
              borderRadius: 12,
              backgroundColor: 'rgba(15, 23, 42, 0.85)',
              border: `2px solid ${b.color}`,
              boxShadow: `0 0 28px ${b.color}44`,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div style={{ width: 12, height: 12, backgroundColor: b.color, borderRadius: 2 }} />
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: 2,
                color: '#F8FAFC',
              }}
            >
              {b.label}
            </span>
          </div>
        );
      })}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 28,
          transform: `scale(${interpolate(logoScale, [0, 1], [0.85, 1])})`,
        }}
      >
        <div
          style={{
            padding: '18px 38px',
            borderRadius: 24,
            background: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
            border: '2px solid rgba(56, 189, 248, 0.5)',
            boxShadow: '0 24px 70px rgba(56, 189, 248, 0.25)',
          }}
        >
          <span
            style={{
              fontFamily: 'Inter, -apple-system, sans-serif',
              fontSize: 72,
              fontWeight: 900,
              letterSpacing: -2,
              background: 'linear-gradient(90deg, #38BDF8 0%, #A78BFA 50%, #FBBF24 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            MainQuest
          </span>
        </div>
        <KeynoteTitle
          headline="Turn Homework Into Playtime."
          subline="An AI-powered anti-gaming-addiction companion for students and guardians."
          maxWidth={880}
        />
      </div>
    </AbsoluteFill>
  );
};
