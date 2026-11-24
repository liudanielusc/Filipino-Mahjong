// Small synthesized sound effects (Web Audio): no audio files, so nothing to license or download.
// The context is created on the first user gesture, as browsers and iOS require.

export type Cue = 'select' | 'discard' | 'claim' | 'instant' | 'turn' | 'win' | 'lose' | 'draw';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture (first tap) so later sounds may play. */
export function unlockAudio(): void {
  audio();
}

function tone(a: AudioContext, freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(a.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

/** A short filtered noise burst: the "clack" of a tile on felt. */
function clack(a: AudioContext, start: number, gain: number, freq = 1900) {
  const len = Math.floor(a.sampleRate * 0.06);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.4;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(start);
}

export function play(cue: Cue): void {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  switch (cue) {
    case 'select':
      clack(a, t, 0.18, 3200);
      break;
    case 'discard':
      clack(a, t, 0.55);
      clack(a, t + 0.035, 0.18, 1200);
      break;
    case 'claim':
      clack(a, t, 0.4);
      tone(a, 660, t + 0.02, 0.18, 0.08, 'triangle');
      tone(a, 990, t + 0.1, 0.22, 0.07, 'triangle');
      break;
    case 'instant':
      tone(a, 1318, t, 0.15, 0.05, 'triangle');
      tone(a, 1760, t + 0.07, 0.2, 0.05, 'triangle');
      break;
    case 'turn':
      tone(a, 880, t, 0.1, 0.035);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.09, 0.35, 0.09, 'triangle'));
      break;
    case 'lose':
      tone(a, 392, t, 0.25, 0.06, 'triangle');
      tone(a, 330, t + 0.12, 0.35, 0.06, 'triangle');
      break;
    case 'draw':
      tone(a, 220, t, 0.4, 0.07);
      break;
  }
}
