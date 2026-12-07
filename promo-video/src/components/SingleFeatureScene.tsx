import React from 'react';
import { AbsoluteFill, Audio, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame, JumpCutSpec } from './DeviceFrame';
import { DynamicBackdrop } from './DynamicBackdrop';
import { FloatingCalloutSpec, FloatingPopoutBadges } from './FloatingPopoutBadges';
import { BackgroundKineticWord, KeynoteTitle } from './KeynoteTitle';

export interface SideMaterialSpec {
  src: string;
  label: string;
  sublabel?: string;
  startSec: number;
  endSec: number;
  accentColor?: string;
  /** Show as a big centred lightbox (readable close-up) instead of the small side card */
  lightbox?: boolean;
  /** Source-pixel crop window used by the lightbox (natural size defaults to 1080x540) */
  crop?: { x: number; y: number; w: number; h: number };
  naturalSize?: { w: number; h: number };
}

/** Typewriter step caption that explains what the finger is doing right now */
export interface CaptionSpec {
  startSec: number;
  endSec: number;
  text: string;
  color?: string;
}

export interface NotificationBannerSpec {
  src: string;
  startSec: number;
  audioSrc?: string;
}

export interface SfxCueSpec {
  src: string;
  startSec: number;
  volume?: number;
}

interface SingleFeatureSceneProps {
  clipSrc: string;
  phoneSide: 'left' | 'right';
  cameraMotion: CameraMotionPreset;
  backgroundWord: string;
  eyebrow: string;
  headline: string;
  subline: string;
  accentColor: string;
  glowColor: string;
  playbackRate?: number;
  jumpCut?: JumpCutSpec;
  highlights?: string[];
  floatingBadges?: FloatingCalloutSpec[];
  sideMaterials?: SideMaterialSpec[];
  notificationBanner?: NotificationBannerSpec;
  sfxCues?: SfxCueSpec[];
  captions?: CaptionSpec[];
}

