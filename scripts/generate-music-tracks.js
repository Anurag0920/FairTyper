/**
 * FairTyper - Original Instrumental Music Track Generator (Phase 8.2)
 * Synthesizes 3 seamless stereo 24-second WAV loops using physical/harmonic modeling:
 *   1. celestial-carol.wav  (Celestial Carol: warm strings, felt piano, subtle soft bell shimmer)
 *   2. dreamy-ambient.wav   (Dreamy Ambient: lush evolving synth pads, deep sub-bass, sparse gentle piano)
 *   3. gentle-piano-flow.wav (Gentle Piano Flow: intimate felt piano arpeggios, singing melody, cello bed)
 *
 * Includes circular stereo Freeverb hall reverb (zero loop boundary click/gap)
 * and objective spectral/RMS/peak verification. 100% original compositions.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../assets/audio");

const SAMPLE_RATE = 22050;
const DURATION_SEC = 24.0;
const TOTAL_SAMPLES = Math.round(SAMPLE_RATE * DURATION_SEC);

// MIDI Note Helper
const NOTE_MAP = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11
};

function midiToFreq(noteName) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(noteName);
  if (!m) throw new Error(`Invalid note: ${noteName}`);
  const pitch = NOTE_MAP[m[1]];
  const oct = parseInt(m[2], 10);
  const midi = 12 * (oct + 1) + pitch;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createStereoBuffer() {
  return {
    left: new Float32Array(TOTAL_SAMPLES),
    right: new Float32Array(TOTAL_SAMPLES)
  };
}

/**
 * Add circular sample into stereo buffer so long decays & reverb tails wrap cleanly at 24.0s
 */
function addStereoSample(buf, idx, lVal, rVal) {
  const wrapped = ((idx % TOTAL_SAMPLES) + TOTAL_SAMPLES) % TOTAL_SAMPLES;
  buf.left[wrapped] += lVal;
  buf.right[wrapped] += rVal;
}

/**
 * Felt Hammer Acoustic Piano Voice:
 * 5 harmonics with subtle acoustic string stiffness, per-partial natural decay,
 * smooth 22ms cosine felt attack (zero click), and natural stereo soundboard panning.
 */
function addFeltPianoNote(buf, noteName, startSec, durSec, velocity = 0.5, pan = 0) {
  const freq = midiToFreq(noteName);
  const startSample = Math.round(startSec * SAMPLE_RATE);
  const totalDur = durSec + 1.4; // Natural sustain pedal ring
  const len = Math.round(totalDur * SAMPLE_RATE);
  const attackSamples = Math.round(0.022 * SAMPLE_RATE);

  const lGain = Math.sqrt(0.5 * (1 - pan));
  const rGain = Math.sqrt(0.5 * (1 + pan));

  // Partial weights & decay time constants (higher partials decay faster like real felt strings)
  const partials = [
    { n: 1, amp: 1.00, tau: Math.max(0.75, durSec * 0.9) },
    { n: 2, amp: 0.44, tau: Math.max(0.5, durSec * 0.62) },
    { n: 3, amp: 0.18, tau: Math.max(0.32, durSec * 0.38) },
    { n: 4, amp: 0.065, tau: Math.max(0.20, durSec * 0.22) },
    { n: 5, amp: 0.022, tau: 0.15 }
  ];

  // Filter out any partial above warm 5.2kHz felt ceiling
  const activePartials = partials.filter(p => freq * p.n < 5200);
  const B = 0.00018; // Piano string stiffness coefficient

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (i < attackSamples) {
      env = 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples));
    }
    // Gentle release curve after note end
    if (t > durSec) {
      env *= Math.exp(-(t - durSec) / 0.55);
    }

    let sig = 0;
    for (let k = 0; k < activePartials.length; k++) {
      const p = activePartials[k];
      const pf = freq * p.n * Math.sqrt(1 + B * p.n * p.n);
      sig += p.amp * Math.exp(-t / p.tau) * Math.sin(2 * Math.PI * pf * t);
    }

    const sample = sig * env * velocity * 0.22;
    addStereoSample(buf, startSample + i, sample * lGain, sample * rGain);
  }
}

