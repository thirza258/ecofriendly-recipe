/**
 * Generates "Cozy Ember", the original DinnerBits background waltz.
 *
 * The song is synthesized from scratch (no samples) so the project ships with
 * an original, royalty-free loop. Run:
 *   node scripts/generate-cozy-song.mjs
 *
 * Output: public/audio/cozy-ember.mp3
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mp3Encoder } from "@breezystack/lamejs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/audio");
const OUT_FILE = path.join(OUT_DIR, "cozy-ember.mp3");

const SR = 44100;
const BPM = 92;
const BEAT = 60 / BPM;
const BAR = BEAT * 3; // 3/4 waltz
const BARS = 32;
const LOOP_SECONDS = BARS * BAR;
const TAIL_SECONDS = 2.4;
const LOOP_SAMPLES = Math.ceil(LOOP_SECONDS * SR);
const TOTAL_SAMPLES = Math.ceil((LOOP_SECONDS + TAIL_SECONDS) * SR);

let seed = 0x5eed1e55;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function jitter(amount) {
  return (rand() * 2 - 1) * amount;
}
function midi(n) {
  return 440 * Math.pow(2, (n - 69) / 12);
}

const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

function panGains(pan) {
  const angle = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

function envelope(t, dur, attack, decay, sustainLevel, release) {
  if (t < 0) return 0;
  if (t < attack) return t / attack;
  if (t < dur) {
    const d = (t - attack) / Math.max(0.001, decay);
    return sustainLevel + (1 - sustainLevel) * Math.exp(-d * 3);
  }
  const r = (t - dur) / Math.max(0.001, release);
  return Math.max(0, (sustainLevel + (1 - sustainLevel)) * (1 - r) ** 2);
}

function addCelesta(midiNote, start, durBeats, gain, pan = 0.12, echo = true) {
  const f = midi(midiNote);
  const startSample = Math.max(0, Math.floor((start + jitter(0.007)) * SR));
  const ring = 1.9;
  const n = Math.ceil((durBeats * BEAT + ring) * SR);
  const [gl, gr] = panGains(pan);
  const noteGain = gain * (0.92 + rand() * 0.16);
  const detune = 1 + jitter(0.0012);
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const attack = 1 - Math.exp(-t / 0.004);
    const decay = Math.exp(-t / 0.72);
    const env = attack * decay * Math.min(1, (durBeats * BEAT + 0.7 - t) / 0.35);
    if (env <= 0) continue;
    const w =
      Math.sin(2 * Math.PI * f * detune * t) * 0.72 +
      Math.sin(2 * Math.PI * f * 2.01 * t) * 0.18 +
      Math.sin(2 * Math.PI * f * 3.02 * t) * 0.055 +
      Math.sin(2 * Math.PI * f * 4.02 * t) * 0.02;
    const s = w * env * noteGain;
    left[idx] += s * gl;
    right[idx] += s * gr;
  }
  if (echo) {
    addCelesta(midiNote, start + 0.255, durBeats * 0.5, gain * 0.16, -pan, false);
    addCelesta(midiNote, start + 0.49, durBeats * 0.3, gain * 0.07, pan * 0.4, false);
  }
}

function addFeltPiano(midiNote, start, durBeats, gain, pan = -0.22) {
  const f = midi(midiNote);
  const startSample = Math.max(0, Math.floor((start + jitter(0.011)) * SR));
  const duration = durBeats * BEAT;
  const n = Math.ceil((duration + 1.3) * SR);
  const [gl, gr] = panGains(pan);
  const noteGain = gain * (0.9 + rand() * 0.2);
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const env =
      (1 - Math.exp(-t / 0.006)) *
      Math.exp(-t / 1.35) *
      Math.min(1, Math.max(0, (duration + 1.1 - t) / 0.35));
    if (env <= 0) continue;
    const w =
      Math.sin(2 * Math.PI * f * t) * 0.63 +
      Math.sin(2 * Math.PI * f * 2 * t) * 0.14 +
      Math.sin(2 * Math.PI * f * 3.01 * t) * 0.055 +
      Math.sin(2 * Math.PI * f * 4.02 * t) * 0.018 +
      Math.sin(2 * Math.PI * f * 5.03 * t) * 0.008;
    const s = w * env * noteGain;
    left[idx] += s * gl;
    right[idx] += s * gr;
  }
}

function addBass(midiNote, start, durBeats, gain, pan = 0) {
  const f = midi(midiNote);
  const startSample = Math.max(0, Math.floor((start + jitter(0.005)) * SR));
  const duration = durBeats * BEAT;
  const n = Math.ceil((duration + 0.35) * SR);
  const [gl, gr] = panGains(pan);
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const env =
      (1 - Math.exp(-t / 0.018)) *
      Math.exp(-t / 0.8) *
      Math.min(1, Math.max(0, (duration + 0.22 - t) / 0.2));
    if (env <= 0) continue;
    const thump = 1 + 0.02 * Math.exp(-t * 36);
    const w =
      Math.sin(2 * Math.PI * f * thump * t) * 0.82 +
      Math.sin(2 * Math.PI * f * 2 * t) * 0.16 +
      Math.sin(2 * Math.PI * f * 3 * t) * 0.04;
    const s = w * env * gain;
    left[idx] += s * gl;
    right[idx] += s * gr;
  }
}

function addPad(notes, start, duration, gain, pan = 0) {
  const [gl, gr] = panGains(pan);
  const startSample = Math.max(0, Math.floor(start * SR));
  const n = Math.ceil((duration + 1.1) * SR);
  const detunes = [-0.0031, 0.0027, -0.0017, 0.0033];
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const attack = Math.min(1, t / 0.75);
    const release = Math.min(1, Math.max(0, (duration + 1.0 - t) / 0.9));
    const env = attack * release;
    if (env <= 0) continue;
    let sample = 0;
    notes.forEach((note, index) => {
      const f = midi(note) * (1 + detunes[index % detunes.length]);
      const vibrato = Math.sin(2 * Math.PI * 0.18 * t + index) * 0.0018;
      sample +=
        Math.sin(2 * Math.PI * f * (1 + vibrato) * t) * 0.32 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.06 +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.025;
    });
    const s = (sample / Math.max(1, notes.length)) * env * gain;
    left[idx] += s * gl;
    right[idx] += s * gr;
  }
}

function addBrush(start, gain = 0.018, pan = 0.14) {
  const startSample = Math.max(0, Math.floor(start * SR));
  const n = Math.ceil(0.22 * SR);
  const [gl, gr] = panGains(pan);
  let filtered = 0;
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const env = (1 - Math.exp(-t / 0.006)) * Math.exp(-t / 0.095);
    const white = rand() * 2 - 1;
    filtered = filtered * 0.61 + white * 0.39;
    const s = filtered * env * gain;
    left[idx] += s * gl;
    right[idx] += s * gr;
  }
}

function addKick(start, gain = 0.05) {
  const startSample = Math.max(0, Math.floor(start * SR));
  const n = Math.ceil(0.26 * SR);
  for (let i = 0; i < n; i++) {
    const idx = startSample + i;
    if (idx >= TOTAL_SAMPLES) break;
    const t = i / SR;
    const env = Math.exp(-t / 0.12) * (1 - Math.exp(-t / 0.004));
    const f = 78 - 34 * Math.min(1, t / 0.16);
    const s = Math.sin(2 * Math.PI * f * t) * env * gain;
    left[idx] += s;
    right[idx] += s;
  }
}

// Fmaj7, Dm7, Gm7, C7, Bbmaj7, Am7 with warm mid voicings.
const CHORDS = {
  F: { pad: [53, 57, 60, 64], comp: [57, 60, 64], root: 41, fifth: 48 },
  Dm: { pad: [50, 53, 57, 60], comp: [53, 57, 60], root: 38, fifth: 45 },
  Gm: { pad: [55, 58, 62, 65], comp: [58, 62, 65], root: 43, fifth: 50 },
  C: { pad: [48, 52, 55, 58], comp: [52, 55, 58], root: 36, fifth: 43 },
  Bb: { pad: [58, 62, 65, 69], comp: [62, 65, 69], root: 46, fifth: 53 },
  Am: { pad: [57, 60, 64, 67], comp: [60, 64, 67], root: 45, fifth: 52 },
};

const progression = [
  "F", "Dm", "Gm", "C",
  "F", "Dm", "Gm", "C",
  "F", "Bb", "Gm", "C",
  "Dm", "Gm", "C", "F",
  "Bb", "Am", "Gm", "C",
  "F", "Dm", "Gm", "C",
  "F", "Bb", "Gm", "C",
  "F", "Bb", "C", "F",
];

// [bar, beat, midi, duration in beats]
const melody = [
  // pickup
  [3, 2, 69, 0.75],
  // A
  [4, 0, 69, 0.75], [4, 0.75, 72, 0.5], [4, 1.25, 76, 1.0], [4, 2.25, 74, 0.5],
  [5, 0, 72, 0.75], [5, 0.75, 69, 0.75], [5, 1.5, 65, 1.25],
  [6, 0, 70, 0.75], [6, 0.75, 74, 0.75], [6, 1.5, 77, 1.0], [6, 2.5, 76, 0.4],
  [7, 0, 74, 1.0], [7, 1.0, 67, 0.5], [7, 1.5, 70, 0.5], [7, 2.0, 72, 0.8],
  [8, 0, 72, 0.5], [8, 0.5, 76, 0.5], [8, 1.0, 77, 1.25], [8, 2.25, 81, 0.5],
  [9, 0, 79, 0.75], [9, 0.75, 77, 0.5], [9, 1.25, 74, 1.2], [9, 2.45, 72, 0.4],
  [10, 0, 76, 0.5], [10, 0.5, 74, 0.5], [10, 1.0, 70, 1.0], [10, 2.0, 69, 0.8],
  [11, 0, 65, 0.75], [11, 0.75, 69, 0.75], [11, 1.5, 72, 1.25], [11, 2.75, 70, 0.25],
  // B
  [12, 0, 74, 0.75], [12, 0.75, 77, 0.5], [12, 1.25, 81, 1.1], [12, 2.35, 79, 0.4],
  [13, 0, 77, 0.75], [13, 0.75, 74, 0.5], [13, 1.25, 70, 1.0], [13, 2.25, 74, 0.5],
  [14, 0, 76, 0.75], [14, 0.75, 79, 0.75], [14, 1.5, 82, 1.0], [14, 2.5, 81, 0.4],
  [15, 0, 77, 1.0], [15, 1.0, 76, 0.5], [15, 1.5, 72, 1.0], [15, 2.5, 69, 0.4],
  [16, 0, 74, 0.5], [16, 0.5, 77, 0.5], [16, 1.0, 81, 1.2], [16, 2.2, 79, 0.5],
  [17, 0, 76, 0.75], [17, 0.75, 72, 0.5], [17, 1.25, 69, 1.0], [17, 2.25, 76, 0.5],
  [18, 0, 74, 0.5], [18, 0.5, 70, 0.5], [18, 1.0, 67, 1.0], [18, 2.0, 70, 0.75],
  [19, 0, 69, 0.75], [19, 0.75, 70, 0.5], [19, 1.25, 72, 0.75], [19, 2.0, 76, 0.9],
  // A' with gentle variation
  [20, 0, 69, 0.75], [20, 0.75, 72, 0.5], [20, 1.25, 76, 1.0], [20, 2.25, 74, 0.5],
  [21, 0, 72, 0.75], [21, 0.75, 69, 0.75], [21, 1.5, 65, 1.25],
  [22, 0, 70, 0.5], [22, 0.5, 74, 0.5], [22, 0.75, 77, 1.0], [22, 1.75, 79, 0.5], [22, 2.3, 77, 0.5],
  [23, 0, 76, 0.75], [23, 0.75, 74, 0.5], [23, 1.25, 70, 0.75], [23, 2.0, 72, 0.9],
  [24, 0, 72, 0.5], [24, 0.5, 76, 0.5], [24, 1.0, 77, 1.1], [24, 2.15, 81, 0.4],
  [25, 0, 79, 0.5], [25, 0.5, 77, 0.5], [25, 1.0, 74, 1.0], [25, 2.0, 77, 0.7],
  [26, 0, 76, 0.5], [26, 0.5, 74, 0.5], [26, 1.0, 70, 1.0], [26, 2.0, 74, 0.7],
  [27, 0, 72, 0.75], [27, 0.75, 74, 0.5], [27, 1.25, 76, 1.0], [27, 2.25, 79, 0.5],
  // Outro
  [28, 0, 77, 1.4], [28, 1.5, 76, 0.5], [28, 2.0, 72, 0.9],
  [29, 0, 74, 0.75], [29, 0.75, 77, 0.75], [29, 1.5, 81, 1.3],
  [30, 0, 79, 0.75], [30, 0.75, 76, 0.75], [30, 1.5, 72, 0.5], [30, 2.0, 70, 0.9],
  [31, 0, 69, 0.5], [31, 0.5, 72, 0.5], [31, 1.0, 77, 2.7],
];

// Arrange the song.
for (let bar = 0; bar < BARS; bar++) {
  const chord = CHORDS[progression[bar]];
  const barStart = bar * BAR;
  const isIntro = bar < 4;
  const isOutro = bar >= 28;
  const arpGain = isIntro ? 0.048 : bar >= 20 ? 0.038 : 0.03;
  const padGain = isIntro ? 0.11 : 0.085;

  addPad(chord.pad, barStart, BAR * 0.92, padGain, 0);
  addBass(chord.root, barStart, isOutro ? 2.3 : 1.55, 0.085);
  addBass(chord.fifth, barStart + 2 * BEAT, 0.65, 0.035);

  // Soft brushed waltz accompaniment.
  for (const beat of [1, 2]) {
    addBrush(barStart + beat * BEAT, isIntro ? 0.009 : 0.013, 0.12);
    chord.comp.forEach((note, index) => {
      addFeltPiano(note + 12, barStart + beat * BEAT, 0.32, 0.016, -0.2 + index * 0.14);
    });
  }
  if (bar % 2 === 0) addKick(barStart, isIntro ? 0.026 : 0.034);

  // Music-box arpeggio: six eighths per waltz bar.
  const arp = [...chord.pad].sort((a, b) => a - b);
  const pattern = [0, 1, 2, 3, 2, 1];
  for (let step = 0; step < 6; step++) {
    const note = arp[pattern[step] % arp.length] + 12;
    addCelesta(
      note,
      barStart + (step * BEAT) / 2,
      0.3,
      arpGain,
      -0.34,
      false,
    );
  }
}

for (const [bar, beat, note, duration] of melody) {
  addCelesta(note, bar * BAR + beat * BEAT, duration, 0.16, 0.16, true);
}

// Very quiet vinyl room texture. It is part of the cozy character, not an instrument.
let crackleSum = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  if (rand() < 0.000035) {
    const amp = 0.008 + rand() * 0.018;
    crackleSum = amp;
  }
  crackleSum *= 0.92;
  const hiss = (rand() * 2 - 1) * 0.00055;
  left[i] += hiss + crackleSum;
  right[i] += hiss * 0.82 + crackleSum * 0.9;
}

// A compact stereo reverb (comb + allpass) to add restaurant warmth.
function reverbChannel(input, offset) {
  const combs = [1687, 1601, 1559, 1493].map((d) => d + offset);
  const damp = 0.24;
  const feedback = 0.77;
  const wet = new Float32Array(input.length);
  for (const delay of combs) {
    const buffer = new Float32Array(delay);
    let index = 0;
    let store = 0;
    for (let i = 0; i < input.length; i++) {
      const delayed = buffer[index];
      store = delayed * (1 - damp) + store * damp;
      buffer[index] = input[i] + store * feedback;
      wet[i] += delayed * 0.24;
      index = (index + 1) % delay;
    }
  }
  let stage = wet;
  for (const delay of [556, 441]) {
    const buffer = new Float32Array(delay);
    const out = new Float32Array(input.length);
    let index = 0;
    for (let i = 0; i < input.length; i++) {
      const delayed = buffer[index];
      const value = delayed - 0.5 * stage[i];
      buffer[index] = stage[i] + 0.5 * delayed;
      out[i] = value;
      index = (index + 1) % delay;
    }
    stage = out;
  }
  return stage;
}

const wetL = reverbChannel(left, 0);
const wetR = reverbChannel(right, 23);
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  left[i] += wetL[i] * 0.22;
  right[i] += wetR[i] * 0.22;
}

// Fold the reverb tail back into the beginning, then apply a gentle loop seam.
const loopL = new Float32Array(LOOP_SAMPLES);
const loopR = new Float32Array(LOOP_SAMPLES);
for (let i = 0; i < LOOP_SAMPLES; i++) {
  loopL[i] = left[i];
  loopR[i] = right[i];
}
for (let i = LOOP_SAMPLES; i < TOTAL_SAMPLES; i++) {
  const destination = i - LOOP_SAMPLES;
  if (destination < LOOP_SAMPLES) {
    loopL[destination] += left[i] * 0.65;
    loopR[destination] += right[i] * 0.65;
  }
}

// Normalize, then add short fades so the loop never clicks.
let peak = 0;
for (let i = 0; i < LOOP_SAMPLES; i++) {
  peak = Math.max(peak, Math.abs(loopL[i]), Math.abs(loopR[i]));
}
const normalizer = peak > 0 ? 0.88 / peak : 1;
const fadeIn = Math.floor(0.65 * SR);
const fadeOut = Math.floor(1.45 * SR);
for (let i = 0; i < LOOP_SAMPLES; i++) {
  let gain = normalizer;
  if (i < fadeIn) gain *= Math.pow(i / fadeIn, 1.4);
  const remaining = LOOP_SAMPLES - i;
  if (remaining < fadeOut) gain *= Math.pow(Math.max(0, remaining / fadeOut), 1.8);
  loopL[i] *= gain;
  loopR[i] *= gain;
}

// Encode a 160 kbps stereo MP3.
const encoder = new Mp3Encoder(2, SR, 160);
const chunks = [];
const blockSize = 1152;
for (let offset = 0; offset < LOOP_SAMPLES; offset += blockSize) {
  const length = Math.min(blockSize, LOOP_SAMPLES - offset);
  const l = new Int16Array(length);
  const r = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    l[i] = Math.max(-32768, Math.min(32767, Math.round(loopL[offset + i] * 32767)));
    r[i] = Math.max(-32768, Math.min(32767, Math.round(loopR[offset + i] * 32767)));
  }
  const buffer = encoder.encodeBuffer(l, r);
  if (buffer.length > 0) chunks.push(Buffer.from(buffer));
}
const end = encoder.flush();
if (end.length > 0) chunks.push(Buffer.from(end));

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, Buffer.concat(chunks));

console.log(
  JSON.stringify(
    {
      title: "Cozy Ember",
      file: OUT_FILE,
      durationSeconds: Number(LOOP_SECONDS.toFixed(2)),
      bars: BARS,
      bpm: BPM,
      timeSignature: "3/4",
      key: "F major",
      bitrateKbps: 160,
      bytes: fs.statSync(OUT_FILE).size,
    },
    null,
    2,
  ),
);
