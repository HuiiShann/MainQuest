import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec } from './FloatingPopoutBadges';
import { BottomCaptionBar, DimWhenInactive, FocusCamera, FocusWindow } from './FocusCamera';
import { BackgroundKineticWord } from './KeynoteTitle';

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

/**
 * Large, Readable Dual-Theme Split Showcase (Deep Blue vs Pixel Pink):
 * Flows directly into the Blue/Pink Dual-Portal Ending Logo!
 */
export const DualThemeSplitScene: React.FC<DualThemeSplitSceneProps> = ({
  blueClipSrc,
  pinkClipSrc,
  backgroundWord,
  eyebrow,
  headline,
  playbackRate = 2.15,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const f = (sec: number) => Math.round(sec * fps);

  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 118 } });
  const leftX = interpolate(enter, [0, 1], [-55, 0]);
  const rightX = interpolate(enter, [0, 1], [55, 0]);

  // Both themes shown side-by-side with NO zoom / focus effect (per feedback) - just a calm, clear comparison
  const focuses: FocusWindow[] = [];
  const blueActive = true;
  const pinkActive = true;
  void durationInFrames;

  const caption = 'Switch seamlessly between Deep Blue & Pixel Pink themes — every Child & Guardian screen';
  const captionColor = '#A78BFA';

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(56, 189, 248, 0.32)"
        secondaryColor="rgba(244, 114, 182, 0.32)"
        baseTop="#0D1936"
        baseBottom="#1B102E"
      />
      <BackgroundKineticWord word={backgroundWord} direction="right" />

      <FocusCamera focuses={focuses}>
        {/* Compact top title so two HUGE 456px phones sit high & crystal-clear */}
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
              color: '#C4B5FD',
              padding: '5px 14px',
              borderRadius: 999,
              backgroundColor: 'rgba(167, 139, 250, 0.16)',
              border: '1px solid rgba(167, 139, 250, 0.55)',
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

        {/* Left: Deep Blue Badge + Huge 456px Blue Theme Phone */}
        <DimWhenInactive
          active={blueActive}
          style={{
            position: 'absolute',
            left: 118,
            top: 138,
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            transform: `translateX(${leftX}px)`,
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 116,
                height: 116,
                borderRadius: 26,
                padding: 10,
                background: 'rgba(15, 23, 42, 0.92)',
                border: '2px solid rgba(56, 189, 248, 0.65)',
                boxShadow: '0 18px 46px rgba(56, 189, 248, 0.36)',
              }}
            >
              <Img
                src={staticFile('logo-blue.png')}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <span
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: 2.4,
                color: '#38BDF8',
              }}
            >
              DEEP BLUE
            </span>
          </div>

          <DeviceFrame
            src={blueClipSrc}
            width={456}
            rotateY={3}
            playbackRate={playbackRate}
            glowColor="rgba(56, 189, 248, 0.36)"
          />
        </DimWhenInactive>

        {/* Right: Huge 456px Pink Theme Phone + Pixel Pink Badge */}
        <DimWhenInactive
          active={pinkActive}
          style={{
            position: 'absolute',
            right: 118,
            top: 138,
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            transform: `translateX(${rightX}px)`,
            zIndex: 10,
          }}
        >
          <DeviceFrame
            src={pinkClipSrc}
            width={456}
            rotateY={-3}
            playbackRate={playbackRate}
            glowColor="rgba(244, 114, 182, 0.36)"
          />

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 116,
                height: 116,
                borderRadius: 26,
                padding: 10,
                background: 'rgba(48, 20, 46, 0.92)',
                border: '2px solid rgba(244, 114, 182, 0.65)',
                boxShadow: '0 18px 46px rgba(244, 114, 182, 0.36)',
              }}
            >
              <Img
                src={staticFile('logo-pink.png')}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <span
              style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: 2.4,
                color: '#F472B6',
              }}
            >
              PIXEL PINK
            </span>
          </div>
        </DimWhenInactive>
      </FocusCamera>

      <BottomCaptionBar text={caption} accentColor={captionColor} />
    </AbsoluteFill>
  );
};