/**
 * Lush Sustained Warm String / Synth Pad Chord:
 * Detuned multi-voice stereo ensemble with slow breathing attack/release and soft warmth.
 */
function addWarmPadChord(buf, notes, startSec, durSec, velocity = 0.35, { fadeIn = 1.2, fadeOut = 1.6, lfoHz = 0.16 } = {}) {
  const startSample = Math.round(startSec * SAMPLE_RATE);
  const totalSec = durSec + fadeOut;
  const len = Math.round(totalSec * SAMPLE_RATE);
  const fadeInSamples = Math.round(fadeIn * SAMPLE_RATE);
  const fadeOutSamples = Math.round(fadeOut * SAMPLE_RATE);
  const sustainEnd = Math.round(durSec * SAMPLE_RATE);

  const detuneCentsL = [-8, -2.5, +4.5];
  const detuneCentsR = [-4.5, +2.5, +8];

  for (let nIdx = 0; nIdx < notes.length; nIdx++) {
    const baseFreq = midiToFreq(notes[nIdx]);
    const noteScale = (1.0 / notes.length) * velocity * 0.26;
    const freqsL = detuneCentsL.map(c => baseFreq * Math.pow(2, c / 1200));
    const freqsR = detuneCentsR.map(c => baseFreq * Math.pow(2, c / 1200));
    const phaseOffset = nIdx * 1.1;

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      let env = 1.0;
      if (i < fadeInSamples) {
        env = 0.5 * (1 - Math.cos((Math.PI * i) / fadeInSamples));
      } else if (i > sustainEnd) {
        const rel = i - sustainEnd;
        env = rel < fadeOutSamples ? 0.5 * (1 + Math.cos((Math.PI * rel) / fadeOutSamples)) : 0;
      }
      if (env <= 0.0001) continue;

      // Slow organic filter-like breath
      const breath = 0.85 + 0.15 * Math.sin(2 * Math.PI * lfoHz * t + phaseOffset);

      let sL = 0;
      let sR = 0;
      for (let v = 0; v < 3; v++) {
        const wL = 2 * Math.PI * freqsL[v] * t + v * 0.7;
        const wR = 2 * Math.PI * freqsR[v] * t + v * 1.3;
        // Soft rich warm tone (fundamental + gentle 2nd + tiny 3rd)
        sL += Math.sin(wL) + 0.18 * Math.sin(2 * wL) + 0.04 * Math.sin(3 * wL);
        sR += Math.sin(wR) + 0.18 * Math.sin(2 * wR) + 0.04 * Math.sin(3 * wR);
      }

      const amp = env * breath * noteScale * 0.33;
      addStereoSample(buf, startSample + i, sL * amp, sR * amp);
    }
  }
}

/**
 * Deep Warm Bass / Cello Foundation Note:
 * Grounding fundamental + soft 2nd harmonic warmth centered smoothly in stereo field.
 */
function addWarmBassNote(buf, noteName, startSec, durSec, velocity = 0.45) {
  const freq = midiToFreq(noteName);
  const startSample = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round((durSec + 0.6) * SAMPLE_RATE);
  const attackSamples = Math.round(0.055 * SAMPLE_RATE);
  const durSamples = Math.round(durSec * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (i < attackSamples) {
      env = 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples));
    } else if (i > durSamples) {
      env = Math.exp(-(t - durSec) / 0.35);
    } else {
      env = 0.72 + 0.28 * Math.exp(-t / 1.2);
    }

    const w = 2 * Math.PI * freq * t;
    const sig = (Math.sin(w) + 0.28 * Math.sin(2 * w) + 0.06 * Math.sin(3 * w)) * env * velocity * 0.22;
    addStereoSample(buf, startSample + i, sig, sig);
  }
}

/**
 * Subtle Supporting Celesta / Soft Bell Accent (Theme 1 supporting sparkle only):
 * Soft 32ms swell onset (zero sharp 'ding' click), filtered warm harmonics, quiet level.
 */
