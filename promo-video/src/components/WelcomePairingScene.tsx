import React from 'react';
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import {
  BottomCaptionBar,
  DimWhenInactive,
  FocusCamera,
  FocusWindow,
  SyncPulse,
} from './FocusCamera';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface WelcomePairingSceneProps {
  parentPairClipSrc: string;
  childPairClipSrc: string;
  pairedChildrenClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  playbackRate?: number;
  floatingBadges?: FloatingCalloutSpec[];
}

/**
 * Readable Family Pairing + 3 Paired Children Scene:
 * - Phase 1 (0.0s - 5.9s): Large 472px Dual-Phone QR Pairing with FocusCamera + DimWhenInactive + SyncPulse
 * - Phase 2 (5.9s - end): Big 456px Single-Phone Guardian Settings showing PAIRED CHILDREN (3)
 */
export const WelcomePairingScene: React.FC<WelcomePairingSceneProps> = ({
  parentPairClipSrc,
  childPairClipSrc,
  pairedChildrenClipSrc,
  backgroundWord,
  playbackRate = 1.1,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const f = (sec: number) => Math.round(sec * fps);
  const pairedListFrame = f(5.9);
  const inPairingPhase = frame < pairedListFrame;

  const enterA = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const phaseAOut = interpolate(frame, [pairedListFrame - 8, pairedListFrame], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const scanProgress = interpolate(frame, [f(1.8), f(4.4)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pairedPop = spring({
    frame: Math.max(0, frame - f(4.3)),
    fps,
    config: { damping: 12, stiffness: 150 },
  });

  // Pairing phase: NO zoom (per feedback) - both phones stay fully visible side by side
  const focuses: FocusWindow[] = [];
  const leftActive = true;
  const rightActive = true;

  let caption = 'Open Settings on both phones to link Guardian & Child with one QR scan.';
  let captionColor = '#38BDF8';
  if (frame >= f(0.9) && frame < f(2.6)) {
    caption = 'Child displays their personal Family Pairing QR code';
    captionColor = '#38BDF8';
  } else if (frame >= f(2.6) && frame < f(4.2)) {
    caption = 'Guardian scans the QR code in one tap — zero manual setup';
    captionColor = '#A78BFA';
  } else if (frame >= f(4.2)) {
    caption = '✓ Family Paired — quests, playtime, and rewards sync live!';
    captionColor = '#34D399';
  }

  const phaseBFrame = Math.max(0, frame - pairedListFrame);
  const enterB = spring({ frame: phaseBFrame, fps, config: { damping: 14, stiffness: 130 } });

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(56, 189, 248, 0.30)"
        secondaryColor="rgba(167, 139, 250, 0.28)"
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord
        word={inPairingPhase ? backgroundWord : 'FAMILY'}
        direction="left"
      />

      {inPairingPhase ? (
        <AbsoluteFill style={{ opacity: phaseAOut }}>
          <FocusCamera focuses={focuses}>
            {/* Compact top title so 472px dual phones start high & crystal-clear */}
            <div
              style={{
                position: 'absolute',
                top: 24,
                left: 80,
                right: 80,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 16,
                zIndex: 6,
              }}
            >
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: 3,
                  color: '#34D399',
                  padding: '5px 14px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(52, 211, 153, 0.6)',
                }}
              >
                INSTANT FAMILY QR PAIRING
              </span>
              <span
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 44,
                  fontWeight: 900,
                  letterSpacing: -1.2,
                  color: '#F8FAFC',
                }}
              >
                One Scan. Both Phones Synced.
              </span>
            </div>

            {/* Left BIG Phone: Guardian Scanner */}
            <DimWhenInactive
              active={leftActive}
              style={{
                position: 'absolute',
                left: 264,
                top: 136,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                opacity: enterA,
                zIndex: 10,
              }}
            >
              <div
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: 2.2,
                  color: '#A78BFA',
                  padding: '6px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(15, 23, 42, 0.88)',
                  border: '1.5px solid rgba(167, 139, 250, 0.72)',
                }}
              >
                GUARDIAN · SCANNER
              </div>
              <DeviceFrame
                src={parentPairClipSrc}
                width={472}
                rotateY={3}
                playbackRate={playbackRate}
                glowColor="rgba(167, 139, 250, 0.36)"
              />
            </DimWhenInactive>

            {/* Center Progress & Paired Pill */}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: 495,
                transform: 'translate(-50%, -50%)',
                width: 240,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                zIndex: 12,
              }}
            >
              <div
                style={{
                  width: 210,
                  height: 7,
                  borderRadius: 999,
                  backgroundColor: 'rgba(148, 163, 184, 0.25)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.round(scanProgress * 100)}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #A78BFA 0%, #38BDF8 50%, #34D399 100%)',
                    boxShadow: '0 0 18px #38BDF8',
                  }}
                />
              </div>
              <div
                style={{
                  padding: '12px 22px',
                  borderRadius: 16,
                  backgroundColor:
                    pairedPop > 0.3 ? 'rgba(16, 185, 129, 0.28)' : 'rgba(15, 23, 42, 0.90)',
                  border:
                    pairedPop > 0.3
                      ? '2px solid rgba(52, 211, 153, 0.92)'
                      : '2px solid rgba(56, 189, 248, 0.75)',
                  color: pairedPop > 0.3 ? '#6EE7B7' : '#7DD3FC',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 17,
                  fontWeight: 800,
                  letterSpacing: 1.6,
                  boxShadow:
                    pairedPop > 0.3
                      ? '0 0 34px rgba(52, 211, 153, 0.48)'
                      : '0 0 24px rgba(56, 189, 248, 0.35)',
                }}
              >
                {pairedPop > 0.3 ? '✓ FAMILY PAIRED' : 'SCANNING QR ➔'}
              </div>
            </div>

            {/* Right BIG Phone: Child QR */}
            <DimWhenInactive
              active={rightActive}
              style={{
                position: 'absolute',
                right: 264,
                top: 136,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                opacity: enterA,
                zIndex: 10,
              }}
            >
              <div
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: 2.2,
                  color: '#38BDF8',
                  padding: '6px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(15, 23, 42, 0.88)',
                  border: '1.5px solid rgba(56, 189, 248, 0.72)',
                }}
              >
                CHILD · MY QR
              </div>
              <DeviceFrame
                src={childPairClipSrc}
                width={472}
                rotateY={-3}
                playbackRate={playbackRate}
                glowColor="rgba(56, 189, 248, 0.36)"
              />
            </DimWhenInactive>

            <SyncPulse fromFrame={f(4.0)} direction="right-to-left" color="#34D399" y={480} />
          </FocusCamera>

          <BottomCaptionBar text={caption} accentColor={captionColor} />
        </AbsoluteFill>
      ) : (
        <Sequence from={pairedListFrame} durationInFrames={durationInFrames - pairedListFrame}>
          <AbsoluteFill
            style={{
              opacity: enterB,
              padding: '0 84px',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              zIndex: 4,
            }}
          >
            <div
              style={{
                flex: 1,
                paddingRight: 52,
                display: 'flex',
                flexDirection: 'column',
                gap: 22,
                zIndex: 6,
              }}
            >
              <KeynoteTitle
                eyebrow="MULTI-CHILD FAMILY HUB · PAIRED (3)"
                headline="Every Child Linked in One View."
                subline="Switch seamlessly across all 3 paired children right inside Guardian Settings."
                align="left"
                maxWidth={820}
                accentColor="#34D399"
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {['3 Paired Children', 'Instant Profile Switching', 'Live Synced Status'].map((pill) => (
                  <div
                    key={pill}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '10px 18px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      border: '1px solid rgba(52, 211, 153, 0.52)',
                    }}
                  >
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: '#34D399',
                        boxShadow: '0 0 10px #34D399',
                      }}
                    />
                    <span
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 19,
                        fontWeight: 600,
                        color: '#F1F5F9',
                      }}
                    >
                      {pill}
                    </span>
                  </div>
                ))}
              </div>
              <FloatingPopoutBadges
                inline
                badges={[
                  {
                    icon: 'shield',
                    label: '3 Heroes Paired',
                    sublabel: 'All Synced Live',
                    accentColor: '#34D399',
                    x: 0,
                    y: 0,
                    delaySec: 0.3,
                  },
                ]}
              />
            </div>

            <div style={{ flex: '0 0 560px', height: 1020, position: 'relative', zIndex: 5 }}>
              <CinematicCameraStage preset="zoom-pop-out" whipDirection="right">
                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                    // Smooth steady focus push-in onto the middle PAIRED CHILDREN (3) card
                    transform: `scale(${interpolate(phaseBFrame, [0, 26], [1.0, 1.22], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}) translateY(${interpolate(phaseBFrame, [0, 26], [0, -18], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                  }}
                >
                  <DeviceFrame
                    src={pairedChildrenClipSrc}
                    width={464}
                    playbackRate={playbackRate}
                    glowColor="rgba(52, 211, 153, 0.36)"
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
