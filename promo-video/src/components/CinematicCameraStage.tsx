import React, { createContext, useContext } from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

export type CameraMotionPreset =
  | 'macro-pan-down'
  | 'tilt-glide-left'
  | 'tilt-glide-right'
  | 'zoom-pop-out'
  | 'dual-phone-orbit'
  | 'scroll-follow';

interface CameraGlareState {
  glareShift: number;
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
  whipDirection?: 'left' | 'right';
  children: React.ReactNode;
}

const smoothEase = Easing.inOut(Easing.cubic);

/**
 * Calm, refined Apple Keynote camera stage (zero dizzy wobble or whip-cuts):
 * Gentle middle-centered push-in (1.00x -> 1.09x) so middle & lower phone controls stay crisp and readable.
 */
export const CinematicCameraStage: React.FC<CinematicCameraStageProps> = ({
  preset,
  children,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const p = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));

  let scale = 1;
  let ty = 0;
  let ry = 0;

  switch (preset) {
    case 'macro-pan-down': {
      // Gentle push-in centered on the MIDDLE of the phone (not stuck at the top!)
      scale = interpolate(p, [0, 0.25, 0.8, 1], [1.0, 1.09, 1.09, 1.02], { easing: smoothEase });
      ty = interpolate(p, [0, 0.3, 0.8, 1], [8, -18, -28, -8], { easing: smoothEase });
      ry = interpolate(p, [0, 1], [-1.5, 1.5], { easing: smoothEase });
      break;
    }
    case 'scroll-follow': {
      // Smooth single-direction slow glide for Victories / Research scroll
      scale = interpolate(p, [0, 0.2, 0.85, 1], [1.0, 1.08, 1.08, 1.02], { easing: smoothEase });
      ty = interpolate(p, [0, 0.85, 1], [10, -26, -12], { easing: smoothEase });
      ry = 0;
      break;
    }
    case 'tilt-glide-left':
    case 'tilt-glide-right': {
      const sign = preset === 'tilt-glide-left' ? -1 : 1;
      scale = interpolate(p, [0, 0.25, 0.8, 1], [1.0, 1.07, 1.07, 1.01], { easing: smoothEase });
      ty = interpolate(p, [0, 0.5, 1], [6, -16, 0], { easing: smoothEase });
      ry = interpolate(p, [0, 1], [sign * 2, -sign * 1.5], { easing: smoothEase });
      break;
    }
    case 'zoom-pop-out': {
      scale = interpolate(p, [0, 0.25, 0.8, 1], [1.0, 1.07, 1.05, 1.01], { easing: smoothEase });
      ty = interpolate(p, [0, 0.5, 1], [4, -10, 0], { easing: smoothEase });
      ry = 0;
      break;
    }
    case 'dual-phone-orbit': {
      scale = 1;
      ty = 0;
      ry = 0;
      break;
    }
  }

  const glareShift = Math.max(-1, Math.min(1, ry / 14));
  const parallaxX = -ry * 0.7;
  const parallaxY = -ty * 0.08;

  return (
    <CameraGlareContext.Provider value={{ glareShift, parallaxX, parallaxY }}>
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          perspective: 1400,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          style={{
            transform: `translate3d(0px, ${ty}px, 0px) rotateY(${ry}deg) scale(${scale})`,
            transformStyle: 'preserve-3d',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            position: 'relative',
          }}
        >
          {children}
        </div>
      </div>
    </CameraGlareContext.Provider>
  );
};
