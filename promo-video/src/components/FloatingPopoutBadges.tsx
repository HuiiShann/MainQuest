import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useCameraGlare } from './CinematicCameraStage';
import { PixelAnimatedIcon, PixelIconKey } from './PixelAnimatedIcons';

export interface FloatingCalloutSpec {
  icon: PixelIconKey;
  label: string;
  sublabel?: string;
  accentColor: string;
  /** Position relative to the phone wrapper center (in px) */
  x: number;
  y: number;
  /** Delay in seconds from scene start when badge pops out */
  delaySec: number;
}

interface FloatingPopoutBadgesProps {
  badges: FloatingCalloutSpec[];
}

/**
 * 3D "Pop-Out" Floating UI Callouts & 16x16 Animated Pixel Icons sitting
 * outside the phone bezel (zIndex: 10) with bouncy spring physics
 * (damping: 11, stiffness: 150), deep drop shadows, and live camera parallax.
 */
export const FloatingPopoutBadges: React.FC<FloatingPopoutBadgesProps> = ({ badges }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const { parallaxX, parallaxY } = useCameraGlare();

  if (!badges || badges.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 10,
      }}
    >
      {badges.map((badge, idx) => {
        const startFrame = Math.round(badge.delaySec * fps);
        const localFrame = frame - startFrame;
        if (localFrame < 0) return null;

        const pop = spring({
          frame: localFrame,
          fps,
          config: { damping: 11, stiffness: 150, mass: 0.85 },
        });

        const exitFade = interpolate(
          frame,
          [durationInFrames - 12, durationInFrames],
          [1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        );

        const floatY = Math.sin((localFrame + idx * 17) / 14) * 7;
        const floatRot = Math.cos((localFrame + idx * 11) / 18) * 1.8;
        const depthFactor = 0.75 + (idx % 2) * 0.45;

        const tx = badge.x + parallaxX * depthFactor;
        const ty =
          badge.y +
          interpolate(pop, [0, 1], [34, 0]) +
          floatY +
          parallaxY * depthFactor;
        const scale = interpolate(pop, [0, 1], [0.55, 1]);

        return (
          <div
            key={`${badge.label}-${idx}`}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              opacity: Math.min(1, pop * 1.3) * exitFade,
              transform: `translate(-50%, -50%) translate3d(${tx}px, ${ty}px, 60px) scale(${scale}) rotate(${floatRot}deg)`,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 18px',
              borderRadius: 18,
              background:
                'linear-gradient(135deg, rgba(15, 23, 42, 0.88) 0%, rgba(30, 41, 59, 0.78) 100%)',
              backdropFilter: 'blur(14px)',
              border: `1.5px solid ${badge.accentColor}99`,
              boxShadow: `0 22px 48px rgba(0, 0, 0, 0.65), 0 0 32px ${badge.accentColor}40, inset 0 1px 1px rgba(255,255,255,0.25)`,
              whiteSpace: 'nowrap',
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: `${badge.accentColor}24`,
                border: `1px solid ${badge.accentColor}66`,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <PixelAnimatedIcon name={badge.icon} size={26} animated />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                style={{
                  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                  fontSize: 17,
                  fontWeight: 800,
                  color: '#F8FAFC',
                  letterSpacing: 0.2,
                }}
              >
                {badge.label}
              </span>
              {badge.sublabel ? (
                <span
                  style={{
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: 12,
                    fontWeight: 600,
                    color: badge.accentColor,
                    letterSpacing: 0.8,
                    textTransform: 'uppercase',
                  }}
                >
                  {badge.sublabel}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