export const SingleFeatureScene: React.FC<SingleFeatureSceneProps> = ({
  clipSrc,
  phoneSide,
  cameraMotion,
  backgroundWord,
  eyebrow,
  headline,
  subline,
  accentColor,
  glowColor,
  playbackRate = 1,
  jumpCut,
  highlights = [],
  floatingBadges = [],
  sideMaterials = [],
  notificationBanner,
  sfxCues = [],
  captions = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ringRotate = frame * 0.45;
  const nowSec = frame / fps;

  // Keep badges strictly on the inner side (toward text column) so they NEVER clip off outer screen edges!
  const safeBadges = floatingBadges.map((b) => {
    const safeX =
      phoneSide === 'right'
        ? Math.min(b.x, -170) // phone is on right -> badges stay on left/inner side
        : Math.max(b.x, 170); // phone is on left -> badges stay on right/inner side
    const safeY = Math.max(-310, Math.min(310, b.y));
    return { ...b, x: safeX, y: safeY };
  });

  const activeMaterial = sideMaterials.find(
    (m) => !m.lightbox && nowSec >= m.startSec && nowSec <= m.endSec,
  );
  const activeLightbox = sideMaterials.find(
    (m) => m.lightbox && nowSec >= m.startSec && nowSec <= m.endSec,
  );
  const activeCaption = captions.find((c) => nowSec >= c.startSec && nowSec < c.endSec);

  const notifStartFrame = notificationBanner ? Math.round(notificationBanner.startSec * fps) : 99999;
  const notifVisible = Boolean(notificationBanner && frame >= notifStartFrame);
  const notifSpring = notifVisible
    ? spring({
        frame: Math.max(0, frame - notifStartFrame),
        fps,
        config: { damping: 13, stiffness: 150 },
      })
    : 0;

  // Big readable phone (456px wide x 988px tall) with 2x Retina 860x1864 video -> crystal-clear UI text!
  const phoneBlock = (
    <div
      style={{
        flex: '0 0 560px',
        height: 1020,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        zIndex: 5,
      }}
    >
      <CinematicCameraStage preset={cameraMotion} whipDirection={phoneSide}>
        <div
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              position: 'absolute',
              width: 600,
              height: 600,
              borderRadius: '50%',
              border: `1.5px dashed ${accentColor}38`,
              transform: `rotate(${ringRotate}deg)`,
            }}
          />
          <div
            style={{
              position: 'absolute',
              width: 560,
              height: 560,
              borderRadius: '50%',
              background: `radial-gradient(circle, ${glowColor} 0%, rgba(15, 23, 42, 0) 70%)`,
              filter: 'blur(26px)',
            }}
          />
          <DeviceFrame
            src={clipSrc}
            width={468}
            playbackRate={playbackRate}
            glowColor={glowColor}
            jumpCut={jumpCut}
          />
        </div>
      </CinematicCameraStage>

      {notificationBanner?.audioSrc ? (
        <Sequence from={notifStartFrame}>
          <Audio src={staticFile(notificationBanner.audioSrc)} volume={1.0} />
        </Sequence>
      ) : null}
      {sfxCues.map((cue, idx) => (
        <Sequence key={`${cue.src}-${idx}`} from={Math.round(cue.startSec * fps)}>
          <Audio src={staticFile(cue.src)} volume={cue.volume ?? 0.85} />
        </Sequence>
      ))}

      {/* Real OS Push Notification Banner Drop-In (safe top margin inside 1080p) */}
      {notifVisible && notificationBanner ? (
        <div
          style={{
            position: 'absolute',
            top: 26,
            left: '50%',
            width: 510,
            transform: `translate(-50%, ${interpolate(notifSpring, [0, 1], [-110, 0])}px) scale(${interpolate(notifSpring, [0, 1], [0.88, 1])})`,
            opacity: notifSpring,
            zIndex: 24,
            borderRadius: 22,
            padding: 6,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1.5px solid rgba(52, 211, 153, 0.82)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.75), 0 0 38px rgba(52, 211, 153, 0.36)',
          }}
        >
          <div
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 2,
              color: '#6EE7B7',
              padding: '2px 10px 5px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                backgroundColor: '#34D399',
                boxShadow: '0 0 8px #34D399',
              }}
            />
            LIVE COMPLETION NOTIFICATION
          </div>
          <Img
            src={staticFile(notificationBanner.src)}
            style={{
              width: '100%',
              borderRadius: 16,
              display: 'block',
            }}
          />
        </div>
      ) : null}
    </div>
  );

  const textBlock = (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
        gap: 22,
        paddingLeft: phoneSide === 'left' ? 56 : 0,
        paddingRight: phoneSide === 'right' ? 56 : 0,
        zIndex: 6,
      }}
    >
      <KeynoteTitle
        eyebrow={eyebrow}
        headline={headline}
        subline={subline}
        align="left"
        maxWidth={820}
        accentColor={accentColor}
      />
      {highlights.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 2 }}>
          {highlights.map((item, idx) => {
            const chipEnter = spring({
              frame: Math.max(0, frame - 8 - idx * 4),
              fps,
              config: { damping: 14, stiffness: 135 },
            });
            return (
              <div
                key={item}
                style={{
                  opacity: chipEnter,
                  transform: `translateY(${interpolate(chipEnter, [0, 1], [16, 0])}px)`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.17)',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                }}
              >
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: accentColor,
                    boxShadow: `0 0 12px ${accentColor}`,
                  }}
                />
                <span
                  style={{
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: 19,
                    fontWeight: 600,
                    color: '#F1F5F9',
                    letterSpacing: 0.2,
                  }}
                >
                  {item}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Keynote Pop-Out Badges positioned cleanly in the text column (ZERO phone screen overlap!) */}
      <FloatingPopoutBadges badges={floatingBadges} inline />

      {/* Sleek Side Material Preview Card (Scene 04 updated snaplist + math proof) */}
      {activeMaterial
        ? (() => {
            const matStartF = Math.round(activeMaterial.startSec * fps);
            const matEndF = Math.round(activeMaterial.endSec * fps);
            const matIn = spring({
              frame: Math.max(0, frame - matStartF),
              fps,
              config: { damping: 13, stiffness: 145 },
            });
            const matOut = interpolate(frame, [matEndF - 8, matEndF], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const cardColor = activeMaterial.accentColor ?? accentColor;
            const floatY = Math.sin(frame / 18) * 2.5;
            const hasCrop = Boolean(activeMaterial.crop);
            const nat = activeMaterial.naturalSize ?? { w: 1080, h: 540 };
            const crop = activeMaterial.crop ?? { x: 0, y: 0, w: nat.w, h: nat.h };
            const thumbW = hasCrop ? 430 : 268;
            const thumbH = hasCrop ? 210 : 200;
            const cropScale = thumbW / crop.w;
            return (
              <div
                style={{
                  marginTop: 8,
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 20,
                  opacity: matIn * matOut,
                  transform: `translateY(${interpolate(matIn, [0, 1], [20, 0]) + floatY}px) scale(${interpolate(matIn, [0, 1], [0.92, 1])})`,
                  padding: 14,
                  borderRadius: 20,
                  backgroundColor: 'rgba(15, 23, 42, 0.90)',
                  border: `1.5px solid ${cardColor}88`,
                  boxShadow: `0 20px 50px rgba(0,0,0,0.55), 0 0 36px ${cardColor}30`,
                  maxWidth: hasCrop ? 810 : 710,
                }}
              >
                <div
                  style={{
                    width: thumbW,
                    height: thumbH,
                    borderRadius: 12,
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.22)',
                    backgroundColor: '#05070B',
                    flexShrink: 0,
                    position: 'relative',
                  }}
                >
                  {hasCrop ? (
                    <Img
                      src={staticFile(activeMaterial.src)}
                      style={{
                        position: 'absolute',
                        left: -crop.x * cropScale,
                        top: -crop.y * cropScale,
                        width: nat.w * cropScale,
                        height: nat.h * cropScale,
                      }}
                    />
                  ) : (
                    <Img
                      src={staticFile(activeMaterial.src)}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 10 }}>
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 13,
                      fontWeight: 800,
                      letterSpacing: 2,
                      color: cardColor,
                      textTransform: 'uppercase',
                    }}
                  >
                    UPLOADED MATERIAL ➔
                  </div>
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 24,
                      fontWeight: 800,
                      color: '#F8FAFC',
                      lineHeight: 1.2,
                    }}
                  >
                    {activeMaterial.label}
                  </div>
                  {activeMaterial.sublabel ? (
                    <div
                      style={{
                        fontFamily: 'Inter, sans-serif',
                        fontSize: 17,
                        color: '#CBD5E1',
                        lineHeight: 1.38,
                      }}
                    >
                      {activeMaterial.sublabel}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })()
        : null}
    </div>
  );

  return (
    <AbsoluteFill>
      <DynamicBackdrop
        primaryColor={glowColor}
        secondaryColor="rgba(99, 102, 241, 0.24)"
        baseTop="#0E1730"
        baseBottom="#121029"
      />
      <BackgroundKineticWord
        word={backgroundWord}
        direction={phoneSide === 'right' ? 'left' : 'right'}
      />
      <AbsoluteFill
        style={{
          padding: '0 84px',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 4,
        }}
      >
        {phoneSide === 'left' ? (
          <>
            {phoneBlock}
            {textBlock}
          </>
        ) : (
          <>
            {textBlock}
            {phoneBlock}
          </>
        )}
      </AbsoluteFill>

      {/* Live step caption (typewriter) - tells the viewer exactly what is being demonstrated */}
      {activeCaption
        ? (() => {
            const capStart = Math.round(activeCaption.startSec * fps);
            const capEnd = Math.round(activeCaption.endSec * fps);
            const capColor = activeCaption.color ?? accentColor;
            const chars = Math.floor(Math.max(0, frame - capStart) * 1.35);
            const shown = activeCaption.text.slice(0, chars);
            const capOpacity =
              interpolate(frame, [capStart, capStart + 6], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }) *
              interpolate(frame, [capEnd - 6, capEnd], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
            return (
              <div
                style={{
                  position: 'absolute',
                  left: phoneSide === 'right' ? 84 : 740,
                  bottom: 52,
                  maxWidth: 960,
                  zIndex: 8,
                  opacity: capOpacity,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 24px',
                  borderRadius: 18,
                  backgroundColor: 'rgba(9, 12, 24, 0.82)',
                  border: `1.5px solid ${capColor}88`,
                  boxShadow: `0 14px 40px rgba(0,0,0,0.5), 0 0 28px ${capColor}30`,
                }}
              >
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 999,
                    backgroundColor: capColor,
                    boxShadow: `0 0 14px ${capColor}`,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
                    fontSize: 27,
                    fontWeight: 700,
                    color: '#F8FAFC',
                    lineHeight: 1.25,
                  }}
                >
                  {shown}
                </span>
              </div>
            );
          })()
        : null}

      {/* Big readable lightbox for uploaded material (e.g. the homework list photo) */}
      {activeLightbox
        ? (() => {
            const lbStart = Math.round(activeLightbox.startSec * fps);
            const lbEnd = Math.round(activeLightbox.endSec * fps);
            const lbIn = spring({
              frame: Math.max(0, frame - lbStart),
              fps,
              config: { damping: 15, stiffness: 120 },
            });
            const lbOut = interpolate(frame, [lbEnd - 10, lbEnd], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const nat = activeLightbox.naturalSize ?? { w: 1080, h: 540 };
            const crop = activeLightbox.crop ?? { x: 0, y: 0, w: nat.w, h: nat.h };
            const boxW = 800;
            const sc = boxW / crop.w;
            const boxH = Math.round(crop.h * sc);
            const lbColor = activeLightbox.accentColor ?? accentColor;
            const centerX = phoneSide === 'right' ? 500 : 1420;
            return (
              <div
                style={{
                  position: 'absolute',
                  left: centerX - boxW / 2 - 20,
                  top: 540 - boxH / 2 - 78,
                  zIndex: 30,
                  opacity: lbIn * lbOut,
                  transform: `scale(${interpolate(lbIn, [0, 1], [0.8, 1])})`,
                  padding: 20,
                  borderRadius: 26,
                  backgroundColor: 'rgba(8, 11, 22, 0.96)',
                  border: `2px solid ${lbColor}`,
                  boxShadow: `0 30px 90px rgba(0,0,0,0.7), 0 0 60px ${lbColor}40`,
                }}
              >
                <div
                  style={{
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 15,
                    fontWeight: 800,
                    letterSpacing: 2.4,
                    color: lbColor,
                    marginBottom: 12,
                  }}
                >
                  UPLOADED MATERIAL ➔ {activeLightbox.label.toUpperCase()}
                </div>
                <div
                  style={{
                    width: boxW,
                    height: boxH,
                    overflow: 'hidden',
                    borderRadius: 14,
                    position: 'relative',
                    backgroundColor: '#000',
                    border: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  <Img
                    src={staticFile(activeLightbox.src)}
                    style={{
                      position: 'absolute',
                      left: -crop.x * sc,
                      top: -crop.y * sc,
                      width: nat.w * sc,
                      height: nat.h * sc,
                    }}
                  />
                </div>
                {activeLightbox.sublabel ? (
                  <div
                    style={{
                      fontFamily: 'Inter, sans-serif',
                      fontSize: 21,
                      color: '#CBD5E1',
                      marginTop: 14,
                      maxWidth: boxW,
                    }}
                  >
                    {activeLightbox.sublabel}
                  </div>
                ) : null}
              </div>
            );
          })()
        : null}
    </AbsoluteFill>
  );
};
