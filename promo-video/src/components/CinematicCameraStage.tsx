import React, { createContext, useContext } from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export type CameraMotionPreset =
  | 'macro-pan-down'
  | 'tilt-glide-left'
  | 'tilt-glide-right'
  | 'zoom-pop-out'
  | 'dual-phone-orbit'
  | 'scroll-follow';

interface CameraGlareState {
  /** Normalized -1..1 shift driven by live camera rotateY + translateX */
  glareShift: number;
  /** Live camera parallax offset for foreground 3D floating badges */
  parallaxX: number;
  parallaxY: number;
}

const CameraGlareContext = createContext<CameraGlareState>({
  glareShift: 0,
  parallaxX: 0,
  parallaxY: 0,
});

export function useCameraGlare(): CameraGlareState {
  return useContext(CameraGlareContext);
}

interface CinematicCameraStageProps {
  preset: CameraMotionPreset;
  /** Direction for momentum whip-in / whip-out */
  whipDirection?: 'left' | 'right';
  children: React.ReactNode;
}

const smoothEase = Easing.inOut(Easing.cubic);

/**
 * Apple Keynote / iPhone Commercial continuous camera engine.
 * Drives smooth keyframed scale, translateX, translateY, rotateX, rotateY
 * with perspective(1200px) + momentum whip-slides on scene enter/exit,
 * and broadcasts live glareShift & parallax offsets to DeviceFrame and pop-out badges.
 */
