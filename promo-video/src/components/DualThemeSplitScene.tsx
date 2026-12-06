import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface DualThemeSplitSceneProps {
  blueClipSrc: string;
  pinkClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  playbackRate?: number;
  floatingBadges?: FloatingCalloutSpec[];
}

export const DualThemeSplitScene: React.FC<DualThemeSplitSceneProps> = ({
  blueClipSrc,
  pinkClipSrc,
  cameraMotion,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  playbackRate = 1.85,
  floatingBadges = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 108 },
  });

  const leftX = interpolate(enter, [0, 1], [-80, 0]);
  const rightX = interpolate(enter, [0, 1], [80, 0]);

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(56, 189, 248, 0.34)"
        secondaryColor="rgba(244, 114, 182, 0.34)"
        baseTop="#0D1936"
        baseBottom="#1B102E"
      />
      <BackgroundKineticWord word={backgroundWord} direction="right" />

      <AbsoluteFill
        style={{
          padding: '36px 72px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 4,
        }}
      >
        <div style={{ zIndex: 6 }}>
          <KeynoteTitle
            eyebrow={eyebrow}
            headline={headline}
            subline={subline}
            align="center"
            maxWidth={1160}
            accentColor="#A78BFA"
          />
        </div>

        <div style={{ width: '100%', flex: 1, position: 'relative', zIndex: 5 }}>
          <CinematicCameraStage preset={cameraMotion} whipDirection="right">
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 84,
                position: 'relative',
              }}
            >
              {/* Blue Theme Phone + Official Blue Logo */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 28,
                  transform: `translateX(${leftX}px)`,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 138,
                      height: 138,
                      borderRadius: 30,
                      padding: 12,
                      background: 'rgba(15, 23, 42, 0.92)',
                      border: '2px solid rgba(56, 189, 248, 0.62)',
                      boxShadow: '0 18px 48px rgba(56, 189, 248, 0.35)',
                    }}
                  >
                    <Img
                      src={staticFile('logo-blue.png')}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <span
                    style={{
                      fontFamily: 'Inter, -apple-system, sans-serif',
                      fontSize: 16,
                      fontWeight: 800,
                      letterSpacing: 2.6,
                      color: '#38BDF8',
                    }}
                  >
                    DEEP BLUE
                  </span>
                </div>

                <DeviceFrame
                  src={blueClipSrc}
                  width={340}
                  rotateY={9}
                  rotateX={1.5}
                  playbackRate={playbackRate}
                  glowColor="rgba(56, 189, 248, 0.36)"
                />
              </div>

              {/* Pink Theme Phone + Official Pink Logo */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 28,
                  transform: `translateX(${rightX}px)`,
                }}
              >
                <DeviceFrame
                  src={pinkClipSrc}
                  width={340}
                  rotateY={-9}
                  rotateX={1.5}
                  playbackRate={playbackRate}
                  glowColor="rgba(244, 114, 182, 0.36)"
                />

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 138,
                      height: 138,
                      borderRadius: 30,
                      padding: 12,
                      background: 'rgba(48, 20, 46, 0.92)',
                      border: '2px solid rgba(244, 114, 182, 0.62)',
                      boxShadow: '0 18px 48px rgba(244, 114, 182, 0.35)',
                    }}
                  >
                    <Img
                      src={staticFile('logo-pink.png')}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <span
                    style={{
                      fontFamily: 'Inter, -apple-system, sans-serif',
                      fontSize: 16,
                      fontWeight: 800,
                      letterSpacing: 2.6,
                      color: '#F472B6',
                    }}
                  >
                    PIXEL PINK
                  </span>
                </div>
              </div>

              <FloatingPopoutBadges badges={floatingBadges} />
            </div>
          </CinematicCameraStage>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
