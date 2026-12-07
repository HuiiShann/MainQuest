import React from 'react';
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface SequentialSignInSceneProps {
  childClipSrc: string;
  parentClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  highlights?: string[];
  floatingBadges?: FloatingCalloutSpec[];
  playbackRate?: number;
}

export const SequentialSignInScene: React.FC<SequentialSignInSceneProps> = ({
  childClipSrc,
  parentClipSrc,
  cameraMotion,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  accentColor,
  highlights = [],
  floatingBadges = [],
  playbackRate = 2.0,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const splitFrame = Math.round(durationInFrames * 0.5);
  const inParentPhase = frame >= splitFrame;
  const parentPhaseFrame = Math.max(0, frame - splitFrame);

  const phase1Opacity = interpolate(frame, [splitFrame - 8, splitFrame], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const phase2Enter = spring({
    frame: parentPhaseFrame,
    fps,
    config: { damping: 16, stiffness: 130 },
  });

  const activeColor = inParentPhase ? '#A78BFA' : '#38BDF8';
  const activeGlow = inParentPhase ? 'rgba(167, 139, 250, 0.34)' : 'rgba(56, 189, 248, 0.34)';
  const ringRotate = frame * 0.45;

  // Clamp badges strictly on the inner text-facing side so they never clip outer frame edges
  const childBadges = floatingBadges
    .filter((b) => (b.delaySec ?? 0) < splitFrame / fps)
    .map((b) => ({
      ...b,
      x: Math.max(-130, Math.min(205, b.x)),
      y: Math.max(-330, Math.min(310, b.y)),
    }));
  const parentBadges = floatingBadges
    .filter((b) => (b.delaySec ?? 0) >= splitFrame / fps)
    .map((b) => ({
      ...b,
      x: Math.max(-205, Math.min(130, b.x)),
      y: Math.max(-330, Math.min(310, b.y)),
      delaySec: Math.max(0.2, (b.delaySec ?? 0) - splitFrame / fps),
    }));

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor={inParentPhase ? 'rgba(167, 139, 250, 0.30)' : 'rgba(56, 189, 248, 0.30)'}
        secondaryColor={inParentPhase ? 'rgba(56, 189, 248, 0.22)' : 'rgba(167, 139, 250, 0.24)'}
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord
        word={inParentPhase ? 'PIN LOCK' : backgroundWord}
        direction={inParentPhase ? 'left' : 'right'}
      />

      {!inParentPhase ? (
        <AbsoluteFill
          style={{
            opacity: phase1Opacity,
            padding: '0 84px',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            zIndex: 4,
          }}
        >
          {/* Phase 1: Child Sign-In (Large 456px Phone Left, Copy Right) */}
          <div
            style={{
              flex: '0 0 540px',
              height: 1020,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              position: 'relative',
              zIndex: 5,
            }}
          >
            <CinematicCameraStage preset={cameraMotion} whipDirection="left">
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    position: 'absolute',
                    width: 580,
                    height: 580,
                    borderRadius: '50%',
                    border: `1.5px dashed ${activeColor}44`,
                    transform: `rotate(${ringRotate}deg)`,
                  }}
                />
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 15,
                    fontWeight: 800,
                    letterSpacing: 2.2,
                    color: '#38BDF8',
                    padding: '6px 16px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(15, 23, 42, 0.86)',
                    border: '1.5px solid rgba(56, 189, 248, 0.65)',
                    zIndex: 6,
                  }}
                >
                  STEP 1 · CHILD SIGN-IN
                </div>
                <DeviceFrame
                  src={childClipSrc}
                  width={468}
                  playbackRate={playbackRate}
                  glowColor={activeGlow}
                />
              </div>
            </CinematicCameraStage>
          </div>

          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 24,
              paddingLeft: 54,
              zIndex: 6,
            }}
          >
            <KeynoteTitle
              eyebrow={eyebrow}
              headline={headline}
              subline={subline}
              align="left"
              maxWidth={810}
              accentColor={accentColor}
            />
            {highlights.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {highlights.map((item, idx) => (
                  <div
                    key={item}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 18px',
                      borderRadius: 999,
                      backgroundColor: idx === 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.07)',
                      border: idx === 0 ? '1.5px solid rgba(56, 189, 248, 0.65)' : '1px solid rgba(255, 255, 255, 0.16)',
                    }}
                  >
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: idx === 0 ? '#38BDF8' : '#94A3B8',
                      }}
                    />
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 18,
                        fontWeight: 600,
                        color: '#F1F5F9',
                      }}
                    >
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            <FloatingPopoutBadges badges={childBadges} inline />
          </div>
        </AbsoluteFill>
      ) : (
        <Sequence from={splitFrame} durationInFrames={durationInFrames - splitFrame}>
          <AbsoluteFill
            style={{
              opacity: phase2Enter,
              padding: '0 84px',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              zIndex: 4,
            }}
          >
            {/* Phase 2: Guardian 4-Digit PIN (Copy Left, Phone Right) */}
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 24,
                paddingRight: 54,
                zIndex: 6,
              }}
            >
              <KeynoteTitle
                eyebrow="GUARDIAN ACCESS · 4-DIGIT PIN"
                headline="Private Guardian Command Center."
                subline="Parents enter their 4-digit PIN to safely manage limits, rewards, and daily logs."
                align="left"
                maxWidth={810}
                accentColor="#A78BFA"
              />
              {highlights.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  {highlights.map((item, idx) => (
                    <div
                      key={item}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 18px',
                        borderRadius: 999,
                        backgroundColor: idx === 1 ? 'rgba(167, 139, 250, 0.22)' : 'rgba(255, 255, 255, 0.07)',
                        border: idx === 1 ? '1.5px solid rgba(167, 139, 250, 0.72)' : '1px solid rgba(255, 255, 255, 0.16)',
                      }}
                    >
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 999,
                          backgroundColor: idx === 1 ? '#A78BFA' : '#94A3B8',
                        }}
                      />
                      <span
                        style={{
                          fontFamily: 'Inter, sans-serif',
                          fontSize: 18,
                          fontWeight: 600,
                          color: '#F1F5F9',
                        }}
                      >
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              <FloatingPopoutBadges badges={parentBadges} inline />
            </div>

            <div
              style={{
                flex: '0 0 540px',
                height: 1020,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                position: 'relative',
                zIndex: 5,
              }}
            >
              <CinematicCameraStage preset="zoom-pop-out" whipDirection="right">
                <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      position: 'absolute',
                      width: 580,
                      height: 580,
                      borderRadius: '50%',
                      border: `1.5px dashed ${activeColor}44`,
                      transform: `rotate(${-ringRotate}deg)`,
                    }}
                  />
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 15,
                      fontWeight: 800,
                      letterSpacing: 2.2,
                      color: '#A78BFA',
                      padding: '6px 16px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(15, 23, 42, 0.86)',
                      border: '1.5px solid rgba(167, 139, 250, 0.65)',
                      zIndex: 6,
                    }}
                  >
                    STEP 2 · GUARDIAN 4-DIGIT PIN
                  </div>
                  <DeviceFrame
                    src={parentClipSrc}
                    width={468}
                    playbackRate={playbackRate}
                    glowColor={activeGlow}
                  />
                </div>
              </CinematicCameraStage>
            </div>
          </AbsoluteFill>
        </Sequence>
      )}
    </AbsoluteFill>
  );
};
