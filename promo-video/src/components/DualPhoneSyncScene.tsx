import React from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec } from './FloatingPopoutBadges';
import {
  BottomCaptionBar,
  DimWhenInactive,
  FocusCamera,
  FocusWindow,
  SyncPulse,
} from './FocusCamera';
import { BackgroundKineticWord } from './KeynoteTitle';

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

/**
 * Ultra-readable Dual-Phone Live Sync Stage:
 * - Large 472px phones (1.5x bigger, gently cropped at bottom to maximize upper/mid UI readability)
 * - FocusCamera smoothly zooms 1.56x onto whichever phone is active in each beat
 * - DimWhenInactive softens the idle phone so judges' eyes go straight to readable text
 * - SyncPulse animates glowing packets travelling between Guardian & Child phones
 * - BottomCaptionBar explains every beat in crisp 28px text outside the zoom stage
 */
export const DualPhoneSyncScene: React.FC<DualPhoneSyncSceneProps> = ({
  leftClipSrc,
  rightClipSrc,
  backgroundWord,
  leftLabel,
  rightLabel,
  leftColor,
  rightColor,
  eyebrow,
  headline,
  accentColor,
  centerBadge,
  playbackRate = 1.15,
  stepPills = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const leftSlide = interpolate(enter, [0, 1], [-55, 0]);
  const rightSlide = interpolate(enter, [0, 1], [55, 0]);

  // 3 clear, focused steps across the 11.6s scene with gentle 1.13x zoom so bottom buttons stay visible:
  const f = (sec: number) => Math.round(sec * fps);

  const focuses: FocusWindow[] = [
    { from: f(0.6), to: f(3.3), x: 520, y: 575, scale: 1.13 }, // 1. Parents set reward
    { from: f(3.3), to: f(6.4), x: 1400, y: 575, scale: 1.13 }, // 2. Child claims reward only
    { from: f(6.4), to: Math.min(durationInFrames - 18, f(10.8)), x: 1400, y: 585, scale: 1.14 }, // 3. Child requests own reward
  ];

  const isEstablishing = frame < f(0.6) || frame >= f(10.8);
  const leftActive = isEstablishing || (frame >= f(0.6) && frame < f(3.3));
  const rightActive = isEstablishing || (frame >= f(3.3) && frame < f(10.8));

  let caption = 'Guardian Command Center & Child Reward Store stay synced in real time.';
  let captionColor = accentColor;
  if (frame >= f(0.6) && frame < f(3.3)) {
    caption = '1. Parents set a new reward: "Extra 45m Roblox" (50 coins)';
    captionColor = leftColor;
  } else if (frame >= f(3.3) && frame < f(6.4)) {
    caption = '2. Child claims the reward using earned study coins';
    captionColor = rightColor;
  } else if (frame >= f(6.4) && frame < f(10.8)) {
    caption = '3. Child can also request their own custom reward (e.g. "Weekend Bowling Night")';
    captionColor = rightColor;
  }

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor={`${leftColor}38`}
        secondaryColor={`${rightColor}34`}
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord word={backgroundWord} direction="left" />

      {/* FocusCamera Stage (zooms smoothly onto the active 2x Retina phone) */}
      <FocusCamera focuses={focuses}>
        {/* Compact Top Header so large 472px phones start high & stay super readable */}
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

        {/* Left BIG Phone (Guardian Rewards) */}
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
              color: leftColor,
              padding: '6px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              border: `1.5px solid ${leftColor}99`,
            }}
          >
            {leftLabel}
          </div>
          <DeviceFrame
            src={leftClipSrc}
            width={432}
            rotateY={0}
            playbackRate={playbackRate}
            glowColor={`${leftColor}48`}
          />
        </DimWhenInactive>

        {/* Center Live Sync Pill */}
        {centerBadge ? (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: 500,
              transform: 'translate(-50%, -50%)',
              padding: '14px 24px',
              borderRadius: 16,
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              border: `2px solid ${accentColor}`,
              boxShadow: `0 0 36px ${accentColor}50`,
              fontFamily: 'Inter, sans-serif',
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 1.6,
              color: '#F8FAFC',
              textAlign: 'center',
              zIndex: 12,
            }}
          >
            {centerBadge}
          </div>
        ) : null}

        {/* Right BIG Phone (Child Reward Store) */}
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
              color: rightColor,
              padding: '6px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              border: `1.5px solid ${rightColor}99`,
            }}
          >
            {rightLabel}
          </div>
          <DeviceFrame
            src={rightClipSrc}
            width={432}
            rotateY={0}
            playbackRate={playbackRate}
            glowColor={`${rightColor}48`}
          />
        </DimWhenInactive>

        {/* Animated Data Sync Pulses travelling between Guardian & Child phones */}
        <SyncPulse fromFrame={f(3.0)} direction="left-to-right" color={leftColor} y={480} />
        <SyncPulse fromFrame={f(8.6)} direction="right-to-left" color={rightColor} y={480} />
      </FocusCamera>

      {/* Notification & Reward Claim Sound Effects */}
      <Sequence from={f(3.0)}>
        <Audio src={staticFile('notification.wav')} volume={0.85} />
      </Sequence>
      <Sequence from={f(4.9)}>
        <Audio src={staticFile('sfx/coin.wav')} volume={0.9} />
      </Sequence>
      <Sequence from={f(8.6)}>
        <Audio src={staticFile('notification.wav')} volume={0.85} />
      </Sequence>

      {/* Fixed Bottom High-Contrast Caption Bar (never distorted by zoom, >= 60px safe margins) */}
      <BottomCaptionBar text={caption} accentColor={captionColor} />
    </AbsoluteFill>
  );
};