function addSoftCelestaAccent(buf, noteName, startSec, durSec, velocity = 0.14, pan = 0.2) {
  const freq = midiToFreq(noteName);
  if (freq > 1400) return; // Keep strictly below shrill frequencies
  const startSample = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round((durSec + 0.8) * SAMPLE_RATE);
  const attackSamples = Math.round(0.032 * SAMPLE_RATE);

  const lGain = Math.sqrt(0.5 * (1 - pan));
  const rGain = Math.sqrt(0.5 * (1 + pan));

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    let env = i < attackSamples
      ? 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples))
      : Math.exp(-(t - 0.032) / 0.75);

    const w = 2 * Math.PI * freq * t;
    // Pure gentle celesta shimmer (no metallic inharmonic clangs)
    const sig = (Math.sin(w) + 0.22 * Math.exp(-t / 0.35) * Math.sin(2 * w)) * env * velocity * 0.16;
    addStereoSample(buf, startSample + i, sig * lGain, sig * rGain);
  }
}

/**
 * Circular Stereo Hall Reverb (Schroeder/Freeverb-inspired 6 Comb + 3 Allpass per channel).
 * Runs two full passes over the circular buffer so bar-8 reverb tails carry smoothly into bar 1.
 */
function applyCircularStereoReverb(buf, wetMix = 0.32, feedback = 0.78, damp = 0.45) {
  const combDelaysL = [558, 594, 639, 678, 711, 745];
  const combDelaysR = combDelaysL.map(d => d + 13); // Stereo width offset
  const allpassDelaysL = [112, 171, 228];
  const allpassDelaysR = [119, 179, 237];

  function processChannel(input, combDelays, apDelays) {
    const combs = combDelays.map(d => ({
      buf: new Float32Array(d),
      idx: 0,
      filterStore: 0
    }));
    const allpasses = apDelays.map(d => ({
      buf: new Float32Array(d),
      idx: 0
    }));

    const out = new Float32Array(TOTAL_SAMPLES);
    const damp1 = damp;
    const damp2 = 1.0 - damp1;

    // 2 circular passes: pass 0 primes delay lines seamlessly from loop end; pass 1 writes clean wet signal
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < TOTAL_SAMPLES; i++) {
        const inp = input[i] * 0.18;
        let combSum = 0;

        for (let c = 0; c < combs.length; c++) {
          const cb = combs[c];
          const output = cb.buf[cb.idx];
          cb.filterStore = output * damp2 + cb.filterStore * damp1;
          cb.buf[cb.idx] = inp + cb.filterStore * feedback;
          cb.idx = (cb.idx + 1) % cb.buf.length;
          combSum += output;
        }

        let y = combSum;
        for (let a = 0; a < allpasses.length; a++) {
          const ap = allpasses[a];
          const bufOut = ap.buf[ap.idx];
          ap.buf[ap.idx] = y + bufOut * 0.5;
          y = -y + bufOut;
          ap.idx = (ap.idx + 1) % ap.buf.length;
        }

        if (pass === 1) {
          out[i] = y;
        }
      }
    }
    return out;
  }

  const wetL = processChannel(buf.left, combDelaysL, allpassDelaysL);
  const wetR = processChannel(buf.right, combDelaysR, allpassDelaysR);
  const dryMix = 1.0 - wetMix * 0.45;

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    buf.left[i] = buf.left[i] * dryMix + wetL[i] * wetMix;
    buf.right[i] = buf.right[i] * dryMix + wetR[i] * wetMix;
  }
}

/**
 * Analog Warmth Mastering Stage:
 * Circular highpass (32Hz DC clean), circular 2-pole gentle lowpass (4600Hz warmth),
 * RMS normalization to comfortable relaxing background loudness (-18 dBFS), and soft limiting.
 */
