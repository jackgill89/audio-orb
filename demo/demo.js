import { createOrb } from '../src/orb.js';
import { bandLevels, smoothLevels } from '../src/levels.js';

const $ = (id) => document.getElementById(id);
const canvas = $('orb');
const player = $('player');
const statusEl = $('status');

const orb = createOrb(canvas);
const fit = () => orb.resize(innerWidth, innerHeight);
addEventListener('resize', fit);
fit();

let ctx = null;
let analyser = null;
let freq = null;
let mediaSource = null; // an <audio> element can only be wrapped once
let active = null; // { stop() } for the current source

function ensureAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.75;
    freq = new Uint8Array(analyser.frequencyBinCount);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function setStatus(text) { statusEl.textContent = text; }

function stopActive() {
  active?.stop();
  active = null;
  $('stop').hidden = true;
  player.hidden = true;
}

function started(label, stop) {
  stopActive();
  active = { stop };
  $('stop').hidden = false;
  setStatus(label);
}

// Built-in beat: kick on every beat, hats on offbeats, a little arpeggio. All synthesised.
function playSynth() {
  ensureAudio();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(analyser);
  analyser.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, a) => (a[i] = Math.random() * 2 - 1));

  const bpm = 112;
  const step = 60 / bpm / 2; // eighth notes
  const scale = [57, 60, 64, 67, 69, 72, 76, 79]; // A minor pentatonic-ish
  let next = ctx.currentTime + 0.05;
  let n = 0;

  const kick = (t) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.4);
  };
  const hat = (t) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(f).connect(g).connect(master);
    s.start(t);
  };
  const pluck = (t, midi) => {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.35);
  };

  const schedule = () => {
    while (next < ctx.currentTime + 0.2) {
      if (n % 2 === 0) kick(next);
      else hat(next);
      if (n % 4 === 3 || n % 8 === 0) pluck(next, scale[(n * 3 + (n >> 3)) % scale.length]);
      next += step;
      n++;
    }
  };
  const timer = setInterval(schedule, 50);
  schedule();
  started('Playing the demo beat.', () => {
    clearInterval(timer);
    master.disconnect();
    analyser.disconnect();
  });
}

async function useMic() {
  ensureAudio();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser); // not connected to the speakers, to avoid feedback
    started('Listening to your microphone.', () => {
      src.disconnect();
      stream.getTracks().forEach((t) => t.stop());
    });
  } catch {
    setStatus('Microphone access was blocked.');
  }
}

function useFile(file) {
  ensureAudio();
  player.src = URL.createObjectURL(file);
  player.hidden = false;
  if (!mediaSource) {
    mediaSource = ctx.createMediaElementSource(player);
    mediaSource.connect(analyser);
    analyser.connect(ctx.destination);
  }
  player.play().catch(() => {});
  started(`Playing ${file.name}`, () => {
    player.pause();
    URL.revokeObjectURL(player.src);
  });
}

$('synth').onclick = playSynth;
$('mic').onclick = useMic;
$('stop').onclick = () => { stopActive(); setStatus('Stopped.'); };
$('file').onchange = (e) => { if (e.target.files[0]) useFile(e.target.files[0]); };

let levels = { bass: 0, mid: 0, treble: 0 };
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (analyser) {
    analyser.getByteFrequencyData(freq);
    levels = smoothLevels(levels, bandLevels(freq, ctx.sampleRate, analyser.fftSize));
  } else {
    // Idle breathing until a source is chosen.
    const t = now / 1000;
    levels = { bass: 0.08 + 0.05 * Math.sin(t * 1.3), mid: 0.04, treble: 0.03 };
  }
  orb.update(levels, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
