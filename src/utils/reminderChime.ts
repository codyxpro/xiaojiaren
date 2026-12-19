/**
 * Synthesizes an original warm home reminder chime using Web Audio API
 * bell/celesta harmonics (gentle pentatonic ascending motif with a soft
 * major resolution chord). Fully original — not modeled after any railway
 * or third-party trademarked jingle.
 */

interface ChimeNote {
  freq: number;
  startSec: number;
  durationSec: number;
  velocity?: number;
}

// Original gentle home-bell motif (D5 -> E5 -> G5 -> A5 -> G5)
const SINGLE_PHRASE_NOTES: ChimeNote[] = [
  { freq: 587.33, startSec: 0.0, durationSec: 0.34, velocity: 0.85 }, // D5
  { freq: 659.25, startSec: 0.14, durationSec: 0.34, velocity: 0.88 }, // E5
  { freq: 783.99, startSec: 0.28, durationSec: 0.36, velocity: 0.94 }, // G5
  { freq: 880.0, startSec: 0.42, durationSec: 0.38, velocity: 0.98 }, // A5
  { freq: 783.99, startSec: 0.58, durationSec: 0.42, velocity: 0.9 }, // G5
];

const PHRASE_STRIDE_SEC = 0.86;

const buildReminderChimeNotes = (repeats: number): { notes: ChimeNote[]; voiceDelayMs: number } => {
  const safeRepeats = Math.max(1, Math.min(6, Math.round(repeats)));
  const notes: ChimeNote[] = [];

  for (let i = 0; i < safeRepeats; i++) {
    const offset = i * PHRASE_STRIDE_SEC;
    for (const n of SINGLE_PHRASE_NOTES) {
      notes.push({
        freq: n.freq,
        startSec: offset + n.startSec,
        durationSec: n.durationSec,
        velocity: n.velocity,
      });
    }
  }

  // Warm G-major bell resolution chord (G4 + B4 + D5 + G5)
  const chordStartSec = safeRepeats * PHRASE_STRIDE_SEC + 0.04;
  notes.push(
    { freq: 392.0, startSec: chordStartSec, durationSec: 0.88, velocity: 0.55 },
    { freq: 493.88, startSec: chordStartSec, durationSec: 0.88, velocity: 0.6 },
    { freq: 587.33, startSec: chordStartSec, durationSec: 0.9, velocity: 0.66 },
    { freq: 783.99, startSec: chordStartSec, durationSec: 0.92, velocity: 0.62 }
  );

  const voiceDelayMs = Math.round((chordStartSec + 0.32) * 1000);
  return { notes, voiceDelayMs };
};

const scheduleBellNote = (
  ctx: AudioContext,
  destination: AudioNode,
  note: ChimeNote,
  baseTime: number,
  masterGainScale: number
) => {
  const start = baseTime + note.startSec;
  const vel = (note.velocity ?? 0.9) * masterGainScale;

  // Fundamental + soft celesta 2x & subtle 3x overtones
  const partials: Array<{ ratio: number; weight: number; decayScale: number }> = [
    { ratio: 1.0, weight: 0.24, decayScale: 1.0 },
    { ratio: 1.0018, weight: 0.06, decayScale: 0.95 },
    { ratio: 2.0, weight: 0.075, decayScale: 0.65 },
    { ratio: 3.0, weight: 0.02, decayScale: 0.4 },
  ];

  for (const p of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq * p.ratio, start);

    const peak = Math.max(0.002, vel * p.weight);
    const partialEnd = start + note.durationSec * p.decayScale;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(start + 0.05, partialEnd));

    osc.connect(gain);
    gain.connect(destination);
    osc.start(start);
    osc.stop(Math.max(start + 0.06, partialEnd + 0.02));
  }
};

/**
 * Plays the original warm reminder chime and returns the recommended delay (ms)
 * before starting a spoken announcement cleanly.
 */
export const playReminderChime = (
  ctx: AudioContext,
  options?: { gentle?: boolean; repeats?: number }
): number => {
  const gentle = Boolean(options?.gentle);
  const repeats = options?.repeats ?? 2;
  const { notes, voiceDelayMs } = buildReminderChimeNotes(repeats);
  const masterScale = gentle ? 0.72 : 1.0;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 4600;
  filter.Q.value = 0.7;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;

  filter.connect(compressor);
  compressor.connect(ctx.destination);

  const now = ctx.currentTime + 0.02;
  for (const note of notes) {
    scheduleBellNote(ctx, filter, note, now, masterScale);
  }

  return voiceDelayMs;
};
