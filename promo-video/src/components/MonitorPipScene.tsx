import React from 'react';
import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

interface MonitorPipSceneProps {
  parentClipSrc: string;
  childPipClipSrc: string;
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  glowColor: string;
  highlights?: string[];
  floatingBadges?: FloatingCalloutSpec[];
}

export const MonitorPipScene: React.FC<MonitorPipSceneProps> = ({
  parentClipSrc,
  childPipClipSrc,
  cameraMotion,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  accentColor,
  glowColor,
  highlights = [],
  floatingBadges = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // Timeline:
  // 0.0s - 3.5s: Guardian Game Lock Save OK (main phone right)
  // 3.5s - 11.4s: Child PiP pops in lower-left -> taps "Tap to sync" -> holds while Guardian finishes 7d/30d Summary & Daily Log!
  // 11.4s - 15.2s: Child PiP scales UP dynamically to full hero size -> taps "Use game time" -> GAME TIME ACTIVE!
  const pipStart = Math.round(3.5 * fps);
  const expandStart = Math.round(11.4 * fps);

  const pipIn = spring({
    frame: Math.max(0, frame - pipStart),
    fps,
    config: { damping: 12, stiffness: 145 },
  });
  const expandSpring = spring({
    frame: Math.max(0, frame - expandStart),
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const inPipPhase = frame >= pipStart && frame < expandStart;
  const inHeroChildPhase = frame >= expandStart;

  const syncActive = frame >= Math.round(5.0 * fps) && frame <= Math.round(8.2 * fps);
  const syncDoneHold = frame > Math.round(8.2 * fps) && frame < expandStart;
  const syncPulse = 0.68 + Math.sin(frame / 4) * 0.32;

  // Guardian phone glides/fades cleanly out when Child PiP expands to Hero size!
  const guardianOpacity = interpolate(expandSpring, [0, 0.75], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const guardianExitX = interpolate(expandSpring, [0, 1], [0, 140]);
  const guardianExitScale = interpolate(expandSpring, [0, 1], [1, 0.84]);

  // Dynamic Child Hero entrance (scales up smoothly from PiP proportions into full Hero!)
  const childHeroScale = interpolate(expandSpring, [0, 1], [0.58, 1]);
  const childHeroX = interpolate(expandSpring, [0, 1], [-460, 0]);
  const childHeroY = interpolate(expandSpring, [0, 1], [150, 0]);

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor={inHeroChildPhase ? 'rgba(56, 189, 248, 0.32)' : 'rgba(251, 113, 133, 0.28)'}
        secondaryColor={inHeroChildPhase ? 'rgba(251, 191, 36, 0.28)' : 'rgba(56, 189, 248, 0.28)'}
        baseTop="#16112B"
        baseBottom="#0D172E"
      />
      <BackgroundKineticWord
        word={inHeroChildPhase ? 'PLAYTIME' : backgroundWord}
        direction="right"
      />

      <AbsoluteFill
        style={{
          padding: '0 100px',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 4,
        }}
      >
        {/* Left column: Title + Highlights OR Docked Child PiP Sync Window */}
        <div
          style={{
            flex: 1,
            paddingRight: 44,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 22,
            zIndex: 6,
          }}
        >
          <KeynoteTitle
            eyebrow={inHeroChildPhase ? 'EARNED PLAYTIME · GAME TIME ACTIVE' : eyebrow}
            headline={inHeroChildPhase ? 'Synced. Ready. Playtime On.' : headline}
            subline={
              inHeroChildPhase
                ? 'Once synced and approved within Guardian Play Hours, kids launch their earned Game Time timer.'
                : subline
            }
            align="left"
            maxWidth={840}
            accentColor={inHeroChildPhase ? '#FBBF24' : accentColor}
          />

          {highlights.length > 0 && !inPipPhase ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {highlights.map((item) => (
                <div
                  key={item}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 16px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.17)',
                  }}
                >
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: inHeroChildPhase ? '#FBBF24' : accentColor,
                      boxShadow: `0 0 10px ${inHeroChildPhase ? '#FBBF24' : accentColor}`,
                    }}
                  />
                  <span
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 17,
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

          {inPipPhase ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 28,
                opacity: pipIn,
                transform: `scale(${interpolate(pipIn, [0, 1], [0.72, 1])})`,
                transformOrigin: 'left center',
                marginTop: 4,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 13,
                    fontWeight: 800,
                    letterSpacing: 2,
                    color: '#38BDF8',
                    padding: '4px 12px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(56, 189, 248, 0.18)',
                    border: '1px solid rgba(56, 189, 248, 0.58)',
                  }}
                >
                  CHILD DEVICE · LIVE SYNC
                </div>
                <Sequence from={pipStart} durationInFrames={expandStart - pipStart} layout="none">
                  <DeviceFrame
                    src={childPipClipSrc}
                    width={220}
                    rotateY={8}
                    playbackRate={0.66}
                    glowColor="rgba(56, 189, 248, 0.38)"
                  />
                </Sequence>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320 }}>
                <div
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    backgroundColor:
                      syncActive || syncDoneHold
                        ? 'rgba(16, 185, 129, 0.24)'
                        : 'rgba(56, 189, 248, 0.18)',
                    border:
                      syncActive || syncDoneHold
                        ? '1.5px solid rgba(52, 211, 153, 0.88)'
                        : '1.5px solid rgba(56, 189, 248, 0.58)',
                    color: syncActive || syncDoneHold ? '#6EE7B7' : '#7DD3FC',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 16,
                    fontWeight: 800,
                    letterSpacing: 1.4,
                    opacity: syncActive ? syncPulse : 1,
                    boxShadow: syncActive ? '0 0 30px rgba(52, 211, 153, 0.45)' : 'none',
                  }}
                >
                  {syncDoneHold
                    ? '✓ SYNCED · SUMMARY LIVE'
                    : syncActive
                      ? '⚡ SYNCING TO PARENT ➔'
                      : 'TAP TO SYNC GAME TIME'}
                </div>
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 17,
                    color: '#CBD5E1',
                    lineHeight: 1.4,
                  }}
                >
                  {syncDoneHold
                    ? 'Guardian reviews 7d & 30d Daily Logs before Child launches earned Game Time.'
                    : "Tracked playtime updates live from the child's phone straight to Guardian Dashboard."}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right Hero Stage: Guardian Phone (0-11.4s) -> Child PiP Dynamically Scales Up to Hero (11.4-15.2s)! */}
        <div style={{ flex: '0 0 540px', height: 980, position: 'relative', zIndex: 5 }}>
          {/* Guardian Phone Layer */}
          {guardianOpacity > 0.01 ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                opacity: guardianOpacity,
                transform: `translateX(${guardianExitX}px) scale(${guardianExitScale})`,
              }}
            >
              <CinematicCameraStage preset={cameraMotion} whipDirection="right">
                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: 2.2,
                      color: '#FB7185',
                      padding: '5px 14px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(251, 113, 133, 0.16)',
                      border: '1px solid rgba(251, 113, 133, 0.5)',
                    }}
                  >
                    GUARDIAN COMMAND CENTER
                  </div>
                  <DeviceFrame
                    src={parentClipSrc}
                    width={398}
                    playbackRate={1.26}
                    glowColor={glowColor}
                  />
                  <FloatingPopoutBadges badges={floatingBadges} />
                </div>
              </CinematicCameraStage>
            </div>
          ) : null}

          {/* Expanded Child Hero Phone Layer (scales UP dynamically from PiP -> taps Use Game Time!) */}
          {inHeroChildPhase ? (
            <Sequence from={expandStart} durationInFrames={durationInFrames - expandStart} layout="none">
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  transform: `translate(${childHeroX}px, ${childHeroY}px) scale(${childHeroScale})`,
                  zIndex: 10,
                }}
              >
                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: 2.2,
                      color: '#FBBF24',
                      padding: '5px 15px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(251, 191, 36, 0.18)',
                      border: '1.5px solid rgba(251, 191, 36, 0.65)',
                    }}
                  >
                    CHILD DEVICE · GAME TIME ACTIVE
                  </div>
                  <DeviceFrame
                    src={childPipClipSrc}
                    width={404}
                    startFrom={Math.round(5.0 * fps)}
                    playbackRate={1.15}
                    glowColor="rgba(251, 191, 36, 0.40)"
                  />
                  <FloatingPopoutBadges
                    badges={[
                      {
                        icon: 'controller',
                        label: 'Game Time Active!',
                        sublabel: 'Earned Playtime ON',
                        accentColor: '#FBBF24',
                        x: -220,
                        y: 190,
                        delaySec: 0.7,
                      },
                    ]}
                  />
                </div>
              </div>
            </Sequence>
          ) : null}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
