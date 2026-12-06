import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface DualPhoneSyncSceneProps {
  leftClipSrc: string;
  rightClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  leftLabel: string;
  rightLabel: string;
  leftColor: string;
  rightColor: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  centerBadge?: string;
  playbackRate?: number;
  stepPills?: string[];
  floatingBadges?: FloatingCalloutSpec[];
}

export const DualPhoneSyncScene: React.FC<DualPhoneSyncSceneProps> = ({
  leftClipSrc,
  rightClipSrc,
  cameraMotion,
  backgroundWord,
  leftLabel,
  rightLabel,
  leftColor,
  rightColor,
  eyebrow,
  headline,
  subline,
  accentColor,
  centerBadge,
  playbackRate = 1,
  stepPills = [],
  floatingBadges = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 108 } });
  const leftX = interpolate(enter, [0, 1], [-80, 0]);
  const rightX = interpolate(enter, [0, 1], [80, 0]);
  const pulse = 0.85 + Math.sin(frame / 7) * 0.15;

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor={`${leftColor}42`}
        secondaryColor={`${rightColor}3C`}
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord word={backgroundWord} direction="left" />

      <AbsoluteFill
        style={{
          padding: '34px 80px 28px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 4,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, zIndex: 6 }}>
          <KeynoteTitle
            eyebrow={eyebrow}
            headline={headline}
            subline={subline}
            align="center"
            maxWidth={1260}
            accentColor={accentColor}
          />
          {stepPills.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
              {stepPills.map((pill, idx) => {
                const chipIn = spring({
                  frame: Math.max(0, frame - 8 - idx * 5),
                  fps,
                  config: { damping: 14, stiffness: 140 },
                });
                return (
                  <div
                    key={pill}
                    style={{
                      opacity: chipIn,
                      transform: `translateY(${interpolate(chipIn, [0, 1], [14, 0])}px)`,
                      padding: '6px 14px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.18)',
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 15,
                      fontWeight: 600,
                      color: '#F1F5F9',
                    }}
                  >
                    {pill}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <div style={{ width: '100%', flex: 1, position: 'relative', zIndex: 5 }}>
          <CinematicCameraStage preset={cameraMotion} whipDirection="left">
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: centerBadge ? 52 : 90,
                position: 'relative',
                opacity: enter,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  transform: `translateX(${leftX}px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 14,
                    fontWeight: 800,
                    letterSpacing: 2,
                    color: leftColor,
                    padding: '5px 14px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: `1.5px solid ${leftColor}88`,
                  }}
                >
                  {leftLabel}
                </div>
                <DeviceFrame
                  src={leftClipSrc}
                  width={318}
                  rotateY={9}
                  rotateX={1.2}
                  playbackRate={playbackRate}
                  glowColor={`${leftColor}4C`}
                />
              </div>

              {centerBadge ? (
                <div
                  style={{
                    padding: '12px 20px',
                    borderRadius: 14,
                    backgroundColor: 'rgba(15, 23, 42, 0.88)',
                    border: `1.5px solid ${accentColor}99`,
                    boxShadow: `0 0 34px ${accentColor}48`,
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 15,
                    fontWeight: 800,
                    letterSpacing: 1.6,
                    color: '#F8FAFC',
                    opacity: pulse,
                    textAlign: 'center',
                  }}
                >
                  {centerBadge}
                </div>
              ) : null}

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                  transform: `translateX(${rightX}px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 14,
                    fontWeight: 800,
                    letterSpacing: 2,
                    color: rightColor,
                    padding: '5px 14px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(15, 23, 42, 0.78)',
                    border: `1.5px solid ${rightColor}88`,
                  }}
                >
                  {rightLabel}
                </div>
                <DeviceFrame
                  src={rightClipSrc}
                  width={318}
                  rotateY={-9}
                  rotateX={1.2}
                  playbackRate={playbackRate}
                  glowColor={`${rightColor}4C`}
                />
              </div>

              <FloatingPopoutBadges badges={floatingBadges} />
            </div>
          </CinematicCameraStage>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