function masterBuffer(buf, targetRms = 0.13) {
  // 2-pole circular lowpass & 1-pole DC removal
  const lpRc = 1.0 / (2 * Math.PI * 6200);
  const dt = 1.0 / SAMPLE_RATE;
  const alphaLp = dt / (lpRc + dt);

  for (const ch of ["left", "right"]) {
    const arr = buf[ch];
    let mean = 0;
    for (let i = 0; i < TOTAL_SAMPLES; i++) mean += arr[i];
    mean /= TOTAL_SAMPLES;
    for (let i = 0; i < TOTAL_SAMPLES; i++) arr[i] -= mean;

    // 2 circular lowpass passes
    let y1 = arr[TOTAL_SAMPLES - 1];
    let y2 = y1;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < TOTAL_SAMPLES; i++) {
        y1 = y1 + alphaLp * (arr[i] - y1);
        y2 = y2 + alphaLp * (y1 - y2);
        if (pass === 1) arr[i] = y2;
      }
    }
  }

  // RMS Loudness Normalization
  let sumSq = 0;
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    sumSq += buf.left[i] * buf.left[i] + buf.right[i] * buf.right[i];
  }
  const currentRms = Math.sqrt(sumSq / (TOTAL_SAMPLES * 2));
  const scale = currentRms > 0 ? targetRms / currentRms : 1.0;

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    // Soft saturation prevents harsh digital clipping while keeping warmth
    buf.left[i] = Math.tanh(buf.left[i] * scale * 0.92);
    buf.right[i] = Math.tanh(buf.right[i] * scale * 0.92);
  }
}

/**
 * Write 16-bit Stereo PCM WAV file
 */
function writeStereoWav(filePath, buf) {
  const numChannels = 2;
  const bitsPerSample = 16;
  const byteRate = SAMPLE_RATE * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = TOTAL_SAMPLES * blockAlign;

  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20);  // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const l = Math.max(-1, Math.min(1, buf.left[i]));
    const r = Math.max(-1, Math.min(1, buf.right[i]));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
  return buffer.length;
}

// =========================================================================
// COMPOSITION 1: CELESTIAL CAROL (90 BPM in 3/4, 12 bars = 24.0s)
// Key of G Major. Warm strings, flowing piano 3/4 sway, lyrical melody,
// and ONLY subtle celesta bell shimmer supporting underneath.
// =========================================================================
function composeCelestialCarol() {
  const buf = createStereoBuffer();
  const beat = 60 / 90; // 0.6667s per beat, 2.0s per 3/4 bar

  const bars = [
    { bass: "G2",  pad: ["G3", "B3", "D4", "A4"],  arp: ["G3", "D4", "A4", "B4", "D4", "A4"], mel: [[0, "D5", 1.3], [2, "B4", 0.65]] },
    { bass: "G2",  pad: ["G3", "B3", "D4", "F#4"], arp: ["G3", "D4", "F#4", "B4", "D4", "F#4"], mel: [[0, "A4", 0.65], [1, "B4", 1.3]] },
    { bass: "F#2", pad: ["D3", "A3", "D4", "F#4"], arp: ["A3", "D4", "F#4", "A4", "D4", "F#4"], mel: [[0, "A4", 1.85]] },
    { bass: "F#2", pad: ["D3", "A3", "D4", "F#4"], arp: ["A3", "D4", "E4", "A4", "D4", "E4"],  mel: [[0, "F#4", 0.65], [1, "G4", 0.65], [2, "A4", 0.65]] },

    { bass: "E2",  pad: ["E3", "G3", "B3", "F#4"], arp: ["E3", "B3", "F#4", "G4", "B3", "F#4"], mel: [[0, "B4", 1.3], [2, "D5", 0.65]] },
    { bass: "E2",  pad: ["E3", "G3", "B3", "D4"],  arp: ["E3", "B3", "D4", "G4", "B3", "D4"],  mel: [[0, "E5", 0.95], [1.5, "D5", 0.95]] },
    { bass: "C3",  pad: ["E3", "G3", "B3", "D4"],  arp: ["C3", "G3", "D4", "E4", "G3", "D4"],  mel: [[0, "B4", 1.85]] },
    { bass: "C3",  pad: ["E3", "G3", "B3", "D4"],  arp: ["C3", "G3", "B3", "E4", "G3", "B3"],  mel: [[0, "G4", 0.65], [1, "A4", 1.25]] },

    { bass: "A2",  pad: ["A3", "C4", "E4", "B4"],  arp: ["A2", "E3", "B3", "C4", "E4", "B3"],  mel: [[0, "E5", 1.3], [2, "D5", 0.65]] },
    { bass: "B2",  pad: ["G3", "B3", "D4", "A4"],  arp: ["B2", "G3", "D4", "G4", "D4", "B3"],  mel: [[0, "B4", 1.3], [2, "A4", 0.65]] },
    { bass: "C3",  pad: ["E3", "G3", "C4", "D4"],  arp: ["C3", "G3", "D4", "E4", "G4", "D4"],  mel: [[0, "G4", 0.65], [1, "A4", 0.65], [2, "B4", 0.65]] },
    { bass: "D3",  pad: ["D3", "G3", "A3", "D4"],  arp: ["D3", "A3", "D4", "G4", "D4", "A3"],  mel: [[0, "A4", 1.9]] }
  ];

  bars.forEach((b, barIdx) => {
    const barStart = barIdx * 3 * beat;

    // Warm grounding bass on beat 1 (balanced so it supports without muddying)
    addWarmBassNote(buf, b.bass, barStart, 2.7 * beat, 0.34);

    // Rich sustained strings/choir pad every 2 bars (smooth overlaps)
    if (barIdx % 2 === 0) {
      addWarmPadChord(buf, b.pad, barStart, 6.0 * beat, 0.44, { fadeIn: 1.0, fadeOut: 1.5, lfoHz: 0.19 });
    }

    // Gentle 3/4 piano eighth-note accompaniment sway
    b.arp.forEach((note, stepIdx) => {
      const t = barStart + stepIdx * (beat * 0.5);
      const dyn = stepIdx === 0 ? 0.34 : (stepIdx % 2 === 0 ? 0.28 : 0.23);
      addFeltPianoNote(buf, note, t, 1.15, dyn, -0.15 + (stepIdx / 5) * 0.2);
    });

    // Expressive singing piano melody
    b.mel.forEach(([beatOff, note, durBeats]) => {
      addFeltPianoNote(buf, note, barStart + beatOff * beat, durBeats * beat * 1.15, 0.58, 0.14);
    });

    // Subtle soft celesta sparkle ONLY on gentle phrase peaks (supporting layer, never dominant)
    if (barIdx === 0 || barIdx === 4 || barIdx === 8 || barIdx === 10) {
      const accentNote = b.mel[0][1];
      addSoftCelestaAccent(buf, accentNote, barStart + 0.04, 1.2, 0.18, barIdx % 4 === 0 ? 0.26 : -0.26);
    }
  });

  applyCircularStereoReverb(buf, 0.34, 0.80, 0.48);
  masterBuffer(buf, 0.13);
  return buf;
}

