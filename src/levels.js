// Pure audio-analysis helpers. No DOM or Web Audio objects, so they are easy to unit test.

export const BANDS = {
  bass: [20, 250],
  mid: [250, 2000],
  treble: [2000, 12000],
};

/**
 * Average the FFT bins that fall in each band into 0..1 levels.
 * @param {ArrayLike<number>} data byte frequency data (0..255), as from AnalyserNode.getByteFrequencyData
 * @param {number} sampleRate AudioContext.sampleRate
 * @param {number} fftSize AnalyserNode.fftSize
 * @returns {{bass:number, mid:number, treble:number}}
 */
export function bandLevels(data, sampleRate, fftSize) {
  const binHz = sampleRate / fftSize;
  const out = {};
  for (const [name, [lo, hi]] of Object.entries(BANDS)) {
    const from = Math.max(0, Math.floor(lo / binHz));
    const to = Math.min(data.length - 1, Math.ceil(hi / binHz));
    let sum = 0;
    let count = 0;
    for (let i = from; i <= to; i++) {
      sum += data[i];
      count++;
    }
    out[name] = count ? sum / count / 255 : 0;
  }
  return out;
}

/**
 * Fast attack, slow release smoothing, so beats punch in and fade out gently.
 * Returns a new levels object; `prev` is not mutated.
 */
export function smoothLevels(prev, next, attack = 0.6, release = 0.12) {
  const out = {};
  for (const key of Object.keys(BANDS)) {
    const p = prev?.[key] ?? 0;
    const n = next[key] ?? 0;
    out[key] = p + (n - p) * (n > p ? attack : release);
  }
  return out;
}
