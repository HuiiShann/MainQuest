import React from 'react';
import { interpolate, useVideoConfig } from 'remotion';
import { DeviceFrame } from './DeviceFrame';
import { getTrack, useFollowCam } from '../trackCamera';

interface FollowPhoneProps {
  src: string;
  width: number;
  playbackRate?: number;
  /** seconds into the clip where playback starts (matches DeviceFrame startFrom) */
  startFromSec?: number;
  rotateY?: number;
  glowColor?: string;
  accentColor?: string;
  minZoom?: number;
  maxZoom?: number;
  viewH?: number;
}

/**
 * Rock-steady phone with zero camera shake or zoom-pan dizziness.
 * Renders a soft luminous tap spotlight ring at the exact recorded tap coordinate
 * so the viewer's eye follows every button press effortlessly.
 */
export const FollowPhone: React.FC<FollowPhoneProps> = ({
  src,
  width,
  playbackRate = 1,
  startFromSec = 0,
  rotateY = 0,
  glowColor,
  accentColor = '#38BDF8',
}) => {
  const { fps } = useVideoConfig();
  const follow = useFollowCam(src, playbackRate, width, startFromSec);
  const tap = follow.tap;

  return (
    <div style={{ position: 'relative' }}>
      <DeviceFrame
        src={src}
        width={width}
        rotateY={rotateY}
        startFrom={Math.round(startFromSec * fps)}
        playbackRate={playbackRate}
        glowColor={glowColor}
      />

      {/* Soft tap spotlight ring synced to exact Playwright tap coordinates (no camera movement) */}
      {tap ? (
        <div
          style={{
            position: 'absolute',
            inset: 12,
            borderRadius: 38,
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: `${tap.nx * 100}%`,
              top: `${tap.ny * 100}%`,
              width: interpolate(tap.progress, [0, 1], [36, 116]),
              height: interpolate(tap.progress, [0, 1], [36, 116]),
              borderRadius: '50%',
              transform: 'translate(-50%, -50%)',
              border: `2.5px solid ${accentColor}`,
              background: `radial-gradient(circle, ${accentColor}34 0%, transparent 70%)`,
              boxShadow: `0 0 20px ${accentColor}80`,
              opacity: interpolate(tap.progress, [0, 0.2, 1], [0, 0.88, 0]),
            }}
          />
        </div>
      ) : null}
    </div>
  );
};

export const hasTrack = (src: string): boolean => getTrack(src) !== null;