// =========================================================================
// COMPOSITION 2: DREAMY AMBIENT (80 BPM in 4/4 half-time, 8 bars = 24.0s)
// Key of D Major. Deep lush synth pads, warm sub-bass, sparse floating piano,
// zero metallic or bell sounds anywhere.
// =========================================================================
function composeDreamyAmbient() {
  const buf = createStereoBuffer();
  const beat = 60 / 80; // 0.75s/beat, 3.0s/bar

  const sections = [
    { start: 0.0,  dur: 6.0, bass: "D2",  pad: ["D3", "A3", "E4", "F#4"], mel: [[0.5, "F#4", 2.4], [3.6, "A4", 2.2], [5.0, "E5", 2.4]] },
    { start: 6.0,  dur: 6.0, bass: "B1",  pad: ["B2", "F#3", "C#4", "D4"], mel: [[6.8, "D5", 2.5], [9.8, "C#5", 2.0], [11.2, "A4", 2.2]] },
    { start: 12.0, dur: 6.0, bass: "G2",  pad: ["G3", "B3", "D4", "A4"],   mel: [[12.6, "B4", 2.6], [15.4, "D5", 2.4], [17.0, "F#4", 2.2]] },
    { start: 18.0, dur: 6.0, bass: "A2",  pad: ["E3", "A3", "B3", "E4"],   mel: [[18.8, "E4", 2.5], [21.5, "F#4", 2.2]] }
  ];

  sections.forEach((sec, idx) => {
    // Warm sub-bass foundation balanced cleanly below airy pads
    addWarmBassNote(buf, sec.bass, sec.start, sec.dur - 0.15, 0.32);

    // Primary lush stereo synth pad with long organic breath
    addWarmPadChord(buf, sec.pad, sec.start, sec.dur, 0.72, {
      fadeIn: 1.8,
      fadeOut: 2.4,
      lfoHz: 0.12 + idx * 0.015
    });

    // Floating soft felt piano drops suspended over the pads
    sec.mel.forEach(([tSec, note, dur], mIdx) => {
      addFeltPianoNote(buf, note, tSec, dur, 0.44, mIdx % 2 === 0 ? -0.18 : 0.18);
    });
  });

  // Extra soft high harmonic pad octave glow (D4, A4) bridging bar 4 -> bar 1 seamlessly
  addWarmPadChord(buf, ["A4", "E5", "F#5"], 3.0, 6.0, 0.28, { fadeIn: 2.0, fadeOut: 2.5, lfoHz: 0.11 });
  addWarmPadChord(buf, ["A4", "D5", "E5"], 15.0, 6.0, 0.28, { fadeIn: 2.0, fadeOut: 2.5, lfoHz: 0.13 });

  applyCircularStereoReverb(buf, 0.46, 0.84, 0.52);
  masterBuffer(buf, 0.13);
  return buf;
}

