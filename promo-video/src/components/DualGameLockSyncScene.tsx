import React from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import {
  BottomCaptionBar,
  DimWhenInactive,
  FocusCamera,
  FocusWindow,
  SyncPulse,
} from './FocusCamera';
import { BackgroundKineticWord } from './KeynoteTitle';

interface DualGameLockSyncSceneProps {
  parentClipSrc: string;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  accentColor: string;
  playbackRate?: number;
  stepPills?: string[];
}

/**
 * Animated Child Device Phone Frame showing:
 * 1) Outside Check-in/Check-out hours -> tap Roblox -> GAME LOCKED shield animation
 * 2) Inside play hours -> automatic background game detection -> direct sync to Guardian Dashboard
 */
const ChildGameLockPhone: React.FC<{ width?: number }> = ({ width = 432 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = (sec: number) => Math.round(sec * fps);

  const height = Math.round(width * (932 / 430));

  // Phase 1 (0s - 5.6s): Outside hours -> Tap Roblox (3.3s) -> Lock Shield snaps in (3.7s)
  // Phase 2 (5.6s - end): Auto background game detection -> Direct cloud sync
  const isTrackingPhase = frame >= f(5.6);

  // Tap ripple on Roblox around 3.3s
  const tapAge = frame - f(3.3);
  const tapVisible = tapAge >= 0 && tapAge < 18 && !isTrackingPhase;
  const tapScale = interpolate(tapAge, [0, 14], [0.4, 1.8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const tapOpacity = interpolate(tapAge, [0, 14], [0.95, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Lock Shield drop-in at 3.7s
  const lockSpring = spring({
    frame: Math.max(0, frame - f(3.7)),
    fps,
    config: { damping: 12, stiffness: 170 },
  });
  const lockVisible = frame >= f(3.7) && !isTrackingPhase;
  const lockShake =
    frame >= f(3.7) && frame < f(4.2)
      ? Math.sin((frame - f(3.7)) * 2.2) * 5
      : 0;

  // Tracking phase entrance at 5.6s
  const trackEnter = spring({
    frame: Math.max(0, frame - f(5.6)),
    fps,
    config: { damping: 16, stiffness: 125 },
  });

  // Live animated minutes counting up during tracking phase
  const robloxMin = Math.round(
    interpolate(frame, [f(5.9), f(8.2)], [24, 32], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const mlMin = Math.round(
    interpolate(frame, [f(6.1), f(8.4)], [16, 20], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const totalMin = robloxMin + mlMin;
  const pulseDot = 0.55 + Math.sin(frame / 4) * 0.45;

  const games = [
    { name: 'Roblox', color: '#38BDF8', icon: 'RBX', badge: 'LOCKED' },
    { name: 'Mobile Legends', color: '#FBBF24', icon: 'MLBB', badge: 'LOCKED' },
    { name: 'Candy Crush', color: '#F472B6', icon: 'CC', badge: 'LOCKED' },
  ];

  return (
    <div
      style={{
        width,
        height,
        borderRadius: 48,
        padding: 12,
        background: 'linear-gradient(145deg, #333a4c 0%, #111520 50%, #262d3d 100%)',
        boxShadow:
          '0 44px 110px rgba(0,0,0,0.78), 0 0 84px rgba(56, 189, 248, 0.30), inset 0 1.5px 2px rgba(255,255,255,0.34)',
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
          zIndex: 20,
          boxShadow: 'inset 0 0 4px rgba(255,255,255,0.14)',
        }}
      />

      {/* Screen Content */}
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: 38,
          overflow: 'hidden',
          background: 'linear-gradient(180deg, #0F172A 0%, #090D1A 100%)',
          position: 'relative',
          padding: '62px 24px 28px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        {!isTrackingPhase ? (
          <>
            {/* Status Bar + Time Outside Play Hours */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#94A3B8',
                }}
              >
                <span>22:15 PM</span>
                <span style={{ color: '#FB7185' }}>OUTSIDE PLAY HOURS</span>
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 18,
                  backgroundColor: 'rgba(251, 113, 133, 0.12)',
                  border: '1.5px solid rgba(251, 113, 133, 0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1.5, color: '#FDA4AF' }}>
                  MAINQUEST SHIELD · ACTIVE
                </span>
                <span style={{ fontSize: 15, fontWeight: 700, color: '#F8FAFC' }}>
                  Allowed: 16:30 – 21:00
                </span>
              </div>
            </div>

            {/* Child Game App Launcher */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: 1.4,
                  color: '#64748B',
                  textTransform: 'uppercase',
                }}
              >
                Installed Games
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {games.map((g, idx) => (
                  <div
                    key={g.name}
                    style={{
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '16px 18px',
                      borderRadius: 20,
                      backgroundColor: 'rgba(30, 41, 59, 0.85)',
                      border:
                        idx === 0 && tapVisible
                          ? '2px solid #38BDF8'
                          : '1.5px solid rgba(255,255,255,0.10)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 14,
                          backgroundColor: `${g.color}24`,
                          border: `1.5px solid ${g.color}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 13,
                          fontWeight: 900,
                          color: g.color,
                        }}
                      >
                        {g.icon}
                      </div>
                      <span style={{ fontSize: 19, fontWeight: 800, color: '#F8FAFC' }}>
                        {g.name}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        letterSpacing: 1,
                        color: '#FDA4AF',
                        padding: '5px 10px',
                        borderRadius: 999,
                        backgroundColor: 'rgba(251, 113, 133, 0.18)',
                      }}
                    >
                      🔒 {g.badge}
                    </span>

                    {/* Tap ripple on Roblox */}
                    {idx === 0 && tapVisible ? (
                      <div
                        style={{
                          position: 'absolute',
                          left: '50%',
                          top: '50%',
                          width: 46,
                          height: 46,
                          borderRadius: '50%',
                          border: '3px solid #38BDF8',
                          backgroundColor: 'rgba(56, 189, 248, 0.25)',
                          transform: `translate(-50%, -50%) scale(${tapScale})`,
                          opacity: tapOpacity,
                          pointerEvents: 'none',
                        }}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                textAlign: 'center',
                fontSize: 13,
                fontWeight: 600,
                color: '#64748B',
              }}
            >
              Android App Guard monitors game launches
            </div>

            {/* GAME LOCKED SHIELD OVERLAY */}
            {lockVisible ? (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'radial-gradient(circle at 50% 35%, rgba(225, 29, 72, 0.34) 0%, rgba(9, 13, 26, 0.96) 72%)',
                  backdropFilter: 'blur(8px)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '32px 26px',
                  gap: 18,
                  zIndex: 15,
                  opacity: interpolate(lockSpring, [0, 1], [0, 1]),
                  transform: `scale(${interpolate(lockSpring, [0, 1], [0.86, 1])}) translateX(${lockShake}px)`,
                }}
              >
                <div
                  style={{
                    width: 108,
                    height: 108,
                    borderRadius: 32,
                    background: 'linear-gradient(145deg, #FB7185 0%, #E11D48 100%)',
                    boxShadow: '0 18px 50px rgba(225, 29, 72, 0.55)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 52,
                  }}
                >
                  🔒
                </div>

                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 900,
                    letterSpacing: 1.5,
                    color: '#F8FAFC',
                    textAlign: 'center',
                  }}
                >
                  GAME LOCKED
                </div>

                <div
                  style={{
                    fontSize: 17,
                    fontWeight: 600,
                    color: '#FDA4AF',
                    textAlign: 'center',
                    lineHeight: 1.45,
                  }}
                >
                  Roblox is blocked outside your Guardian Check-In &amp; Check-Out hours.
                </div>

                <div
                  style={{
                    marginTop: 6,
                    padding: '10px 18px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(251, 113, 133, 0.55)',
                    fontSize: 15,
                    fontWeight: 800,
                    color: '#F8FAFC',
                  }}
                >
                  Play Hours: 16:30 – 21:00
                </div>
              </div>
            ) : null}
          </>
        ) : (
          /* Phase 2: Auto Background Game Detection -> Direct Cloud Sync */
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              height: '100%',
              opacity: trackEnter,
              transform: `translateY(${interpolate(trackEnter, [0, 1], [24, 0])}px)`,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#94A3B8',
                }}
              >
                <span>17:40 PM</span>
                <span style={{ color: '#34D399' }}>CHECK-IN ACTIVE</span>
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 18,
                  backgroundColor: 'rgba(52, 211, 153, 0.14)',
                  border: '1.5px solid rgba(52, 211, 153, 0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    backgroundColor: '#34D399',
                    opacity: pulseDot,
                    boxShadow: '0 0 12px #34D399',
                  }}
                />
                <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1.2, color: '#6EE7B7' }}>
                  AUTO BACKGROUND TRACKING
                </span>
              </div>
            </div>

            {/* Detected Games + Duration */}
            <div
              style={{
                padding: 20,
                borderRadius: 24,
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                border: '1.5px solid rgba(56, 189, 248, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1.4, color: '#94A3B8' }}>
                  DETECTED TODAY
                </span>
                <span style={{ fontSize: 28, fontWeight: 900, color: '#38BDF8' }}>
                  {totalMin}m
                </span>
              </div>

              {/* Roblox bar */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800, color: '#F8FAFC' }}>
                  <span>Roblox</span>
                  <span style={{ color: '#38BDF8' }}>{robloxMin} min</span>
                </div>
                <div style={{ height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, (robloxMin / 45) * 100)}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: 'linear-gradient(90deg, #38BDF8, #818CF8)',
                    }}
                  />
                </div>
              </div>

              {/* Mobile Legends bar */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800, color: '#F8FAFC' }}>
                  <span>Mobile Legends</span>
                  <span style={{ color: '#FBBF24' }}>{mlMin} min</span>
                </div>
                <div style={{ height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, (mlMin / 45) * 100)}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: 'linear-gradient(90deg, #FBBF24, #F97316)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Direct Sync Pill */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 18,
                backgroundColor: 'rgba(56, 189, 248, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.45)',
                textAlign: 'center',
                fontSize: 14,
                fontWeight: 700,
                color: '#BAE6FD',
              }}
            >
              ⇄ Auto-Syncing to Guardian Dashboard…
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DualGameLockSyncScene: React.FC<DualGameLockSyncSceneProps> = ({
  parentClipSrc,
  backgroundWord,
  eyebrow,
  headline,
  accentColor,
  playbackRate = 1.16,
  stepPills = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const f = (sec: number) => Math.round(sec * fps);

  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const leftSlide = interpolate(enter, [0, 1], [-55, 0]);
  const rightSlide = interpolate(enter, [0, 1], [55, 0]);

  // 4 clean beats across 11.6s with gentle 1.13x zoom so bottom buttons stay crystal-clear:
  const focuses: FocusWindow[] = [
    { from: f(0.6), to: f(3.0), x: 520, y: 575, scale: 1.13 },
    { from: f(3.0), to: f(5.8), x: 1400, y: 575, scale: 1.14 },
    { from: f(5.8), to: f(8.6), x: 520, y: 565, scale: 1.13 },
    { from: f(8.6), to: Math.min(durationInFrames - 18, f(11.2)), x: 520, y: 575, scale: 1.13 },
  ];

  const isEstablishing = frame < f(0.6) || frame >= f(11.2);
  const leftActive = isEstablishing || frame < f(3.0) || frame >= f(5.6);
  const rightActive = isEstablishing || (frame >= f(2.8) && frame < f(8.4));

  let caption = 'Guardian Check-In & Check-Out rules sync automatically with Child game tracking.';
  let captionColor = accentColor;
  if (frame >= f(0.6) && frame < f(3.0)) {
    caption = '1. Guardian sets Check-In & Check-Out play hours (16:30 – 21:00) and saves';
    captionColor = '#FB7185';
  } else if (frame >= f(3.0) && frame < f(5.8)) {
    caption = '2. Outside play hours, game apps (Roblox, ML, Candy Crush) lock automatically';
    captionColor = '#FB7185';
  } else if (frame >= f(5.8) && frame < f(8.6)) {
    caption = '3. Child device auto-detects games & duration in background → syncs to Dashboard';
    captionColor = '#38BDF8';
  } else if (frame >= f(8.6) && frame < f(11.6)) {
    caption = '4. Guardian reviews 7-Day & 30-Day Summary charts and Daily Logs anytime';
    captionColor = '#34D399';
  }

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(251, 113, 133, 0.30)"
        secondaryColor="rgba(56, 189, 248, 0.30)"
        baseTop="#16112B"
        baseBottom="#0D172E"
      />
      <BackgroundKineticWord word={backgroundWord} direction="right" />

      <FocusCamera focuses={focuses}>
        {/* Top Header */}
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: 80,
            right: 80,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            zIndex: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: 14,
                fontWeight: 800,
                letterSpacing: 3,
                color: accentColor,
                padding: '5px 14px',
                borderRadius: 999,
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: `1px solid ${accentColor}66`,
              }}
            >
              {eyebrow}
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
              {headline}
            </span>
          </div>
          {stepPills.length > 0 ? (
            <div style={{ display: 'flex', gap: 10 }}>
              {stepPills.map((pill) => (
                <div
                  key={pill}
                  style={{
                    padding: '5px 14px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 15,
                    fontWeight: 600,
                    color: '#E2E8F0',
                  }}
                >
                  {pill}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Left Phone: Guardian Command Center (Screen Recording) */}
        <DimWhenInactive
          active={leftActive}
          style={{
            position: 'absolute',
            left: 280,
            top: 132,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            transform: `translateX(${leftSlide}px)`,
            zIndex: 10,
          }}
        >
          <div
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: 16,
              fontWeight: 800,
              letterSpacing: 2.2,
              color: '#FB7185',
              padding: '6px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              border: '1.5px solid rgba(251, 113, 133, 0.65)',
            }}
          >
            GUARDIAN COMMAND
          </div>
          <DeviceFrame
            src={parentClipSrc}
            width={432}
            rotateY={0}
            playbackRate={playbackRate}
            glowColor="rgba(251, 113, 133, 0.36)"
          />
        </DimWhenInactive>

        {/* Center Live Sync Badge */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 500,
            transform: 'translate(-50%, -50%)',
            padding: '14px 22px',
            borderRadius: 16,
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
            border: '2px solid #38BDF8',
            boxShadow: '0 0 36px rgba(56, 189, 248, 0.35)',
            fontFamily: 'Inter, sans-serif',
            fontSize: 17,
            fontWeight: 800,
            letterSpacing: 1.5,
            color: '#F8FAFC',
            textAlign: 'center',
            zIndex: 12,
          }}
        >
          ⇄ AUTO GAME GUARD
        </div>

        {/* Right Phone: Child Device (Animated Game Lock + Background Tracking) */}
        <DimWhenInactive
          active={rightActive}
          style={{
            position: 'absolute',
            right: 280,
            top: 132,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            transform: `translateX(${rightSlide}px)`,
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
              border: '1.5px solid rgba(56, 189, 248, 0.65)',
            }}
          >
            CHILD DEVICE
          </div>
          <ChildGameLockPhone width={432} />
        </DimWhenInactive>

        {/* SyncPulses */}
        <SyncPulse fromFrame={f(2.4)} direction="left-to-right" color="#FB7185" y={480} />
        <SyncPulse fromFrame={f(6.4)} direction="right-to-left" color="#38BDF8" y={480} />
      </FocusCamera>

      {/* Sound Effects: Save policy pop -> Roblox tap -> Game Locked notification -> Dashboard sync */}
      <Sequence from={f(2.4)}>
        <Audio src={staticFile('sfx/pop.wav')} volume={0.85} />
      </Sequence>
      <Sequence from={f(3.7)}>
        <Audio src={staticFile('notification.wav')} volume={0.9} />
      </Sequence>
      <Sequence from={f(6.4)}>
        <Audio src={staticFile('sfx/pop.wav')} volume={0.85} />
      </Sequence>

      <BottomCaptionBar text={caption} accentColor={captionColor} />
    </AbsoluteFill>
  );
};
