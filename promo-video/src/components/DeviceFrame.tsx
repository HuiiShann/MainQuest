import React from 'react';
import { Img, OffthreadVideo, staticFile } from 'remotion';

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
  glowColor = 'rgba(56, 189, 248, 0.22)',
}) => {
  const height = Math.round(width * (932 / 430));
  const mediaSrc = staticFile(src);

  return (
    <div
      style={{
        width,
        height,
        transform: `translate(${translateX}px, ${translateY}px) perspective(1600px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
        transformStyle: 'preserve-3d',
        borderRadius: 48,
        padding: 12,
        background: 'linear-gradient(145deg, #2a2f3d 0%, #11141c 50%, #232834 100%)',
        boxShadow: `0 40px 100px rgba(0,0,0,0.75), 0 0 80px ${glowColor}, inset 0 1px 2px rgba(255,255,255,0.28)`,
        border: '1.5px solid rgba(255,255,255,0.16)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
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
          zIndex: 10,
          boxShadow: 'inset 0 0 4px rgba(255,255,255,0.12)',
        }}
      />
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
        ) : (
          <OffthreadVideo
            src={mediaSrc}
            startFrom={startFrom}
            playbackRate={playbackRate}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
      </div>
    </div>
  );
};
