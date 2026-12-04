/**
 * Synthesize a royalty-free classical light-music loop (soft piano
 * arpeggios over a gentle string pad) as assets/sounds/classical.wav.
 * Mono 22050 Hz 16-bit, matching the other ambient sounds. All
 * synthesis is original (no sampled material), so the file is CC0.
 *
 * Usage: node scripts/genClassicalWav.js
 */
const fs = require('fs');

const SR = 22050;
// Loop length: 4 bars at 72 BPM in 6/8-ish feel — keep it seamless.
const BPM = 72;
const barSec = (60 / BPM) * 4;
const LOOP_BARS = 4;
const LOOP_SECS = barSec * LOOP_BARS; // ~13.33s
const N = Math.round(LOOP_SECS * SR);

// A-minor-ish classical progression (Am — F — C — G), arpeggiated.
const CHORDS = [
  { root: 220.00, notes: [220.00, 261.63, 329.63, 440.00] }, // A3 C4 E4 A4 (Am)
  { root: 174.61, notes: [174.61, 220.00, 261.63, 349.23] }, // F3 A3 C4 F4 (F)
  { root: 130.81, notes: [130.81, 164.81, 196.00, 261.63] }, // C3 E3 G3 C4 (C)
  { root: 196.00, notes: [196.00, 246.94, 293.66, 392.00] }, // G3 B3 D4 G4 (G)
];

/** Soft piano-ish pluck: fast attack, exponential-ish decay, few harmonics. */
function pianoTone(t, freq, dur) {
  const env = Math.exp(-3.2 * (t / dur));
  const attack = Math.min(1, t / 0.006);
  const phase = 2 * Math.PI * freq * t;
  return (
    0.55 * Math.sin(phase) +
    0.18 * Math.sin(2 * phase) +
    0.06 * Math.sin(3 * phase) +
    0.02 * Math.sin(4 * phase)
  ) * env * attack;
}

/** Warm string pad: detuned sines with slow vibrato. */
function stringPad(freq, t) {
  const vib = 0.003 * Math.sin(2 * Math.PI * 0.35 * t);
  const f = freq * (1 + vib);
  return 0.12 * Math.sin(2 * Math.PI * f * t) + 0.09 * Math.sin(2 * Math.PI * f * 1.003 * t);
}

const buf = new Float64Array(N);

// --- Arpeggio line: 8 notes per bar (up-down pattern) ---
const NOTES_PER_BAR = 8;
const noteDur = barSec / NOTES_PER_BAR;
for (let bar = 0; bar < LOOP_BARS; bar++) {
  const chord = CHORDS[bar % CHORDS.length];
  const pattern = [0, 1, 2, 3, 2, 1, 2, 3]; // up-down arpeggio
  for (let k = 0; k < NOTES_PER_BAR; k++) {
    const noteIdx = pattern[k];
    const freq = chord.notes[noteIdx];
    const onset = (bar * barSec + k * noteDur) * SR;
    const len = Math.round(noteDur * 2.2 * SR); // let ring past slot (legato feel)
    const amp = k % 2 === 0 ? 0.32 : 0.24; // gentle pulse on the beat
    for (let i = 0; i < len && onset + i < N; i++) {
      buf[onset + i] += amp * pianoTone(i / SR, freq, noteDur * 2.2);
    }
  }
  // Melody accent: root octave up at bar start (soft).
  const melOnset = bar * barSec * SR;
  const melLen = Math.round(1.4 * SR);
  for (let i = 0; i < melLen && melOnset + i < N; i++) {
    buf[melOnset + i] += 0.2 * pianoTone(i / SR, chord.root * 2, 1.4);
  }
  // String pad under the whole bar.
  for (const f of [chord.root / 2, chord.root, chord.notes[1] / 2]) {
    for (let i = 0; i < Math.round(barSec * SR) && bar * barSec * SR + i < N; i++) {
      buf[bar * barSec * SR + i] += stringPad(f, i / SR);
    }
  }
}

// --- Seamless loop: crossfade the tail into the head ---
const XF = Math.round(0.35 * SR);
for (let i = 0; i < XF; i++) {
  const w = i / XF;
  const head = buf[i];
  const tail = buf[N - XF + i];
  buf[i] = head * w + tail * (1 - w);
}
// Normalize to ~-6 dBFS peak.
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(buf[i]));
const gain = 0.5 / peak;
for (let i = 0; i < N; i++) buf[i] *= gain;

// --- Write WAV (mono 16-bit) ---
const dataBytes = N * 2;
const out = Buffer.alloc(44 + dataBytes);
out.write('RIFF', 0);
out.writeUInt32LE(36 + dataBytes, 4);
out.write('WAVE', 8);
out.write('fmt ', 12);
out.writeUInt32LE(16, 16);
out.writeUInt16LE(1, 20); // PCM
out.writeUInt16LE(1, 22); // mono
out.writeUInt32LE(SR, 24);
out.writeUInt32LE(SR * 2, 28);
out.writeUInt16LE(2, 32);
out.writeUInt16LE(16, 34);
out.write('data', 36);
out.writeUInt32LE(dataBytes, 40);
for (let i = 0; i < N; i++) {
  const s = Math.max(-1, Math.min(1, buf[i]));
  out.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
}
fs.writeFileSync('assets/sounds/classical.wav', out);
console.log('classical.wav written:', (dataBytes / SR).toFixed(2) + 's,', (out.length / 1024).toFixed(0) + ' KB');
