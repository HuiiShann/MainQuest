import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { DynamicBackdrop } from './DynamicBackdrop';
import { BottomCaptionBar } from './FocusCamera';
import { BackgroundKineticWord } from './KeynoteTitle';

interface RealUserProofSceneProps {
  proof1Src: string;
  proof2Src: string;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline?: string;
  accentColor?: string;
}

/**
 * Side-by-side vertical video showcase for Real User Proof (with audio).
 * Matches the Keynote-style typography, dynamic aurora backdrop, and smooth
 * staggered spring + gentle float motion of MainQuestShowcase.
 */
export const RealUserProofScene: React.FC<RealUserProofSceneProps> = ({
  proof1Src,
  proof2Src,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  accentColor = '#38BDF8',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const headerEnter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 130 },
  });
  const leftEnter = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 16, stiffness: 115 },
  });
  const rightEnter = spring({
    frame: Math.max(0, frame - 10),
    fps,
    config: { damping: 16, stiffness: 115 },
  });

  const headerY = interpolate(headerEnter, [0, 1], [-24, 0]);
  const headerOpacity = interpolate(headerEnter, [0, 1], [0, 1]);

  const leftY = interpolate(leftEnter, [0, 1], [48, 0]);
  const leftScale = interpolate(leftEnter, [0, 1], [0.94, 1]);
  const leftOpacity = interpolate(leftEnter, [0, 1], [0, 1]);

  const rightY = interpolate(rightEnter, [0, 1], [48, 0]);
  const rightScale = interpolate(rightEnter, [0, 1], [0.94, 1]);
  const rightOpacity = interpolate(rightEnter, [0, 1], [0, 1]);

  const slowZoom = interpolate(frame, [0, durationInFrames], [1.0, 1.022], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const floatLeft = Math.sin(frame / 26) * 4;
  const floatRight = Math.sin(frame / 26 + 1.1) * 4;

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor="rgba(56, 189, 248, 0.30)"
        secondaryColor="rgba(52, 211, 153, 0.28)"
        baseTop="#0D1936"
        baseBottom="#0A1328"
      />
      <BackgroundKineticWord word={backgroundWord} direction="right" />

      {/* Compact top title matching DualThemeSplitScene */}
      <div
        style={{
          position: 'absolute',
          top: 30,
          left: 80,
          right: 80,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          zIndex: 6,
          transform: `translateY(${headerY}px)`,
          opacity: headerOpacity,
        }}
      >
        <span
          style={{
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: 3,
            textTransform: 'uppercase',
            color: '#BAE6FD',
            padding: '6px 16px',
            borderRadius: 999,
            backgroundColor: 'rgba(56, 189, 248, 0.16)',
            border: '1px solid rgba(56, 189, 248, 0.55)',
          }}
        >
          {eyebrow}
        </span>
        <span
          style={{
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 44,
            fontWeight: 900,
            letterSpacing: -1.2,
            color: '#F8FAFC',
            textShadow: '0 10px 36px rgba(0,0,0,0.45)',
          }}
        >
          {headline}
        </span>
      </div>

      {/* Side-by-side vertical proof videos with audio */}
      <div
        style={{
          position: 'absolute',
          top: 120,
          bottom: 92,
          left: 120,
          right: 120,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 72,
          zIndex: 10,
        }}
      >
        {/* Left: proof_1 */}
        <div
          style={{
            height: 760,
            aspectRatio: '9 / 16',
            borderRadius: 30,
            overflow: 'hidden',
            backgroundColor: '#0F172A',
            border: '2px solid rgba(56, 189, 248, 0.55)',
            boxShadow:
              '0 30px 80px rgba(0, 0, 0, 0.65), 0 0 46px rgba(56, 189, 248, 0.24)',
            transform: `translateY(${leftY + floatLeft}px) scale(${leftScale * slowZoom})`,
            opacity: leftOpacity,
          }}
        >
          <OffthreadVideo
            src={staticFile(proof1Src)}
            volume={1}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>

        {/* Right: proof_2 */}
        <div
          style={{
            height: 760,
            aspectRatio: '9 / 16',
            borderRadius: 30,
            overflow: 'hidden',
            backgroundColor: '#0F172A',
            border: '2px solid rgba(52, 211, 153, 0.55)',
            boxShadow:
              '0 30px 80px rgba(0, 0, 0, 0.65), 0 0 46px rgba(52, 211, 153, 0.24)',
            transform: `translateY(${rightY + floatRight}px) scale(${rightScale * slowZoom})`,
            opacity: rightOpacity,
          }}
        >
          <OffthreadVideo
            src={staticFile(proof2Src)}
            volume={1}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>
      </div>

      {subline ? <BottomCaptionBar text={subline} accentColor={accentColor} /> : null}
    </AbsoluteFill>
  );
};
