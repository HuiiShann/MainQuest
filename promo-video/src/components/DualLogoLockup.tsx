import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { DynamicBackdrop } from './DynamicBackdrop';
import { BackgroundKineticWord } from './KeynoteTitle';

interface DualLogoLockupProps {
  eyebrow: string;
  headline: string;
  subline: string;
  backgroundWord?: string;
  variant: 'intro' | 'outro';
  logoMode?: 'video' | 'static';
}

const BLUE_HOLD_FRAME = 148; // ~4.93s (logo-anim-blue.mp4 is 5.04s -> freezes seamlessly on final frame)
const PINK_HOLD_FRAME = 176; // ~5.87s (logo-anim-pink.mp4 is 6.00s -> freezes seamlessly on final frame)

const StaticDualLogoLockup: React.FC<Omit<DualLogoLockupProps, 'logoMode'>> = ({
  eyebrow,
  headline,
  subline,
  backgroundWord = 'MAINQUEST',
  variant,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const titleSlam = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120, mass: 0.85 },
  });
  const wordmarkScale =
    variant === 'intro'
      ? interpolate(titleSlam, [0, 1], [2.45, 1])
      : interpolate(titleSlam, [0, 1], [0.85, 1]);
  const wordmarkOpacity = interpolate(frame, [0, 9], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const logoEnter = spring({
    frame: Math.max(0, frame - (variant === 'intro' ? 11 : 4)),
    fps,
    config: { damping: 12, stiffness: 135, mass: 0.85 },
  });
  const leftSlide = interpolate(logoEnter, [0, 1], [-95, 0]);
  const rightSlide = interpolate(logoEnter, [0, 1], [95, 0]);
  const logoScale = interpolate(logoEnter, [0, 1], [0.76, 1]);

  const sloganSpring = spring({
    frame: Math.max(0, frame - (variant === 'intro' ? 20 : 10)),
    fps,
    config: { damping: 16, stiffness: 125 },
  });
  const sublineSpring = spring({
    frame: Math.max(0, frame - (variant === 'intro' ? 26 : 16)),
    fps,
    config: { damping: 18, stiffness: 120 },
  });

  const floatBlue = Math.sin(frame / 13) * 7;
  const floatPink = Math.sin(frame / 13 + Math.PI) * 7;
  const stageScale = interpolate(frame, [0, durationInFrames], [1.0, 1.05]);

  const fadeOut =
    variant === 'outro'
      ? interpolate(frame, [durationInFrames - 18, durationInFrames], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  return (
    <AbsoluteFill style={{ backgroundColor: '#090A0F' }}>
      <AbsoluteFill style={{ opacity: fadeOut }}>
        <DynamicBackdrop
          primaryColor="rgba(56, 189, 248, 0.34)"
          secondaryColor="rgba(244, 114, 182, 0.32)"
          baseTop="#101A36"
          baseBottom="#16112B"
        />
        <BackgroundKineticWord
          word={backgroundWord}
          direction={variant === 'intro' ? 'left' : 'right'}
        />

        {variant === 'intro' ? (
          <div
            style={{
              position: 'absolute',
              top: 26,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10,
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: 1.2,
              color: '#CBD5E1',
              padding: '7px 20px',
              borderRadius: 999,
              backgroundColor: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
              whiteSpace: 'nowrap',
            }}
          >
            Remark: Built from Screen Recordings · AI-Generated Keynotes
          </div>
        ) : null}

        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: '0 96px',
            zIndex: 5,
            transform: `scale(${stageScale})`,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 30 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 42,
                opacity: logoEnter,
                transform: `scale(${logoScale})`,
              }}
            >
              <div
                style={{
                  width: 244,
                  height: 244,
                  borderRadius: 48,
                  padding: 16,
                  background:
                    'linear-gradient(145deg, rgba(30, 41, 59, 0.88) 0%, rgba(15, 23, 42, 0.94) 100%)',
                  border: '2px solid rgba(56, 189, 248, 0.65)',
                  boxShadow:
                    '0 28px 75px rgba(0, 0, 0, 0.58), 0 0 85px rgba(56, 189, 248, 0.38)',
                  transform: `translateX(${leftSlide}px) translateY(${floatBlue}px) perspective(1000px) rotateY(8deg)`,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Img
                  src={staticFile('logo-blue.png')}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>

              <div
                style={{
                  width: 3,
                  height: 112,
                  borderRadius: 999,
                  background:
                    'linear-gradient(180deg, rgba(56,189,248,0) 0%, rgba(226,232,240,0.68) 50%, rgba(244,114,182,0) 100%)',
                }}
              />

              <div
                style={{
                  width: 244,
                  height: 244,
                  borderRadius: 48,
                  padding: 16,
                  background:
                    'linear-gradient(145deg, rgba(64, 28, 60, 0.86) 0%, rgba(30, 16, 38, 0.94) 100%)',
                  border: '2px solid rgba(244, 114, 182, 0.65)',
                  boxShadow:
                    '0 28px 75px rgba(0, 0, 0, 0.58), 0 0 85px rgba(244, 114, 182, 0.38)',
                  transform: `translateX(${rightSlide}px) translateY(${floatPink}px) perspective(1000px) rotateY(-8deg)`,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Img
                  src={staticFile('logo-pink.png')}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
            </div>

            <div
              style={{
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                fontSize: 96,
                fontWeight: 900,
                letterSpacing: -3,
                lineHeight: 1,
                opacity: wordmarkOpacity,
                transform: `scale(${wordmarkScale})`,
                background: 'linear-gradient(90deg, #38BDF8 0%, #F8FAFC 50%, #F472B6 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              MainQuest
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                textAlign: 'center',
              }}
            >
              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    transform: `translateY(${interpolate(sloganSpring, [0, 1], [115, 0])}%)`,
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: 16,
                    fontWeight: 700,
                    letterSpacing: 3.8,
                    textTransform: 'uppercase',
                    color: variant === 'intro' ? '#38BDF8' : '#F472B6',
                    padding: '7px 18px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.16)',
                  }}
                >
                  {eyebrow}
                </div>
              </div>

              <div style={{ overflow: 'hidden', paddingBottom: 4 }}>
                <div
                  style={{
                    transform: `translateY(${interpolate(sloganSpring, [0, 1], [115, 0])}%)`,
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: variant === 'intro' ? 66 : 58,
                    fontWeight: 900,
                    letterSpacing: variant === 'intro' ? 5 : 2.5,
                    lineHeight: 1.1,
                    color: '#F8FAFC',
                    textShadow: '0 10px 40px rgba(0,0,0,0.45)',
                    maxWidth: 1320,
                  }}
                >
                  {headline}
                </div>
              </div>

              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    transform: `translateY(${interpolate(sublineSpring, [0, 1], [115, 0])}%)`,
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: 25,
                    fontWeight: 500,
                    color: '#CBD5E1',
                    maxWidth: 920,
                    lineHeight: 1.4,
                  }}
                >
                  {subline}
                </div>
              </div>
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const DualLogoLockup: React.FC<DualLogoLockupProps> = ({
  eyebrow,
  headline,
  subline,
  backgroundWord = 'MAINQUEST',
  variant,
  logoMode = 'video',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  if (logoMode === 'static') {
    return (
      <StaticDualLogoLockup
        eyebrow={eyebrow}
        headline={headline}
        subline={subline}
        backgroundWord={backgroundWord}
        variant={variant}
      />
    );
  }

  const isOutro = variant === 'outro';

  // Sleek portal entrance spring + gentle continuous camera push-in
  const portalEnter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.85 },
  });
  const leftSlide = interpolate(portalEnter, [0, 1], [-64, 0]);
  const rightSlide = interpolate(portalEnter, [0, 1], [64, 0]);

  // Subtle Apple Keynote push-in capped safely inside 1920x1080 frame (zero edge clipping)
  const cameraScale = isOutro
    ? interpolate(frame, [0, durationInFrames], [1.0, 1.045], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : interpolate(frame, [0, durationInFrames], [0.99, 1.035], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

  // Glow intensity swells cleanly right as both 3D wireframes morph to 2D logos around 3.5s (frame 105)
  const morphPulse = interpolate(frame, [88, 108, 132], [0.72, 1.15, 0.92], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Top eyebrow appears right away; bottom completed lockup rises smoothly in sync with the 3.5s morph
  const topReveal = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: 16, stiffness: 130 },
  });
  const lockupDelay = Math.round(3.3 * fps);
  const bottomReveal = spring({
    frame: Math.max(0, frame - lockupDelay),
    fps,
    config: { damping: 15, stiffness: 120 },
  });

  // Smooth diagonal glass specular sheen gliding subtly across both portrait cards
  const glarePos = interpolate(frame, [0, durationInFrames], [28, 72], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Ending holds the completed lockup cleanly for ~1.5s, then fades smoothly to Deep Space Black (#090A0F)
  const outroFade = isOutro
    ? interpolate(frame, [durationInFrames - 20, durationInFrames], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 1;

  // 9:16 portrait portal dimensions on 1920x1080 canvas (grander for ending)
  const cardWidth = isOutro ? 432 : 405;
  const cardHeight = isOutro ? 768 : 720;

  return (
    <AbsoluteFill style={{ backgroundColor: '#090A0F' }}>
      <AbsoluteFill style={{ opacity: outroFade }}>
        {/* Deep Space Black (#090A0F) with subtle electric-blue (left) & neon-pink (right) ambient auras */}
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(circle at 28% 50%, rgba(56, 189, 248, 0.22) 0%, rgba(9, 10, 15, 0) 48%), radial-gradient(circle at 72% 50%, rgba(244, 114, 182, 0.22) 0%, rgba(9, 10, 15, 0) 48%), #090A0F',
          }}
        />
        {/* Subtle technical dot grid */}
        <AbsoluteFill
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            opacity: 0.45,
          }}
        />

        {/* Monumental background kinetic typography behind portals (zIndex: 1) */}
        <BackgroundKineticWord
          word={backgroundWord}
          direction={isOutro ? 'right' : 'left'}
        />

        {/* Main Dual-Portal Stage */}
        <AbsoluteFill
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: isOutro ? '34px 96px 38px' : '42px 96px 46px',
            zIndex: 5,
            transform: `scale(${cameraScale})`,
          }}
        >
          {/* Crisp Top Eyebrow Pill */}
          <div style={{ overflow: 'hidden' }}>
            <div
              style={{
                transform: `translateY(${interpolate(topReveal, [0, 1], [115, 0])}%)`,
                opacity: topReveal,
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: 4.2,
                textTransform: 'uppercase',
                color: isOutro ? '#F9A8D4' : '#7DD3FC',
                padding: '7px 22px',
                borderRadius: 999,
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                border: `1px solid ${isOutro ? 'rgba(244, 114, 182, 0.36)' : 'rgba(56, 189, 248, 0.36)'}`,
                boxShadow: '0 8px 28px rgba(0, 0, 0, 0.45)',
              }}
            >
              {eyebrow}
            </div>
          </div>

          {/* Side-by-Side 9:16 Dual-Portal Cards (Blue Left | Pink Right) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: isOutro ? 64 : 74,
              opacity: portalEnter,
            }}
          >
            {/* LEFT PORTAL: logo-anim-blue.mp4 + Seamless Freeze-Hold on Final Frame */}
            <div
              style={{
                width: cardWidth,
                height: cardHeight,
                borderRadius: 28,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: '#070B14',
                border: '1.5px solid rgba(56, 189, 248, 0.56)',
                boxShadow: `0 32px 90px rgba(0, 0, 0, 0.82), 0 0 ${Math.round(86 * morphPulse)}px rgba(56, 189, 248, 0.42), inset 0 1px 2px rgba(255, 255, 255, 0.24)`,
                transform: `translateX(${leftSlide}px) perspective(1200px) rotateY(4.5deg)`,
              }}
            >
              {frame < BLUE_HOLD_FRAME ? (
                <Sequence from={0} durationInFrames={BLUE_HOLD_FRAME} layout="none">
                  <OffthreadVideo
                    src={staticFile('logo-anim-blue.mp4')}
                    muted
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </Sequence>
              ) : (
                <Img
                  src={staticFile('logo-anim-blue-last.png')}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  borderRadius: 28,
                  background: `linear-gradient(125deg, rgba(255,255,255,0) ${glarePos - 24}%, rgba(255,255,255,0.10) ${glarePos}%, rgba(255,255,255,0) ${glarePos + 24}%)`,
                  mixBlendMode: 'screen',
                }}
              />
            </div>

            {/* Sleek Glowing Center Energy Divider */}
            <div
              style={{
                width: 2,
                height: Math.round(cardHeight * 0.48),
                borderRadius: 999,
                background:
                  'linear-gradient(180deg, rgba(56,189,248,0) 0%, rgba(56,189,248,0.65) 35%, rgba(248,250,252,0.85) 50%, rgba(244,114,182,0.65) 65%, rgba(244,114,182,0) 100%)',
                boxShadow: `0 0 ${Math.round(24 * morphPulse)}px rgba(167, 139, 250, 0.55)`,
                opacity: 0.78,
              }}
            />

            {/* RIGHT PORTAL: logo-anim-pink.mp4 + Seamless Freeze-Hold on Final Frame */}
            <div
              style={{
                width: cardWidth,
                height: cardHeight,
                borderRadius: 28,
                overflow: 'hidden',
                position: 'relative',
                backgroundColor: '#120814',
                border: '1.5px solid rgba(244, 114, 182, 0.56)',
                boxShadow: `0 32px 90px rgba(0, 0, 0, 0.82), 0 0 ${Math.round(86 * morphPulse)}px rgba(244, 114, 182, 0.42), inset 0 1px 2px rgba(255, 255, 255, 0.24)`,
                transform: `translateX(${rightSlide}px) perspective(1200px) rotateY(-4.5deg)`,
              }}
            >
              {frame < PINK_HOLD_FRAME ? (
                <Sequence from={0} durationInFrames={PINK_HOLD_FRAME} layout="none">
                  <OffthreadVideo
                    src={staticFile('logo-anim-pink.mp4')}
                    muted
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </Sequence>
              ) : (
                <Img
                  src={staticFile('logo-anim-pink-last.png')}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  borderRadius: 28,
                  background: `linear-gradient(125deg, rgba(255,255,255,0) ${100 - glarePos - 24}%, rgba(255,255,255,0.10) ${100 - glarePos}%, rgba(255,255,255,0) ${100 - glarePos + 24}%)`,
                  mixBlendMode: 'screen',
                }}
              />
            </div>
          </div>

          {/* Synchronized Bottom Brand Lockup */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
              textAlign: 'center',
            }}
          >
            <div style={{ overflow: 'hidden' }}>
              <div
                style={{
                  transform: `translateY(${interpolate(bottomReveal, [0, 1], [115, 0])}%)`,
                  opacity: bottomReveal,
                  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                  fontSize: isOutro ? 34 : 30,
                  fontWeight: 900,
                  letterSpacing: 5,
                  textTransform: 'uppercase',
                  background: 'linear-gradient(90deg, #38BDF8 0%, #F8FAFC 50%, #F472B6 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                {headline}
              </div>
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div
                style={{
                  transform: `translateY(${interpolate(bottomReveal, [0, 1], [115, 0])}%)`,
                  opacity: bottomReveal * 0.9,
                  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                  fontSize: 19,
                  fontWeight: 500,
                  color: '#CBD5E1',
                  letterSpacing: 0.4,
                }}
              >
                {subline}
              </div>
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