// =========================================================================
// COMPOSITION 3: GENTLE PIANO FLOW (80 BPM in 4/4, 8 bars = 24.0s)
// Key of F Major. Intimate cinematic felt-piano arpeggios, expressive melody,
// warm bass notes, and ultra-soft supporting string bed.
// =========================================================================
function composeGentlePianoFlow() {
  const buf = createStereoBuffer();
  const beat = 60 / 80; // 0.75s/beat, 3.0s/bar
  const step = beat * 0.5; // 0.375s flowing eighth note

  const bars = [
    { bass: "F2",  pad: ["F3", "C4", "A4"],  arp: ["F3", "C4", "G4", "A4", "C4", "G4", "A4", "C4"],  mel: [[0, "A4", 1.8], [2.5, "C5", 1.4]] },
    { bass: "E2",  pad: ["E3", "C4", "G4"],  arp: ["E3", "C4", "G4", "C5", "G4", "C4", "G4", "C4"],  mel: [[0, "G4", 2.0], [3.0, "E4", 1.0]] },
    { bass: "D2",  pad: ["D3", "A3", "F4"],  arp: ["D3", "A3", "E4", "F4", "A4", "F4", "E4", "A3"],  mel: [[0, "F4", 1.8], [2.5, "A4", 0.7], [3.2, "G4", 0.8]] },
    { bass: "Bb2", pad: ["Bb3", "F4", "C5"], arp: ["Bb2", "F3", "C4", "D4", "F4", "D4", "C4", "F3"], mel: [[0, "F4", 3.4]] },

    { bass: "G2",  pad: ["G3", "D4", "Bb4"], arp: ["G2", "D3", "A3", "Bb3", "D4", "Bb3", "A3", "D3"], mel: [[0, "Bb4", 1.2], [1.5, "A4", 1.2], [3.0, "G4", 0.9]] },
    { bass: "A2",  pad: ["A3", "F4", "C5"],  arp: ["A2", "F3", "C4", "F4", "A4", "F4", "C4", "F3"],  mel: [[0, "C5", 1.8], [2.5, "A4", 1.4]] },
    { bass: "Bb2", pad: ["Bb3", "D4", "G4"], arp: ["Bb2", "F3", "C4", "D4", "G4", "D4", "C4", "F3"], mel: [[0, "D5", 1.3], [1.75, "C5", 1.1], [3.0, "Bb4", 0.9]] },
    { bass: "C3",  pad: ["C3", "G3", "E4"],  arp: ["C3", "G3", "D4", "E4", "G4", "E4", "D4", "G3"],  mel: [[0, "G4", 1.9], [2.5, "E4", 1.5]] }
  ];

  bars.forEach((b, barIdx) => {
    const barStart = barIdx * 4 * beat;

    // Gentle piano left-hand bass octave note on beat 1
    addFeltPianoNote(buf, b.bass, barStart, 2.6, 0.42, -0.22);
    // Warm subtle string/cello foundation every bar
    addWarmBassNote(buf, b.bass, barStart, 2.8, 0.22);
    if (barIdx % 2 === 0) {
      addWarmPadChord(buf, b.pad, barStart, 6.0, 0.22, { fadeIn: 1.2, fadeOut: 1.6, lfoHz: 0.14 });
    }

    // Flowing, expressive left-hand eighth-note piano accompaniment
    b.arp.forEach((note, sIdx) => {
      const vel = 0.27 + 0.06 * Math.sin((Math.PI * sIdx) / 7);
      addFeltPianoNote(buf, note, barStart + sIdx * step, 1.35, vel, -0.18 + (sIdx / 7) * 0.22);
    });

    // Singing right-hand piano melody
    b.mel.forEach(([beatOff, note, durBeats], mIdx) => {
      const vel = mIdx === 0 ? 0.56 : 0.48;
      addFeltPianoNote(buf, note, barStart + beatOff * beat, durBeats * beat * 1.2, vel, 0.16);
    });
  });

  applyCircularStereoReverb(buf, 0.28, 0.74, 0.45);
  masterBuffer(buf, 0.13);
  return buf;
}

