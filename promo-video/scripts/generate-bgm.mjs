/**
 * Synthesizes a clean, upbeat, Apple Keynote–style electronic/ambient BGM track
 * (120 seconds, 118 BPM, 44.1kHz stereo WAV -> encoded to MP3 via Remotion FFmpeg).
 * Zero external downloads or copyright issues — 100% original procedural composition.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMO_DIR = path.resolve(__dirname, '..');
const TMP_WAV = path.join(PROMO_DIR, '.tmp-bgm.wav');
const OUT_MP3 = path.join(PROMO_DIR, 'public', 'bgm.mp3');
const FFMPEG_PATH = path.join(
  PROMO_DIR,
  'node_modules',
  '@remotion',
  'compositor-win32-x64-msvc',
  'ffmpeg.exe',
);

const SAMPLE_RATE = 44100;
const DURATION_SEC = 128; // slight tail past 124.3s so fade-out is silky smooth
const TOTAL_SAMPLES = SAMPLE_RATE * DURATION_SEC;
const BPM = 118;
const BEAT_SEC = 60 / BPM;
const BAR_SEC = BEAT_SEC * 4;

// Modern uplifting Keynote progression: Cmaj9 -> G/B -> Am9 -> Fmaj9
const CHORDS = [
  [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
  [246.94, 293.66, 392.0, 493.88, 587.33], // G/B
  [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
  [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
];

const BASS_ROOTS = [130.81, 123.47, 110.0, 87.31];

// Crisp marimba/bell pluck pattern (16th-note indices per bar)
const PLUCK_PATTERN = [0, 3, 6, 8, 10, 12, 14];
const MELODY_INTERVALS = [0, 2, 4, 2, 3, 1, 4];

function softClip(x) {
  return Math.tanh(x * 1.15) * 0.92;
}

function generateBgm() {
  console.log('[bgm] Synthesizing 122s upbeat Apple Keynote electronic instrumental...');
  const left = new Float32Array(TOTAL_SAMPLES);
  const right = new Float32Array(TOTAL_SAMPLES);

  // Simple deterministic PRNG for silky hi-hat noise
  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const t = i / SAMPLE_RATE;
    const barFloat = t / BAR_SEC;
    const barIdx = Math.floor(barFloat);
    const barFrac = barFloat - barIdx;
    const chordIdx = barIdx % CHORDS.length;
    const chord = CHORDS[chordIdx];
    const bassFreq = BASS_ROOTS[chordIdx];

    // Dynamic energy curve across the 2-minute Keynote arc:
    // Intro (0-5s): atmospheric build
    // Act 1 Onboarding (5-35s): lively groove
    // Act 2 Core Loops (35-102s): full energetic Keynote drive
    // Act 3 Utilities + Outro (102-120s): warm graceful resolution
    let energy = 0.65;
    if (t < 4.5) energy = 0.35 + (t / 4.5) * 0.35;
    else if (t >= 34 && t < 103) energy = 1.0;
    else if (t >= 103 && t < 115) energy = 0.78;
    else if (t >= 115) energy = Math.max(0.2, 0.78 - ((t - 115) / 6) * 0.58);

    // 1. Warm stereo detuned synth pad
    const padEnv = Math.min(1, barFrac * 8) * (1 - Math.max(0, (barFrac - 0.92) / 0.08) * 0.25);
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < 4; n++) {
      const f = chord[n];
      padL += Math.sin(2 * Math.PI * f * t) * 0.055;
      padR += Math.sin(2 * Math.PI * (f * 1.003) * t + 0.4) * 0.055;
    }
    padL *= padEnv;
    padR *= padEnv;

    // 2. Smooth sub-bass pulse on beats 1 and 3 (sidechained gently)
    const beatPos = (t % BEAT_SEC) / BEAT_SEC;
    const halfBarPos = (t % (BEAT_SEC * 2)) / (BEAT_SEC * 2);
    const sidechain = Math.min(1, beatPos * 4.5);
    const bassEnv = Math.exp(-halfBarPos * 3.2) * (0.4 + 0.6 * energy);
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.16 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.04) *
      bassEnv;

    // 3. Crisp Apple-Keynote glass/marimba arpeggio plucks (16th notes)
    const sixteenthDur = BEAT_SEC / 4;
    const stepInBar = Math.floor((t % BAR_SEC) / sixteenthDur);
    const stepAge = (t % BAR_SEC) - stepInBar * sixteenthDur;
    let pluckL = 0;
    let pluckR = 0;
    const patternIdx = PLUCK_PATTERN.indexOf(stepInBar);
    if (patternIdx !== -1 && t >= 2.0) {
      const noteFreq = chord[MELODY_INTERVALS[patternIdx] % chord.length] * (barIdx % 2 === 1 ? 2 : 1);
      const env = Math.exp(-stepAge * 14) * (0.45 + 0.55 * energy);
      const tone =
        Math.sin(2 * Math.PI * noteFreq * t) * 0.11 +
        Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.032 +
        Math.sin(2 * Math.PI * noteFreq * 3 * t) * 0.012;
      const pan = patternIdx % 2 === 0 ? 0.62 : 0.38;
      pluckL = tone * env * (1 - pan * 0.45);
      pluckR = tone * env * (0.55 + pan * 0.45);
    }

    // 4. Soft tight kick on beats 1, 2, 3, 4 (after intro)
    let kick = 0;
    if (t >= 4.2 && t < 115.5) {
      const kickAge = t % BEAT_SEC;
      if (kickAge < 0.14) {
        const pitch = 48 + 92 * Math.exp(-kickAge * 34);
        kick = Math.sin(2 * Math.PI * pitch * kickAge) * Math.exp(-kickAge * 24) * 0.22 * energy;
      }
    }

    // 5. Crisp off-beat shaker / hi-hat pulse
    let hat = 0;
    if (t >= 8.0 && t < 114.0) {
      const eighthDur = BEAT_SEC / 2;
      const eighthIdx = Math.floor((t % BAR_SEC) / eighthDur);
      const eighthAge = (t % BAR_SEC) - eighthIdx * eighthDur;
      if (eighthIdx % 2 === 1 && eighthAge < 0.045) {
        hat = nextRand() * Math.exp(-eighthAge * 75) * 0.045 * energy;
      }
    }

    // 6. Subtle clap/snap accent on beats 2 & 4 during Core Loops
    let snap = 0;
    if (t >= 16.0 && t < 108.0) {
      const beatInBar = Math.floor((t % BAR_SEC) / BEAT_SEC);
      const beatAge = (t % BAR_SEC) - beatInBar * BEAT_SEC;
      if ((beatInBar === 1 || beatInBar === 3) && beatAge < 0.07) {
        snap = nextRand() * Math.exp(-beatAge * 48) * 0.065 * energy;
      }
    }

    // Global smooth fade-in (1.8s) and fade-out (3.5s ending at 120s)
    let masterFade = 1;
    if (t < 1.8) masterFade = t / 1.8;
    else if (t > 116.5) masterFade = Math.max(0, (120.2 - t) / 3.7);

    const mixL = (padL * sidechain + bass + pluckL + kick + hat * 0.8 + snap * 0.9) * masterFade;
    const mixR = (padR * sidechain + bass + pluckR + kick + hat * 1.1 + snap * 0.85) * masterFade;

    left[i] = softClip(mixL);
    right[i] = softClip(mixR);
  }

  // Write 16-bit PCM Stereo WAV
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = SAMPLE_RATE * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = TOTAL_SAMPLES * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    const sR = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(sL * 32767), offset);
    buf.writeInt16LE(Math.round(sR * 32767), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(OUT_MP3), { recursive: true });
  fs.writeFileSync(TMP_WAV, buf);
  execFileSync(
    FFMPEG_PATH,
    ['-y', '-i', TMP_WAV, '-codec:a', 'libmp3lame', '-b:a', '192k', OUT_MP3],
    { stdio: 'pipe' },
  );
  fs.rmSync(TMP_WAV, { force: true });
  const kb = Math.round(fs.statSync(OUT_MP3).size / 1024);
  console.log(`[bgm] Created ${OUT_MP3} (${kb} KB)`);
}

generateBgm();
