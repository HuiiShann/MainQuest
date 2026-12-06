import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

interface DynamicBackdropProps {
  primaryColor?: string;
  secondaryColor?: string;
  baseTop?: string;
  baseBottom?: string;
}

/**
 * Rich animated Apple-Keynote-grade backdrop (never flat pure black):
 * deep midnight-indigo gradient canvas, 3 drifting aurora light orbs,
 * subtle animated dot/pixel matrix, and a gentle diagonal sheen sweep.
 */
export const DynamicBackdrop: React.FC<DynamicBackdropProps> = ({
  primaryColor = 'rgba(56, 189, 248, 0.30)',
  secondaryColor = 'rgba(244, 114, 182, 0.26)',
  baseTop = '#0F172A',
  baseBottom = '#0A0F1F',
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const driftA = Math.sin(frame / 28) * 55;
  const driftB = Math.cos(frame / 34) * 48;
  const driftC = Math.sin(frame / 22 + 1.2) * 40;
  const sheenX = interpolate(frame, [0, durationInFrames], [-600, 2200]);
  const gridOffsetY = (frame * 0.45) % 48;

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(135deg, ${baseTop} 0%, #111936 48%, ${baseBottom} 100%)`,
        overflow: 'hidden',
      }}
    >
      {/* Subtle drifting architectural dot grid */}
      <div
        style={{
          position: 'absolute',
          inset: -48,
          backgroundImage:
            'radial-gradient(rgba(148, 163, 184, 0.16) 1.5px, transparent 1.5px)',
          backgroundSize: '48px 48px',
          transform: `translateY(${gridOffsetY}px)`,
          opacity: 0.48,
        }}
      />

      {/* Aurora Orb 1 (Primary) */}
      <div
        style={{
          position: 'absolute',
          width: 920,
          height: 920,
          borderRadius: '50%',
          left: -140 + driftA,
          top: -200 + driftB * 0.6,
          background: `radial-gradient(circle, ${primaryColor} 0%, rgba(15, 23, 42, 0) 66%)`,
          filter: 'blur(34px)',
        }}
      />

      {/* Aurora Orb 2 (Secondary) */}
      <div
        style={{
          position: 'absolute',
          width: 880,
          height: 880,
          borderRadius: '50%',
          right: -120 - driftB,
          bottom: -220 + driftC,
          background: `radial-gradient(circle, ${secondaryColor} 0%, rgba(15, 23, 42, 0) 68%)`,
          filter: 'blur(36px)',
        }}
      />

      {/* Aurora Orb 3 (Warm Center Lift) */}
      <div
        style={{
          position: 'absolute',
          width: 720,
          height: 720,
          borderRadius: '50%',
          left: '34%',
          top: '20%',
          transform: `translate(${driftC}px, ${-driftA * 0.5}px)`,
          background:
            'radial-gradient(circle, rgba(99, 102, 241, 0.18) 0%, rgba(15, 23, 42, 0) 70%)',
          filter: 'blur(42px)',
        }}
      />

      {/* Subtle diagonal glass light sheen */}
      <div
        style={{
          position: 'absolute',
          top: -200,
          left: sheenX,
          width: 340,
          height: 1500,
          transform: 'rotate(22deg)',
          background:
            'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.045) 50%, rgba(255,255,255,0) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
