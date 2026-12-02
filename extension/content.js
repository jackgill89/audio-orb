import { createOrb } from '../src/orb.js';
import { bandLevels, smoothLevels } from '../src/levels.js';

const STORAGE_KEY = 'audioOrbEnabled';
const SVG_NS = 'http://www.w3.org/2000/svg';

// createMediaElementSource can only be called once per element, so remember the graph.
const graphs = new WeakMap();

let wanted = false; // what the user chose (persisted)
let running = null; // { video, canvas, orb, raf, observer } while the orb is showing

const getPlayer = () => document.getElementById('movie_player');
const getVideo = () => document.querySelector('#movie_player video.html5-main-video') || document.querySelector('#movie_player video');

function ensureGraph(video) {
  let graph = graphs.get(video);
  if (!graph) {
    const ctx = new AudioContext();
    const source = ctx.createMediaElementSource(video);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.75;
    // Sound must keep flowing to the speakers, now through the analyser.
    source.connect(analyser);
    analyser.connect(ctx.destination);
    graph = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
    graphs.set(video, graph);
  }
  if (graph.ctx.state === 'suspended') graph.ctx.resume();
  return graph;
}

function show() {
  const player = getPlayer();
  const video = getVideo();
  if (!player || !video || running?.video === video) return;
  hide();

  const graph = ensureGraph(video);
  const container = player.querySelector('.html5-video-container') || player;
  const canvas = document.createElement('canvas');
  canvas.className = 'audio-orb-canvas';
  container.appendChild(canvas);
  video.classList.add('audio-orb-hidden');

  const orb = createOrb(canvas);
  const fit = () => orb.resize(player.clientWidth, player.clientHeight);
  const observer = new ResizeObserver(fit);
  observer.observe(player);
  fit();

  let levels = { bass: 0, mid: 0, treble: 0 };
  let last = performance.now();
  const state = { video, canvas, orb, observer, raf: 0 };
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    graph.analyser.getByteFrequencyData(graph.data);
    levels = smoothLevels(levels, bandLevels(graph.data, graph.ctx.sampleRate, graph.analyser.fftSize));
    orb.update(levels, dt);
    state.raf = requestAnimationFrame(frame);
  };
  state.raf = requestAnimationFrame(frame);
  running = state;
}

function hide() {
  if (!running) return;
  cancelAnimationFrame(running.raf);
  running.observer.disconnect();
  running.orb.dispose();
  running.canvas.remove();
  running.video.classList.remove('audio-orb-hidden');
  running = null;
}

function setWanted(value) {
  wanted = value;
  try { chrome.storage.local.set({ [STORAGE_KEY]: value }); } catch { /* storage unavailable */ }
  sync();
}

// Bring the page in line with `wanted`: button present, orb on or off.
function sync() {
  ensureButton();
  const btn = document.querySelector('.audio-orb-btn');
  if (btn) btn.setAttribute('aria-pressed', String(wanted));
  if (wanted) {
    // An AudioContext made before the user has ever interacted with the page starts
    // suspended, which would silence the video. Wait for a click in that case.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    show();
  } else {
    hide();
  }
}

function ensureButton() {
  const controls = document.querySelector('.ytp-right-controls');
  if (!controls || controls.querySelector('.audio-orb-btn')) return;
  const btn = document.createElement('button');
  btn.className = 'ytp-button audio-orb-btn';
  btn.type = 'button';
  btn.title = 'Audio Orb: show a visualiser instead of the video';
  btn.setAttribute('aria-label', 'Toggle Audio Orb visualiser');
  btn.setAttribute('aria-pressed', String(wanted));

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  const ring = document.createElementNS(SVG_NS, 'circle');
  Object.entries({ cx: 18, cy: 18, r: 12, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '4 3' })
    .forEach(([k, v]) => ring.setAttribute(k, v));
  const core = document.createElementNS(SVG_NS, 'circle');
  core.setAttribute('class', 'core');
  Object.entries({ cx: 18, cy: 18, r: 6, fill: '#fff' }).forEach(([k, v]) => core.setAttribute(k, v));
  svg.append(ring, core);
  btn.append(svg);

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setWanted(!wanted);
  });
  controls.prepend(btn);
}

// YouTube is a single-page app, so the player (and our button) can be rebuilt without a page load.
setInterval(() => {
  if (running && (!running.canvas.isConnected || running.video !== getVideo())) hide();
  sync();
}, 1000);
document.addEventListener('yt-navigate-finish', sync);
// If the page had no user activation yet, start the orb on the first interaction.
['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, () => wanted && !running && sync(), { capture: true }));

try {
  chrome.storage.local.get(STORAGE_KEY, (res) => {
    wanted = Boolean(res?.[STORAGE_KEY]);
    sync();
  });
} catch {
  sync();
}
