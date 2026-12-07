/**
 * Synthesizes a sleek, punchy 120 BPM Electro Synth-Pop instrumental
 * (3 Strikes–inspired modern dark-neon synth-pop groove — zero vocals, 100% copyright-free).
 * 44.1kHz stereo WAV -> encoded to 192kbps MP3 via Remotion's bundled FFmpeg.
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
const DURATION_SEC = 124; // clean tail past 120.0s
const TOTAL_SAMPLES = SAMPLE_RATE * DURATION_SEC;
const BPM = 120;
const BEAT_SEC = 60 / BPM; // 0.5s
const STEP_SEC = BEAT_SEC / 4; // 0.125s (16th note)
const BAR_SEC = BEAT_SEC * 4; // 2.0s

// Stylish neon synth-pop progression in A minor (Am9 -> Fmaj7 -> Cmaj9 -> G6)
const CHORDS = [
  [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj7
  [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
  [196.0, 246.94, 293.66, 329.63, 392.0], // G6
];

// Punchy octave-bouncing synth bass roots (Hz)
const BASS_ROOTS = [55.0, 43.65, 65.41, 49.0]; // A1, F1, C2, G1

// Syncopated synth-pop bass pattern (16th steps: 0=off, 1=root, 2=octave up)
const BASS_PATTERN = [1, 0, 0, 2, 0, 1, 2, 0, 1, 0, 2, 0, 1, 0, 2, 1];

// Glossy synth-pop top hook pluck steps + chord note indices
const HOOK_STEPS = [0, 3, 6, 8, 11, 14];
const HOOK_NOTES = [4, 2, 3, 4, 1, 3];

// Crisp electro-pop kick pattern (16th steps)
const KICK_STEPS = new Set([0, 4, 8, 10, 12]);
const SNARE_STEPS = new Set([4, 12]);

// Deterministic PRNG for clean crisp hi-hats & claps (no Math.random jitter)
let rngState = 0x5eed1234;
function nextNoise() {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return (rngState / 0xffffffff) * 2 - 1;
}

function softClip(x) {
  return Math.tanh(x * 1.15) * 0.92;
}

function sawWave(phase) {
  const f = phase - Math.floor(phase);
  return 2 * f - 1;
}

function writeWav(filePath, left, right) {
  const numSamples = left.length;
  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, softClip(left[i])));
    const r = Math.max(-1, Math.min(1, softClip(right[i])));
    buf.writeInt16LE(Math.round(l * 32767), off);
    buf.writeInt16LE(Math.round(r * 32767), off + 2);
    off += 4;
  }
  fs.writeFileSync(filePath, buf);
}

console.log(`[bgm] Synthesizing ${DURATION_SEC}s 120 BPM Electro Synth-Pop instrumental...`);
const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

// Pre-compute lightweight delay buffer for stereo synth-pop shimmer (~3/16th note = 0.375s)
const delaySamples = Math.round(STEP_SEC * 3 * SAMPLE_RATE);
const delayL = new Float32Array(TOTAL_SAMPLES);
const delayR = new Float32Array(TOTAL_SAMPLES);

let hpNoisePrev = 0;

for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const t = i / SAMPLE_RATE;
  const barIdx = Math.floor(t / BAR_SEC);
  const barLocal = t - barIdx * BAR_SEC;
  const beatLocal = t % BEAT_SEC;
  const stepIdx = Math.floor(barLocal / STEP_SEC) % 16;
  const stepLocal = barLocal - stepIdx * STEP_SEC;

  const chordIdx = barIdx % CHORDS.length;
  const chord = CHORDS[chordIdx];
  const bassRoot = BASS_ROOTS[chordIdx];

  // Dynamic energy curve matching the 2:00 keynote arc:
  // Bars 0-2 (0-6s Logo Intro): atmospheric pulse building into drop at 6s!
  // Bars 3-55 (6-112s Feature Showcase): crisp driving electro synth-pop groove
  // Bars 56-61 (112-124s Finale): lush soaring synth pad + clean resolution
  const isIntroBuild = t < 6.0;
  const isOutro = t > 114.0;
  const grooveMix = isIntroBuild
    ? Math.max(0, (t - 2.0) / 4.0) * 0.55
    : isOutro
      ? Math.max(0.2, 1 - (t - 114.0) / 7.0)
      : 1.0;

  // Classic sidechain pump envelope ducking synths slightly on every kick beat
  const sidechain = isIntroBuild ? 1.0 : 0.48 + 0.52 * (1 - Math.exp(-beatLocal * 15));

  // 1) Lush wide detuned synth-pop pad (warm analog fifths + subtle shimmer)
  let padL = 0;
  let padR = 0;
  for (let n = 0; n < 4; n++) {
    const f = chord[n];
    const detune = n % 2 === 0 ? 1.003 : 0.997;
    const s1 = Math.sin(2 * Math.PI * f * t) * 0.65 + sawWave(f * detune * t) * 0.12;
    const s2 = Math.sin(2 * Math.PI * f * detune * t) * 0.65 + sawWave(f * t) * 0.12;
    padL += s1;
    padR += s2;
  }
  const padGain = (isIntroBuild ? 0.085 : 0.072) * sidechain;
  padL *= padGain;
  padR *= padGain;

  // 2) Bouncy octave-jumping Electro Synth Bass (tight resonant pluck)
  let bass = 0;
  const bMode = BASS_PATTERN[stepIdx];
  if (bMode > 0 && grooveMix > 0.05) {
    const bf = bMode === 2 ? bassRoot * 2 : bassRoot;
    const bEnv = Math.exp(-stepLocal * 13.5);
    const sub = Math.sin(2 * Math.PI * bf * t);
    const grit = sawWave(bf * 2 * t) * 0.28 * Math.exp(-stepLocal * 22);
    bass = (sub * 0.85 + grit) * bEnv * 0.28 * grooveMix;
  }

  // 3) Glossy Neon Synth-Pop Pluck Hook (with stereo ping-pong echo!)
  let hookL = 0;
  let hookR = 0;
  const hIdx = HOOK_STEPS.indexOf(stepIdx);
  if (hIdx !== -1 && t >= 3.5) {
    const noteFreq = chord[HOOK_NOTES[hIdx] % chord.length] * (barIdx % 4 === 3 && hIdx === 5 ? 2 : 1);
    const hEnv = Math.exp(-stepLocal * 16) * (1 - Math.exp(-stepLocal * 380));
    const fm = Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.45 * Math.exp(-stepLocal * 28);
    const tone = Math.sin(2 * Math.PI * noteFreq * t + fm) + Math.sin(2 * Math.PI * noteFreq * 3 * t) * 0.12;
    const pan = hIdx % 2 === 0 ? 0.72 : 0.28;
    const amp = 0.155 * hEnv * (isOutro ? 0.65 : 1.0);
    hookL = tone * amp * (1 - pan * 0.5);
    hookR = tone * amp * (0.5 + pan * 0.5);
    delayL[i] = hookR * 0.34;
    delayR[i] = hookL * 0.34;
  }
  const echoL = i >= delaySamples ? delayL[i - delaySamples] : 0;
  const echoR = i >= delaySamples ? delayR[i - delaySamples] : 0;

  // 4) Punchy Electro-Pop Drum Kit (Tight Kick + Crisp Clap-Snare + 16th Hats)
  let kick = 0;
  if (KICK_STEPS.has(stepIdx) && !isIntroBuild && !isOutro) {
    const kFreq = 46 + 115 * Math.exp(-stepLocal * 44);
    const kEnv = Math.exp(-stepLocal * 14);
    const click = Math.sin(2 * Math.PI * 1600 * stepLocal) * Math.exp(-stepLocal * 180) * 0.18;
    kick = (Math.sin(2 * Math.PI * kFreq * stepLocal) * kEnv + click) * 0.38 * grooveMix;
  }

  const rawNoise = nextNoise();
  const hpNoise = rawNoise - hpNoisePrev * 0.86;
  hpNoisePrev = rawNoise;

  let snare = 0;
  if (SNARE_STEPS.has(stepIdx) && !isIntroBuild && !isOutro) {
    const body = Math.sin(2 * Math.PI * 195 * stepLocal) * Math.exp(-stepLocal * 34) * 0.35;
    const clap = hpNoise * Math.exp(-stepLocal * 24) * 0.42;
    snare = (body + clap) * 0.32 * grooveMix;
  }

  let hat = 0;
  if (t >= 3.5 && !isOutro) {
    const isOffbeat = stepIdx % 4 === 2;
    const hatDecay = isOffbeat ? 36 : 85;
    const hatGain = isOffbeat ? 0.085 : 0.042;
    hat = hpNoise * Math.exp(-stepLocal * hatDecay) * hatGain * grooveMix;
  }

  // Smooth intro swell (0-0.6s) & gentle ending fade-out (118-124s)
  let master = 0.88;
  if (t < 0.6) master *= t / 0.6;
  if (t > DURATION_SEC - 4) master *= Math.max(0, (DURATION_SEC - t) / 4);

  left[i] = (padL + bass + hookL + echoL + kick + snare * 0.96 + hat * 0.82) * master;
  right[i] = (padR + bass + hookR + echoR + kick + snare * 1.04 + hat * 1.18) * master;
}

writeWav(TMP_WAV, left, right);
try {
  execFileSync(
    FFMPEG_PATH,
    ['-y', '-i', TMP_WAV, '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', OUT_MP3],
    { stdio: 'pipe' },
  );
  const sz = fs.statSync(OUT_MP3).size;
  console.log(`[bgm] Created ${OUT_MP3} (${Math.round(sz / 1024)} KB)`);
} finally {
  fs.rmSync(TMP_WAV, { force: true });
}