export const CinematicCameraStage: React.FC<CinematicCameraStageProps> = ({
  preset,
  whipDirection = 'right',
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const p = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  const dir = whipDirection === 'right' ? 1 : -1;

  // Momentum whip-entry (first 14 frames) and whip-exit (last 12 frames)
  const whipInSpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.85 },
  });
  const whipInX = interpolate(whipInSpring, [0, 1], [dir * 130, 0]);
  const whipInRotY = interpolate(whipInSpring, [0, 1], [-dir * 18, 0]);

  const exitStart = Math.max(0, durationInFrames - 12);
  const whipOutProgress = interpolate(frame, [exitStart, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.in(Easing.cubic),
  });
  const whipOutX = whipOutProgress * (-dir * 150);
  const whipOutRotY = whipOutProgress * (dir * 20);
  const whipOutScale = 1 - whipOutProgress * 0.08;

  // Compute continuous keyframed camera curve per preset
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let rx = 0;
  let ry = 0;

  switch (preset) {
    case 'macro-pan-down': {
      // Follow-the-Action Gliding:
      // 0% -> 18%: zoom into upper half (1.42x, phone pushed down +125px so top fills frame)
      // 18% -> 76%: glide phone smoothly upward (+125px -> -115px) tracking interaction down the screen
      // 76% -> 100%: pull back out smoothly to full-device hero view (1.02x, 0px)
      scale = interpolate(p, [0, 0.16, 0.52, 0.78, 1], [1.08, 1.42, 1.38, 1.24, 1.02], {
        easing: smoothEase,
      });
      ty = interpolate(p, [0, 0.16, 0.52, 0.78, 1], [50, 130, 15, -110, -8], {
        easing: smoothEase,
      });
      tx = interpolate(p, [0, 0.35, 0.75, 1], [18, -14, 10, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.3, 0.7, 1], [-12, -5, 7, 3], { easing: smoothEase });
      rx = interpolate(p, [0, 0.4, 0.8, 1], [4, 2, -3, 1], { easing: smoothEase });
      break;
    }

    case 'tilt-glide-left': {
      scale = interpolate(p, [0, 0.22, 0.65, 1], [1.06, 1.32, 1.26, 1.04], { easing: smoothEase });
      tx = interpolate(p, [0, 0.25, 0.75, 1], [54, 12, -26, -8], { easing: smoothEase });
      ty = interpolate(p, [0, 0.25, 0.7, 1], [42, 82, -74, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.35, 0.75, 1], [-16, -6, 9, 4], { easing: smoothEase });
      rx = interpolate(p, [0, 0.5, 1], [5, -2, 2], { easing: smoothEase });
      break;
    }

    case 'tilt-glide-right': {
      scale = interpolate(p, [0, 0.22, 0.65, 1], [1.06, 1.34, 1.28, 1.04], { easing: smoothEase });
      tx = interpolate(p, [0, 0.25, 0.75, 1], [-54, -12, 26, 8], { easing: smoothEase });
      ty = interpolate(p, [0, 0.25, 0.7, 1], [38, 92, -68, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.35, 0.75, 1], [16, 6, -9, -4], { easing: smoothEase });
      rx = interpolate(p, [0, 0.5, 1], [5, -2, 2], { easing: smoothEase });
      break;
    }

    case 'zoom-pop-out': {
      // Dramatic macro punch-in (1.48x) gliding out to wide hero composition
      scale = interpolate(p, [0, 0.14, 0.55, 0.85, 1], [1.22, 1.48, 1.32, 1.06, 1.0], {
        easing: smoothEase,
      });
      ty = interpolate(p, [0, 0.16, 0.55, 0.85, 1], [95, 118, -32, -10, 0], {
        easing: smoothEase,
      });
      tx = interpolate(p, [0, 0.45, 1], [-18, 16, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.4, 0.8, 1], [11, -7, 4, 0], { easing: smoothEase });
      rx = interpolate(p, [0, 0.5, 1], [5, -2, 1.5], { easing: smoothEase });
      break;
    }

    case 'dual-phone-orbit': {
      // Smooth wide-stage orbital camera for dual-phone comparison & live sync scenes
      scale = interpolate(p, [0, 0.25, 0.65, 1], [0.96, 1.08, 1.12, 1.01], { easing: smoothEase });
      ty = interpolate(p, [0, 0.35, 0.75, 1], [22, 18, -28, 0], { easing: smoothEase });
      tx = interpolate(p, [0, 0.5, 1], [-18, 18, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.35, 0.72, 1], [-6, 5, -4, 1], { easing: smoothEase });
      rx = interpolate(p, [0, 0.5, 1], [3, -1.5, 1.5], { easing: smoothEase });
      break;
    }

    case 'scroll-follow': {
      // Dynamic angled reading glide for continuous vertical scroll clips
      scale = interpolate(p, [0, 0.2, 0.75, 1], [1.14, 1.36, 1.3, 1.05], { easing: smoothEase });
      ty = interpolate(p, [0, 0.22, 0.78, 1], [72, 95, -75, 0], { easing: smoothEase });
      tx = interpolate(p, [0, 0.5, 1], [-14, 14, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 0.5, 1], [12, -8, 4], { easing: smoothEase });
      rx = interpolate(p, [0, 0.5, 1], [6, 3, 1.5], { easing: smoothEase });
      break;
    }
  }

  // Subtle organic handheld breathe so the camera never freezes for even a single frame
  const breatheY = Math.sin(frame / 16) * 4;
  const breatheRotY = Math.cos(frame / 22) * 1.4;

  const finalScale = scale * whipOutScale;
  const finalTx = tx + whipInX + whipOutX;
  const finalTy = ty + breatheY;
  const finalRx = rx;
  const finalRy = ry + whipInRotY + whipOutRotY + breatheRotY;

  const glareShift = Math.max(-1.2, Math.min(1.2, finalRy / 16 + finalTx / 260));

  return (
    <CameraGlareContext.Provider
      value={{
        glareShift,
        parallaxX: -finalTx * 0.22 - finalRy * 1.4,
        parallaxY: -finalTy * 0.16,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          transform: `perspective(1200px) translate3d(${finalTx}px, ${finalTy}px, 0px) rotateX(${finalRx}deg) rotateY(${finalRy}deg) scale(${finalScale})`,
          transformStyle: 'preserve-3d',
          willChange: 'transform',
        }}
      >
        {children}
      </div>
    </CameraGlareContext.Provider>
  );
};
