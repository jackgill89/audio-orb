import {
  WebGLRenderer,
  Scene,
  PerspectiveCamera,
  IcosahedronGeometry,
  ShaderMaterial,
  Mesh,
  Points,
  BufferGeometry,
  BufferAttribute,
  AdditiveBlending,
} from 'three';

const NOISE = /* glsl */ `
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
`;

const ORB_VERT = /* glsl */ `
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
varying float vDisp;
varying vec3 vNormal;
varying vec3 vView;
${NOISE}
void main() {
  float n1 = noise(position * 1.4 + uTime * 0.35);
  float n2 = noise(position * 3.5 + uTime * 0.9);
  float n3 = noise(position * 8.0 + uTime * 2.2);
  float disp = n1 * (0.12 + uBass * 0.75) + n2 * uMid * 0.28 + n3 * uTreble * 0.2;
  vDisp = disp;
  vec3 pos = position * (1.0 + uBass * 0.16) + normal * disp;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const ORB_FRAG = /* glsl */ `
uniform float uBass;
uniform float uMid;
uniform float uTreble;
varying float vDisp;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.2);
  vec3 deep = vec3(0.10, 0.07, 0.35);
  vec3 hot = vec3(0.95, 0.20, 0.65);
  vec3 cool = vec3(0.10, 0.85, 0.95);
  float t = clamp(vDisp * 1.6, 0.0, 1.0);
  vec3 base = mix(deep, hot, t);
  base = mix(base, cool, clamp(uMid * 0.8 + uTreble * 0.4, 0.0, 1.0) * rim);
  vec3 col = base + cool * rim * (0.5 + uBass) + hot * uBass * 0.25;
  gl_FragColor = vec4(col, 1.0);
}
`;

const HALO_VERT = /* glsl */ `
uniform float uTime;
uniform float uBass;
uniform float uTreble;
attribute float aSeed;
varying float vAlpha;
void main() {
  float r = 1.7 + aSeed * 0.9 + uBass * 0.6;
  float a = uTime * (0.05 + aSeed * 0.12);
  float c = cos(a), s = sin(a);
  vec3 p = normalize(position) * r;
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (1.6 + aSeed * 2.4 + uTreble * 5.0) * (6.0 / -mv.z) * 1.6;
  vAlpha = 0.25 + uTreble * 0.7;
  gl_Position = projectionMatrix * mv;
}
`;

const HALO_FRAG = /* glsl */ `
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(0.6, 0.85, 1.0, vAlpha * smoothstep(0.5, 0.0, d));
}
`;

/**
 * Create the orb on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{ background?: number|null }} [options] hex clear colour, or null for a transparent canvas
 */
export function createOrb(canvas, { background = 0x05060c } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: background === null });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if (background === null) renderer.setClearColor(0x000000, 0);
  else renderer.setClearColor(background, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);

  const uniforms = {
    uTime: { value: 0 },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uTreble: { value: 0 },
  };

  const orbMaterial = new ShaderMaterial({ uniforms, vertexShader: ORB_VERT, fragmentShader: ORB_FRAG });
  const orb = new Mesh(new IcosahedronGeometry(1, 48), orbMaterial);
  scene.add(orb);

  const COUNT = 900;
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    // Uniform points on a sphere.
    const u = Math.random() * 2 - 1;
    const t = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    positions.set([r * Math.cos(t), u, r * Math.sin(t)], i * 3);
    seeds[i] = Math.random();
  }
  const haloGeometry = new BufferGeometry();
  haloGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  haloGeometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  const haloMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: HALO_VERT,
    fragmentShader: HALO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const halo = new Points(haloGeometry, haloMaterial);
  scene.add(halo);

  function resize(width, height) {
    width = Math.max(1, Math.floor(width));
    height = Math.max(1, Math.floor(height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep the whole orb and halo in frame on tall as well as wide canvases.
    camera.position.z = 7.2 * Math.max(1, 1 / camera.aspect);
    camera.updateProjectionMatrix();
  }

  /**
   * Advance and draw one frame.
   * @param {{bass:number, mid:number, treble:number}} levels 0..1
   * @param {number} dt seconds since the last frame
   */
  function update(levels, dt = 1 / 60) {
    uniforms.uTime.value += dt;
    uniforms.uBass.value = levels.bass;
    uniforms.uMid.value = levels.mid;
    uniforms.uTreble.value = levels.treble;
    orb.rotation.y += dt * (0.15 + levels.mid * 0.6);
    orb.rotation.x += dt * 0.05;
    renderer.render(scene, camera);
  }

  function dispose() {
    orb.geometry.dispose();
    orbMaterial.dispose();
    haloGeometry.dispose();
    haloMaterial.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  resize(canvas.clientWidth || 300, canvas.clientHeight || 300);
  return { update, resize, dispose };
}
