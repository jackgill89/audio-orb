import test from 'node:test';
import assert from 'node:assert/strict';
import { bandLevels, smoothLevels } from '../src/levels.js';

const SAMPLE_RATE = 48000;
const FFT = 2048; // 1024 bins, about 23.4 Hz each

function spectrum(fill) {
  const data = new Uint8Array(FFT / 2);
  data.forEach((_, i) => (data[i] = fill(i * (SAMPLE_RATE / FFT))));
  return data;
}

test('silence gives zero levels', () => {
  assert.deepEqual(bandLevels(new Uint8Array(1024), SAMPLE_RATE, FFT), { bass: 0, mid: 0, treble: 0 });
});

test('a full-scale spectrum gives levels of 1', () => {
  const levels = bandLevels(spectrum(() => 255), SAMPLE_RATE, FFT);
  assert.equal(levels.bass, 1);
  assert.equal(levels.mid, 1);
  assert.equal(levels.treble, 1);
});

test('energy only in the bass band only lights up bass', () => {
  const levels = bandLevels(spectrum((hz) => (hz >= 40 && hz <= 200 ? 255 : 0)), SAMPLE_RATE, FFT);
  assert.ok(levels.bass > 0.5);
  assert.equal(levels.mid, 0);
  assert.equal(levels.treble, 0);
});

test('energy only in the treble band only lights up treble', () => {
  const levels = bandLevels(spectrum((hz) => (hz >= 4000 && hz <= 9000 ? 200 : 0)), SAMPLE_RATE, FFT);
  assert.equal(levels.bass, 0);
  assert.equal(levels.mid, 0);
  assert.ok(levels.treble > 0.3);
});

test('smoothing attacks faster than it releases and does not mutate input', () => {
  const prev = { bass: 0.5, mid: 0.5, treble: 0.5 };
  const up = smoothLevels(prev, { bass: 1, mid: 1, treble: 1 });
  const down = smoothLevels(prev, { bass: 0, mid: 0, treble: 0 });
  assert.ok(up.bass - 0.5 > 0.5 - down.bass);
  assert.deepEqual(prev, { bass: 0.5, mid: 0.5, treble: 0.5 });
});

test('smoothing copes with a missing previous state', () => {
  const out = smoothLevels(undefined, { bass: 1, mid: 0, treble: 0 });
  assert.ok(out.bass > 0 && out.bass <= 1);
});
