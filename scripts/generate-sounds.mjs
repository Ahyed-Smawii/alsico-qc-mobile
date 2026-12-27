import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(projectRoot, 'src', 'qc', 'assets', 'sounds');
const SAMPLE_RATE = 22050;
const PEAK = 0.7;

function render({ duration, notes }) {
  const length = Math.ceil(duration * SAMPLE_RATE);
  const samples = new Float64Array(length);

  for (const note of notes) {
    const {
      freq,
      start = 0,
      duration: noteDuration = duration - start,
      gain = 1,
      attack = 0.012,
      release = 0.06,
      harmonics = [{ mult: 1, gain: 1 }],
      glide = 0,
    } = note;
    const startIndex = Math.floor(start * SAMPLE_RATE);
    const noteLength = Math.min(length - startIndex, Math.ceil(noteDuration * SAMPLE_RATE));
    let phase = 0;

    for (let index = 0; index < noteLength; index += 1) {
      const t = index / SAMPLE_RATE;
      const progress = index / Math.max(1, noteLength - 1);
      const localFreq = glide ? freq * Math.pow(2, glide * progress) : freq;
      phase += (2 * Math.PI * localFreq) / SAMPLE_RATE;

      let attackEnv = 1;
      if (t < attack) attackEnv = 0.5 - 0.5 * Math.cos((Math.PI * t) / attack);
      const releaseStart = noteDuration - release;
      let releaseEnv = 1;
      if (t > releaseStart) {
        const remaining = Math.max(0, (noteDuration - t) / release);
        releaseEnv = 0.5 - 0.5 * Math.cos(Math.PI * remaining);
      }
      const decayEnv = Math.pow(1 - progress, 1.6);
      const envelope = attackEnv * releaseEnv * (0.35 + 0.65 * decayEnv);

      let value = 0;
      for (const harmonic of harmonics) {
        value += harmonic.gain * Math.sin(harmonic.mult * phase);
      }
      samples[startIndex + index] += value * envelope * gain;
    }
  }

  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const scale = peak > 0 ? PEAK / peak : 0;

  const buffer = Buffer.alloc(44 + length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + length * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(length * 2, 40);

  for (let index = 0; index < length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] * scale));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + index * 2);
  }
  return buffer;
}

const warmPartial = [
  { mult: 1, gain: 1 },
  { mult: 2, gain: 0.18 },
  { mult: 3, gain: 0.05 },
];

const cues = {
  conforme: {
    duration: 0.18,
    notes: [
      {
        freq: 659.25,
        start: 0,
        duration: 0.18,
        attack: 0.012,
        release: 0.09,
        harmonics: warmPartial,
      },
      {
        freq: 987.77,
        start: 0.01,
        duration: 0.17,
        gain: 0.16,
        attack: 0.018,
        release: 0.1,
        harmonics: [{ mult: 1, gain: 1 }],
      },
    ],
  },
  retouche: {
    duration: 0.21,
    notes: [
      {
        freq: 523.25,
        start: 0,
        duration: 0.1,
        attack: 0.01,
        release: 0.05,
        harmonics: warmPartial,
      },
      {
        freq: 659.25,
        start: 0.095,
        duration: 0.115,
        attack: 0.01,
        release: 0.07,
        harmonics: warmPartial,
      },
    ],
  },
  rejete: {
    duration: 0.225,
    notes: [
      {
        freq: 392.0,
        start: 0,
        duration: 0.11,
        attack: 0.012,
        release: 0.05,
        harmonics: [
          { mult: 1, gain: 1 },
          { mult: 2, gain: 0.12 },
          { mult: 3, gain: 0.16 },
        ],
      },
      {
        freq: 311.13,
        start: 0.1,
        duration: 0.125,
        attack: 0.012,
        release: 0.08,
        harmonics: [
          { mult: 1, gain: 1 },
          { mult: 2, gain: 0.12 },
          { mult: 3, gain: 0.16 },
        ],
      },
    ],
  },
  recontrole: {
    duration: 0.23,
    notes: [
      {
        freq: 587.33,
        start: 0,
        duration: 0.08,
        gain: 0.8,
        attack: 0.01,
        release: 0.045,
        harmonics: warmPartial,
      },
      {
        freq: 739.99,
        start: 0.065,
        duration: 0.08,
        gain: 0.8,
        attack: 0.01,
        release: 0.045,
        harmonics: warmPartial,
      },
      {
        freq: 880.0,
        start: 0.13,
        duration: 0.1,
        gain: 0.75,
        attack: 0.01,
        release: 0.06,
        harmonics: [{ mult: 1, gain: 1 }, { mult: 2, gain: 0.12 }],
      },
    ],
  },
  annuler: {
    duration: 0.21,
    notes: [
      {
        freq: 587.33,
        start: 0,
        duration: 0.095,
        attack: 0.01,
        release: 0.05,
        harmonics: warmPartial,
      },
      {
        freq: 440.0,
        start: 0.085,
        duration: 0.125,
        attack: 0.01,
        release: 0.075,
        harmonics: warmPartial,
      },
    ],
  },
  erreur: {
    duration: 0.225,
    notes: [
      {
        freq: 246.94,
        start: 0,
        duration: 0.1,
        attack: 0.02,
        release: 0.06,
        harmonics: [{ mult: 1, gain: 1 }, { mult: 2, gain: 0.16 }],
      },
      {
        freq: 220.0,
        start: 0.105,
        duration: 0.12,
        attack: 0.02,
        release: 0.08,
        harmonics: [{ mult: 1, gain: 1 }, { mult: 2, gain: 0.16 }],
      },
    ],
  },
};

fs.mkdirSync(outputDir, { recursive: true });
for (const [name, definition] of Object.entries(cues)) {
  const buffer = render(definition);
  const target = path.join(outputDir, `${name}.wav`);
  fs.writeFileSync(target, buffer);
  const durationMs = Math.round((buffer.length - 44) / 2 / SAMPLE_RATE * 1000);
  console.log(`${name}.wav — ${durationMs} ms — ${buffer.length} bytes`);
}