// =========================================================================
// ACOUSTIC & SPECTRAL DIAGNOSTICS
// =========================================================================
function analyzeTrack(name, buf) {
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const al = Math.abs(buf.left[i]);
    const ar = Math.abs(buf.right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    sumSq += buf.left[i] * buf.left[i] + buf.right[i] * buf.right[i];
  }
  const rms = Math.sqrt(sumSq / (TOTAL_SAMPLES * 2));
  const seamDiffL = Math.abs(buf.left[TOTAL_SAMPLES - 1] - buf.left[0]);
  const seamDiffR = Math.abs(buf.right[TOTAL_SAMPLES - 1] - buf.right[0]);

  // Analyze spectral balance across 4 frequency regions via windowed DFT chunks
  const N = 2048;
  const bands = { bass: 0, mid: 0, upperMid: 0, highs: 0 };
  const checkPoints = [2.0, 8.0, 14.0, 20.0];
  for (const tSec of checkPoints) {
    const start = Math.floor(tSec * SAMPLE_RATE);
    for (let k = 1; k < N / 2; k++) {
      const freq = (k * SAMPLE_RATE) / N;
      let re = 0;
      let im = 0;
      for (let n = 0; n < N; n++) {
        const w = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
        const x = buf.left[(start + n) % TOTAL_SAMPLES] * w;
        const ang = (2 * Math.PI * k * n) / N;
        re += x * Math.cos(ang);
        im -= x * Math.sin(ang);
      }
      const pwr = re * re + im * im;
      if (freq < 250) bands.bass += pwr;
      else if (freq < 1500) bands.mid += pwr;
      else if (freq < 4000) bands.upperMid += pwr;
      else bands.highs += pwr;
    }
  }
  const tot = bands.bass + bands.mid + bands.upperMid + bands.highs || 1;

  console.log(`\n[Audio Analysis] ${name}`);
  console.log(`  Peak Amplitude : ${peak.toFixed(4)} (${(20 * Math.log10(peak || 1e-6)).toFixed(1)} dBFS)`);
  console.log(`  RMS Loudness   : ${rms.toFixed(4)} (${(20 * Math.log10(rms || 1e-6)).toFixed(1)} dBFS)`);
  console.log(`  Loop Seam Diff : L=${seamDiffL.toFixed(5)}, R=${seamDiffR.toFixed(5)}`);
  console.log(`  Spectrum Share : Bass(<250Hz)=${((bands.bass / tot) * 100).toFixed(1)}% | Mid(250-1.5kHz)=${((bands.mid / tot) * 100).toFixed(1)}% | UpperMid(1.5-4kHz)=${((bands.upperMid / tot) * 100).toFixed(1)}% | Highs(>4kHz)=${((bands.highs / tot) * 100).toFixed(2)}%`);
}

console.log("Generating FairTyper Phase 8.2 original instrumental tracks...");

const tracks = [
  { name: "Celestial Carol", file: "celestial-carol.wav", fn: composeCelestialCarol },
  { name: "Dreamy Ambient", file: "dreamy-ambient.wav", fn: composeDreamyAmbient },
  { name: "Gentle Piano Flow", file: "gentle-piano-flow.wav", fn: composeGentlePianoFlow }
];

for (const t of tracks) {
  const buf = t.fn();
  analyzeTrack(t.name, buf);
  const bytes = writeStereoWav(path.join(OUT_DIR, t.file), buf);
  console.log(`  Saved -> assets/audio/${t.file} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
}
