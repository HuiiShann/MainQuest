import React from 'react';
import { Img, OffthreadVideo, Sequence, staticFile, useVideoConfig } from 'remotion';
import { useCameraGlare } from './CinematicCameraStage';

export interface JumpCutSpec {
  cutAtSceneSec: number;
  jumpToVideoSec: number;
}

interface DeviceFrameProps {
  src: string;
  isImage?: boolean;
  width?: number;
  rotateY?: number;
  rotateX?: number;
  scale?: number;
  translateX?: number;
  translateY?: number;
  startFrom?: number;
  playbackRate?: number;
  glowColor?: string;
  jumpCut?: JumpCutSpec;
}

export const DeviceFrame: React.FC<DeviceFrameProps> = ({
  src,
  isImage = false,
  width = 390,
  rotateY = 0,
  rotateX = 0,
  scale = 1,
  translateX = 0,
  translateY = 0,
  startFrom = 0,
  playbackRate = 1,
  glowColor = 'rgba(56, 189, 248, 0.28)',
  jumpCut,
}) => {
  const { fps } = useVideoConfig();
  const height = Math.round(width * (932 / 430));
  const mediaSrc = staticFile(src);
  const { glareShift } = useCameraGlare();
  const cutFrame = jumpCut ? Math.round(jumpCut.cutAtSceneSec * fps) : 0;
  const jumpFromFrame = jumpCut ? Math.round(jumpCut.jumpToVideoSec * 30) : 0;

  // Dynamic diagonal glass specular glare responds to BOTH local phone rotation/pan & parent CinematicCameraStage
  const combinedShift = glareShift + rotateY / 22 + translateX / 360;
  const glarePosPct = 50 + combinedShift * 65;

  return (
    <div
      style={{
        width,
        height,
        transform: `translate(${translateX}px, ${translateY}px) perspective(1200px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
        transformStyle: 'preserve-3d',
        borderRadius: 48,
        padding: 12,
        background: 'linear-gradient(145deg, #333a4c 0%, #111520 50%, #262d3d 100%)',
        boxShadow: `0 44px 110px rgba(0,0,0,0.78), 0 0 84px ${glowColor}, inset 0 1.5px 2px rgba(255,255,255,0.34)`,
        border: '1.5px solid rgba(255,255,255,0.20)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Dynamic Island */}
      <div
        style={{
          position: 'absolute',
          top: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 96,
          height: 24,
          borderRadius: 14,
          backgroundColor: '#050608',
          zIndex: 12,
          boxShadow: 'inset 0 0 4px rgba(255,255,255,0.14)',
        }}
      />

      {/* Phone Screen */}
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: 38,
          overflow: 'hidden',
          backgroundColor: '#0B1020',
          position: 'relative',
        }}
      >
        {isImage ? (
          <Img
            src={mediaSrc}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : jumpCut && cutFrame > 0 ? (
          <>
            <Sequence from={0} durationInFrames={cutFrame}>
              <OffthreadVideo
                src={mediaSrc}
                startFrom={startFrom}
                playbackRate={playbackRate}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </Sequence>
            <Sequence from={cutFrame}>
              <OffthreadVideo
                src={mediaSrc}
                startFrom={jumpFromFrame}
                playbackRate={playbackRate}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </Sequence>
          </>
        ) : (
          <OffthreadVideo
            src={mediaSrc}
            startFrom={startFrom}
            playbackRate={playbackRate}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}

        {/* Dynamic Diagonal Glass Specular Glare Overlay */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 11,
            background: `linear-gradient(122deg,
              rgba(255,255,255,0) ${Math.max(0, glarePosPct - 32)}%,
              rgba(255,255,255,0.06) ${Math.max(0, glarePosPct - 12)}%,
              rgba(255,255,255,0.17) ${glarePosPct}%,
              rgba(255,255,255,0.05) ${Math.min(100, glarePosPct + 10)}%,
              rgba(255,255,255,0) ${Math.min(100, glarePosPct + 28)}%
            )`,
            mixBlendMode: 'screen',
          }}
        />
        {/* Subtle top rim glass sheen */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 38,
            pointerEvents: 'none',
            zIndex: 11,
            boxShadow: 'inset 0 1px 12px rgba(255,255,255,0.10)',
          }}
        />
      </div>
    </div>
  );
};
