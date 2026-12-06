import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { CameraMotionPreset, CinematicCameraStage } from './CinematicCameraStage';
import { DeviceFrame } from './DeviceFrame';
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
}

export interface NotificationBannerSpec {
  src: string;
  startSec: number;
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
  highlights?: string[];
  floatingBadges?: FloatingCalloutSpec[];
  sideMaterials?: SideMaterialSpec[];
  notificationBanner?: NotificationBannerSpec;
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
  highlights = [],
  floatingBadges = [],
  sideMaterials = [],
  notificationBanner,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ringRotate = frame * 0.45;
  const nowSec = frame / fps;

  // Active side material card (e.g. Scene 04 Snaplist + Math Proof preview beside phone)
  const activeMaterial = sideMaterials.find((m) => nowSec >= m.startSec && nowSec <= m.endSec);

  // Real OS notification banner drop-in (e.g. Scene 05 Focus Complete push notification)
  const notifStartFrame = notificationBanner ? Math.round(notificationBanner.startSec * fps) : 99999;
  const notifVisible = Boolean(notificationBanner && frame >= notifStartFrame);
  const notifSpring = notifVisible
    ? spring({
        frame: Math.max(0, frame - notifStartFrame),
        fps,
        config: { damping: 13, stiffness: 150 },
      })
    : 0;

  const phoneBlock = (
    <div
      style={{
        flex: '0 0 560px',
        height: 980,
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
          {/* Animated orbital accent ring behind device */}
          <div
            style={{
              position: 'absolute',
              width: 590,
              height: 590,
              borderRadius: '50%',
              border: `1.5px dashed ${accentColor}42`,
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
            width={408}
            playbackRate={playbackRate}
            glowColor={glowColor}
          />
          {/* 3D Pop-out floating UI callouts + 16x16 animated pixel icons outside bezel */}
          <FloatingPopoutBadges badges={floatingBadges} />
        </div>
      </CinematicCameraStage>

      {/* Real OS Push Notification Banner Drop-In (e.g. promo-video/public/notification.jpeg) */}
      {notifVisible && notificationBanner ? (
        <div
          style={{
            position: 'absolute',
            top: 42,
            left: '50%',
            width: 500,
            transform: `translate(-50%, ${interpolate(notifSpring, [0, 1], [-120, 0])}px) scale(${interpolate(notifSpring, [0, 1], [0.86, 1])})`,
            opacity: notifSpring,
            zIndex: 24,
            borderRadius: 22,
            padding: 6,
            background: 'rgba(15, 23, 42, 0.88)',
            border: '1.5px solid rgba(52, 211, 153, 0.78)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.72), 0 0 38px rgba(52, 211, 153, 0.36)',
          }}
        >
          <div
            style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: 11,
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
        gap: 24,
        paddingLeft: phoneSide === 'left' ? 54 : 0,
        paddingRight: phoneSide === 'right' ? 54 : 0,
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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 2 }}>
          {highlights.map((item, idx) => {
            const chipEnter = spring({
              frame: Math.max(0, frame - 10 - idx * 5),
              fps,
              config: { damping: 14, stiffness: 135 },
            });
            return (
              <div
                key={item}
                style={{
                  opacity: chipEnter,
                  transform: `translateY(${interpolate(chipEnter, [0, 1], [18, 0])}px)`,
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
                    fontSize: 18,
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

      {/* Sleek Side Material Preview Card (e.g. Snaplist photo / Math Homework Proof beside phone!) */}
      {activeMaterial ? (() => {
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
        const floatY = Math.sin(frame / 14) * 5;
        return (
          <div
            style={{
              marginTop: 10,
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 22,
              opacity: matIn * matOut,
              transform: `translateY(${interpolate(matIn, [0, 1], [28, 0]) + floatY}px) scale(${interpolate(matIn, [0, 1], [0.88, 1])})`,
              padding: 14,
              borderRadius: 20,
              backgroundColor: 'rgba(15, 23, 42, 0.84)',
              border: `1.5px solid ${cardColor}88`,
              boxShadow: `0 20px 50px rgba(0,0,0,0.55), 0 0 36px ${cardColor}30`,
              maxWidth: 680,
            }}
          >
            <div
              style={{
                width: 240,
                height: 210,
                borderRadius: 12,
                overflow: 'hidden',
                border: '1px solid rgba(255,255,255,0.2)',
                backgroundColor: '#FFFFFF',
                flexShrink: 0,
              }}
            >
              <Img
                src={staticFile(activeMaterial.src)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 12 }}>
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
                REAL UPLOADED MATERIAL ➔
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
                    fontSize: 16,
                    color: '#CBD5E1',
                    lineHeight: 1.4,
                  }}
                >
                  {activeMaterial.sublabel}
                </div>
              ) : null}
            </div>
          </div>
        );
      })() : null}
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
      {/* Oversized monumental background typography behind the 3D phone (zIndex: 1) */}
      <BackgroundKineticWord
        word={backgroundWord}
        direction={phoneSide === 'right' ? 'left' : 'right'}
      />
      <AbsoluteFill
        style={{
          padding: '0 108px',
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
    </AbsoluteFill>
  );
};
