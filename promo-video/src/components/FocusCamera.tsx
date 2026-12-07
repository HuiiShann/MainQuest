import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Deterministic Remotion focus camera that smoothly zooms into a stage coordinate
 * (1920x1080 space) and eases back out. Ideal for dual-phone readability.
 */
export type FocusWindow = {
  from: number; // start frame of zoom-in
  to: number; // start frame of zoom-out
  x: number; // stage X (0..1920) to center on
  y: number; // stage Y (0..1080) to center on
  scale: number; // 1.45..1.85 keeps 2x Retina phone text crisp and readable
};

export const FocusCamera: React.FC<{
  focuses: FocusWindow[];
  children: React.ReactNode;
}> = ({ focuses, children }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  let totalK = 0;
  let sumScale = 0;
  let sumX = 0;
  let sumY = 0;

  for (const f of focuses) {
    const zin =
      frame >= f.from
        ? spring({ frame: frame - f.from, fps, config: { damping: 200 }, durationInFrames: 22 })
        : 0;
    const zout =
      frame >= f.to
        ? spring({ frame: frame - f.to, fps, config: { damping: 200 }, durationInFrames: 22 })
        : 0;
    const k = Math.max(0, Math.min(1, zin - zout));
    totalK += k;
    sumScale += f.scale * k;
    sumX += f.x * k;
    sumY += f.y * k;
  }

  // Normalized smooth rail: consecutive windows glide seamlessly from phone-to-phone without scale spikes!
  const norm = totalK > 1 ? totalK : 1;
  const idleWeight = Math.max(0, 1 - totalK);
  const sc = (idleWeight * 1 + sumScale) / norm;
  const cx = (idleWeight * (width / 2) + sumX) / norm;
  const cy = (idleWeight * (height / 2) + sumY) / norm;

  return (
    <AbsoluteFill
      style={{
        transformOrigin: '0 0',
        transform: `translate(${width / 2 - cx * sc}px, ${height / 2 - cy * sc}px) scale(${sc})`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Dims and softly blurs the inactive phone so viewer attention locks onto the active screen. */
export const DimWhenInactive: React.FC<{
  active: boolean;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ active, children, style }) => (
  <div
    style={{
      opacity: active ? 1 : 0.44,
      filter: active ? 'none' : 'blur(2px) brightness(0.72)',
      ...style,
    }}
  >
    {children}
  </div>
);

/** Glowing live data packet travelling along a curved path between two phones during sync moments. */
export const SyncPulse: React.FC<{
  fromFrame: number;
  durationFrames?: number;
  direction: 'left-to-right' | 'right-to-left';
  color?: string;
  y?: number;
}> = ({ fromFrame, durationFrames = 24, direction, color = '#34D399', y = 520 }) => {
  const frame = useCurrentFrame();
  if (frame < fromFrame || frame > fromFrame + durationFrames) return null;

  const progress = interpolate(frame, [fromFrame, fromFrame + durationFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const t = direction === 'left-to-right' ? progress : 1 - progress;
  // Quadratic Bezier between left phone edge (720, y) and right phone edge (1200, y) with subtle arc
  const x0 = 700;
  const x1 = 960;
  const x2 = 1220;
  const y0 = y;
  const y1 = y - 64;
  const y2 = y;

  const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * x1 + t * t * x2;
  const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
  const fade = interpolate(progress, [0, 0.15, 0.85, 1], [0, 1, 1, 0]);

  return (
    <svg
      width={1920}
      height={1080}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 22 }}
    >
      <path
        d={`M ${x0} ${y0} Q ${x1} ${y1} ${x2} ${y2}`}
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeDasharray="10 10"
        opacity={fade * 0.65}
      />
      <circle cx={px} cy={py} r={18} fill={color} opacity={fade * 0.32} />
      <circle cx={px} cy={py} r={9} fill="#FFFFFF" stroke={color} strokeWidth={4} opacity={fade} />
    </svg>
  );
};

/** High-contrast bottom caption bar (30px, safe margins >= 60px) anchored outside FocusCamera. */
export const BottomCaptionBar: React.FC<{
  text: string;
  accentColor?: string;
}> = ({ text, accentColor = '#38BDF8' }) => {
  if (!text) return null;
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 34,
        left: 80,
        right: 80,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          padding: '13px 30px',
          borderRadius: 999,
          backgroundColor: 'rgba(9, 13, 26, 0.90)',
          border: `1.5px solid ${accentColor}99`,
          boxShadow: `0 16px 44px rgba(0, 0, 0, 0.72), 0 0 28px ${accentColor}38`,
          maxWidth: 1620,
        }}
      >
        <div
          style={{
            width: 11,
            height: 11,
            borderRadius: 999,
            backgroundColor: accentColor,
            boxShadow: `0 0 14px ${accentColor}`,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 28,
            fontWeight: 700,
            color: '#F8FAFC',
            letterSpacing: 0.2,
            lineHeight: 1.25,
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
};
