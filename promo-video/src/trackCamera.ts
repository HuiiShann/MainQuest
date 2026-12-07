import { useCurrentFrame, useVideoConfig } from 'remotion';
import { TRACKS } from './tracks.generated';

/**
 * Cursor / scroll telemetry recorded by scripts/capture-clips.mjs while Playwright drove the app.
 * Coordinates are in the 430x932 CSS viewport of the recorded phone. `t` is seconds inside the clip.
 *  k: 'm' = pointer move, 'd' = tap (mouse down), 'w' = wheel scroll
 */
export interface TrackEvent {
  t: number;
  k: 'm' | 'd' | 'w';
  x: number;
  y: number;
}

export interface TrackData {
  duration: number;
  events: TrackEvent[];
}

export const SCREEN_W = 430;
export const SCREEN_H = 932;

export function trackIdFromSrc(src: string): string {
  const base = src.split('/').pop() ?? src;
  return base.replace(/\.mp4$/i, '');
}

export function getTrack(src: string): TrackData | null {
  const t = TRACKS[trackIdFromSrc(src)];
  return t && t.events.length > 0 ? t : null;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function cursorAt(track: TrackData, t: number): { x: number; y: number } {
  const ev = track.events;
  if (t <= ev[0].t) return { x: ev[0].x, y: ev[0].y };
  const last = ev[ev.length - 1];
  if (t >= last.t) return { x: last.x, y: last.y };
  for (let i = 1; i < ev.length; i++) {
    if (ev[i].t >= t) {
      const a = ev[i - 1];
      const b = ev[i];
      const span = Math.max(0.001, b.t - a.t);
      // long gaps = pointer rests, only glide during the last 0.35s before the next event
      const glide = Math.min(span, 0.35);
      const k = clamp((t - (b.t - glide)) / glide, 0, 1);
      const e = k * k * (3 - 2 * k);
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
    }
  }
  return { x: last.x, y: last.y };
}

/** Anticipating, smoothed focus point (the camera leads the finger slightly). */
function focusAt(track: TrackData, t: number): { x: number; y: number } {
  const offsets = [-0.2, -0.05, 0.1, 0.25, 0.4, 0.55];
  let sx = 0;
  let sy = 0;
  for (const o of offsets) {
    const p = cursorAt(track, t + o);
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / offsets.length, y: sy / offsets.length };
}

function activityAt(track: TrackData, t: number): number {
  let d = 99;
  for (const e of track.events) {
    const dt = Math.abs(e.t - t);
    if (dt < d) d = dt;
    if (e.t > t + 3) break;
  }
  return clamp(1.6 - d, 0, 1);
}

function recentTapAt(track: TrackData, t: number): { x: number; y: number; progress: number } | null {
  let best: TrackEvent | null = null;
  let bestDt = 99;
  for (const e of track.events) {
    if (e.k !== 'd') continue;
    const dt = t - e.t;
    if (dt >= 0 && dt <= 0.6 && dt < bestDt) {
      best = e;
      bestDt = dt;
    }
  }
  if (!best) return null;
  return { x: best.x, y: best.y, progress: clamp(bestDt / 0.6, 0, 1) };
}

export interface FollowState {
  zoom: number;
  /** pan offset of the phone, in px at zoom 1 (phone-centred coordinates) */
  tx: number;
  ty: number;
  /** 0..1 how zoomed-in we are (used to fade overlays that would cover the screen) */
  k: number;
  active: boolean;
  /** active tap highlight in normalized 0..1 phone screen coordinates */
  tap: { nx: number; ny: number; progress: number } | null;
}

const IDLE: FollowState = { zoom: 1, tx: 0, ty: 0, k: 0, active: false, tap: null };

/**
 * Cursor-follow camera for a single phone. `clipTime` is the playhead inside the recorded clip.
 * The phone zooms in (so UI text is large) and pans so the finger / scroll position stays centred,
 * which means controls in the middle or bottom of the screen are always framed - not just the top.
 */
export function computeFollow(
  clipSrc: string,
  clipTime: number,
  phoneW: number,
  opts: { minZoom?: number; maxZoom?: number; viewH?: number } = {},
): FollowState {
  const track = getTrack(clipSrc);
  if (!track) return IDLE;
  const { minZoom = 1.24, maxZoom = 1.42, viewH = 1040 } = opts;
  const phoneH = Math.round(phoneW * (SCREEN_H / SCREEN_W)) + 24;
  const act = activityAt(track, clipTime);
  const intro = clamp(clipTime / 0.55, 0, 1); // smooth ease-in during first half second
  const zoom = 1 + (minZoom + (maxZoom - minZoom) * act - 1) * (intro * intro * (3 - 2 * intro));
  const f = focusAt(track, clipTime);
  const px = (f.x / SCREEN_W - 0.5) * phoneW;
  const py = (f.y / SCREEN_H - 0.5) * (phoneH - 24);
  const maxPanY = Math.max(0, phoneH / 2 - viewH / (2 * zoom));
  const ty = clamp(py, -maxPanY, maxPanY);
  const tx = clamp(px * 0.25, -36, 36);
  const k = clamp((zoom - 1) / (maxZoom - 1), 0, 1);
  const rt = recentTapAt(track, clipTime);
  const tap = rt ? { nx: rt.x / SCREEN_W, ny: rt.y / SCREEN_H, progress: rt.progress } : null;
  return { zoom, tx, ty, k, active: true, tap };
}

/** Hook: playhead of a clip that plays inside the current Sequence. */
export function useFollowCam(
  clipSrc: string,
  playbackRate: number,
  phoneW: number,
  startFromSec = 0,
  opts?: { minZoom?: number; maxZoom?: number; viewH?: number },
): FollowState {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return computeFollow(clipSrc, startFromSec + (frame / fps) * playbackRate, phoneW, opts);
}
