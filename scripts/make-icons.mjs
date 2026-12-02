// Generates the extension icons (PNG) with no dependencies: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

// Supersampled so the edges are smooth.
function png(size, pixel) {
  const SS = 3;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
        }
      }
      const n = SS * SS;
      const out = a === 0 ? [0, 0, 0, 0] : [r / a, g / a, b / a, a / n];
      raw.set(out.map(Math.round), y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// A glowing magenta-to-cyan orb on a dark rounded tile.
function icon(u, v) {
  const cx = u - 0.5, cy = v - 0.5;
  const tile = Math.max(Math.abs(cx), Math.abs(cy)) < 0.5 && Math.hypot(Math.max(Math.abs(cx) - 0.38, 0), Math.max(Math.abs(cy) - 0.38, 0)) < 0.12;
  if (!tile) return [0, 0, 0, 0];
  const d = Math.hypot(cx, cy);
  if (d < 0.27) {
    const t = Math.min(1, Math.max(0, (cy + 0.27) / 0.54));
    const light = 1 - Math.hypot(cx + 0.08, cy + 0.1) * 1.4;
    const mix = (a, b) => a + (b - a) * t;
    const k = 0.75 + Math.max(0, light) * 0.35;
    return [mix(240, 40) * k, mix(60, 220) * k, mix(170, 245) * k, 255].map((x) => Math.min(255, x));
  }
  if (d < 0.36) {
    const glow = 1 - (d - 0.27) / 0.09;
    return [91, 227, 245, 255 * glow * 0.5].map((x, i) => (i === 3 ? x : x));
  }
  return [8, 10, 24, 255];
}

mkdirSync(new URL('../extension/icons/', import.meta.url), { recursive: true });
for (const size of [16, 48, 128]) {
  writeFileSync(new URL(`../extension/icons/icon-${size}.png`, import.meta.url), png(size, icon));
}
console.log('icons written to extension/icons/');
