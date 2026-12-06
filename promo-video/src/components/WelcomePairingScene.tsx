import React from 'react';
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface WelcomePairingSceneProps {
  launchClipSrc: string;
  parentPairClipSrc: string;
  childPairClipSrc: string;
  pairedChildrenClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  floatingBadges?: FloatingCalloutSpec[];
}

export const WelcomePairingScene: React.FC<WelcomePairingSceneProps> = ({
  launchClipSrc,
  parentPairClipSrc,
  childPairClipSrc,
  pairedChildrenClipSrc,
  cameraMotion,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  floatingBadges = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const splitFrame = Math.round(3.2 * fps);
  const pairedListFrame = Math.round(8.2 * fps);

  const inPhaseA = frame < splitFrame;
  const inPhaseB = frame >= splitFrame && frame < pairedListFrame;

  const phaseAOpacity = interpolate(frame, [splitFrame - 8, splitFrame], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const pairFrame = Math.max(0, frame - splitFrame);
  const enterB = spring({ frame: pairFrame, fps, config: { damping: 16, stiffness: 110 } });
  const phaseBOut = interpolate(frame, [pairedListFrame - 8, pairedListFrame], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const leftX = interpolate(enterB, [0, 1], [-85, 0]);
  const rightX = interpolate(enterB, [0, 1], [85, 0]);

  const scanProgress = interpolate(pairFrame, [36, 98], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pairedPop = spring({
    frame: Math.max(0, pairFrame - 94),
    fps,
    config: { damping: 11, stiffness: 150 },
  });
  const pulseScale = 1 + Math.sin(pairFrame / 6) * 0.08;

  const phaseCFrame = Math.max(0, frame - pairedListFrame);
  const enterC = spring({ frame: phaseCFrame, fps, config: { damping: 14, stiffness: 130 } });

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(56, 189, 248, 0.30)"
        secondaryColor="rgba(167, 139, 250, 0.28)"
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord
        word={frame >= pairedListFrame ? 'FAMILY' : backgroundWord}
        direction="left"
      />

      {inPhaseA ? (
        <AbsoluteFill
          style={{
            opacity: phaseAOpacity,
            padding: '0 112px',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            zIndex: 4,
          }}
        >
          <div style={{ flex: 1, paddingRight: 48, zIndex: 6 }}>
            <KeynoteTitle
              eyebrow={eyebrow}
              headline={headline}
              subline={subline}
              align="left"
              maxWidth={820}
              accentColor="#38BDF8"
            />
          </div>
          <div style={{ flex: '0 0 540px', height: 960, zIndex: 5 }}>
            <CinematicCameraStage preset="zoom-pop-out" whipDirection="right">
              <DeviceFrame
                src={launchClipSrc}
                width={405}
                glowColor="rgba(56, 189, 248, 0.34)"
              />
            </CinematicCameraStage>
          </div>
        </AbsoluteFill>
      ) : inPhaseB ? (
        <Sequence from={splitFrame} durationInFrames={pairedListFrame - splitFrame}>
          <AbsoluteFill
            style={{
              opacity: phaseBOut,
              padding: '38px 80px 32px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              zIndex: 4,
            }}
          >
            <div style={{ zIndex: 6 }}>
              <KeynoteTitle
                eyebrow="INSTANT FAMILY QR PAIRING"
                headline="One Scan. Both Phones Synced."
                subline="Guardian scans the Child QR code in Settings to link quests, playtime, and rewards."
                align="center"
                maxWidth={1180}
                accentColor="#34D399"
              />
            </div>

            <div style={{ width: '100%', flex: 1, position: 'relative', zIndex: 5 }}>
              <CinematicCameraStage preset={cameraMotion} whipDirection="left">
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 60,
                    position: 'relative',
                    opacity: enterB,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 12,
                      transform: `translateX(${leftX}px)`,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 15,
                        fontWeight: 800,
                        letterSpacing: 2.2,
                        color: '#A78BFA',
                        padding: '5px 14px',
                        borderRadius: 999,
                        backgroundColor: 'rgba(167, 139, 250, 0.16)',
                        border: '1px solid rgba(167, 139, 250, 0.5)',
                      }}
                    >
                      GUARDIAN PHONE · SCANNER
                    </div>
                    <DeviceFrame
                      src={parentPairClipSrc}
                      width={332}
                      rotateY={8}
                      rotateX={1.2}
                      glowColor="rgba(167, 139, 250, 0.34)"
                    />
                  </div>

                  <div
                    style={{
                      width: 240,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 16,
                    }}
                  >
                    <div
                      style={{
                        width: 220,
                        height: 6,
                        borderRadius: 999,
                        backgroundColor: 'rgba(148, 163, 184, 0.24)',
                        overflow: 'hidden',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: `${Math.round(scanProgress * 100)}%`,
                          background: 'linear-gradient(90deg, #A78BFA 0%, #38BDF8 50%, #34D399 100%)',
                          boxShadow: '0 0 18px #38BDF8',
                        }}
                      />
                    </div>

                    <div
                      style={{
                        padding: '10px 20px',
                        borderRadius: 14,
                        backgroundColor:
                          pairedPop > 0.3 ? 'rgba(16, 185, 129, 0.24)' : 'rgba(56, 189, 248, 0.18)',
                        border:
                          pairedPop > 0.3
                            ? '1.5px solid rgba(52, 211, 153, 0.85)'
                            : '1.5px solid rgba(56, 189, 248, 0.65)',
                        color: pairedPop > 0.3 ? '#6EE7B7' : '#7DD3FC',
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 16,
                        fontWeight: 800,
                        letterSpacing: 1.6,
                        transform: `scale(${pairedPop > 0.3 ? 0.88 + pairedPop * 0.16 : pulseScale})`,
                        boxShadow:
                          pairedPop > 0.3
                            ? '0 0 32px rgba(52, 211, 153, 0.45)'
                            : '0 0 24px rgba(56, 189, 248, 0.35)',
                        textAlign: 'center',
                      }}
                    >
                      {pairedPop > 0.3 ? '✓ FAMILY PAIRED' : 'SCANNING QR ➔'}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 12,
                      transform: `translateX(${rightX}px)`,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 15,
                        fontWeight: 800,
                        letterSpacing: 2.2,
                        color: '#38BDF8',
                        padding: '5px 14px',
                        borderRadius: 999,
                        backgroundColor: 'rgba(56, 189, 248, 0.16)',
                        border: '1px solid rgba(56, 189, 248, 0.5)',
                      }}
                    >
                      CHILD PHONE · MY QR
                    </div>
                    <DeviceFrame
                      src={childPairClipSrc}
                      width={332}
                      rotateY={-8}
                      rotateX={1.2}
                      glowColor="rgba(56, 189, 248, 0.34)"
                    />
                  </div>

                  <FloatingPopoutBadges badges={floatingBadges} />
                </div>
              </CinematicCameraStage>
            </div>
          </AbsoluteFill>
        </Sequence>
      ) : (
        <Sequence from={pairedListFrame} durationInFrames={durationInFrames - pairedListFrame}>
          <AbsoluteFill
            style={{
              opacity: enterC,
              padding: '0 112px',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              zIndex: 4,
            }}
          >
            <div
              style={{
                flex: 1,
                paddingRight: 48,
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
                        fontSize: 18,
                        fontWeight: 600,
                        color: '#F1F5F9',
                      }}
                    >
                      {pill}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ flex: '0 0 540px', height: 960, position: 'relative', zIndex: 5 }}>
              <CinematicCameraStage preset="zoom-pop-out" whipDirection="right">
                <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: 2.2,
                      color: '#34D399',
                      padding: '5px 15px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(16, 185, 129, 0.18)',
                      border: '1.5px solid rgba(52, 211, 153, 0.68)',
                    }}
                  >
                    GUARDIAN SETTINGS · PAIRED CHILDREN (3)
                  </div>
                  <DeviceFrame
                    src={pairedChildrenClipSrc}
                    width={402}
                    glowColor="rgba(52, 211, 153, 0.36)"
                  />
                  <FloatingPopoutBadges
                    badges={[
                      {
                        icon: 'shield',
                        label: '3 Heroes Paired',
                        sublabel: 'All Synced Live',
                        accentColor: '#34D399',
                        x: -225,
                        y: 195,
                        delaySec: 0.35,
                      },
                    ]}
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
