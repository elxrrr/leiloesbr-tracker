/**
 * Pure-JS truecolor RGB PNG renderer for Apple touch icon & PWA manifest icons.
 * Uses Cloudflare Workers' native CompressionStream("deflate") for zlib IDAT framing.
 */

const PNG_CACHE = new Map();

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

function distSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  const c2 = vx * vx + vy * vy;
  const t = c2 > 0 ? Math.max(0, Math.min(1, c1 / c2)) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function blendOver(r, g, b, sr, sg, sb, alpha) {
  if (alpha <= 0) return [r, g, b];
  const a = alpha >= 1 ? 1 : alpha;
  return [
    r + (sr - r) * a,
    g + (sg - g) * a,
    b + (sb - b) * a,
  ];
}

function smoothCoverage(dist, halfWidth) {
  return Math.max(0, Math.min(1, 0.5 + halfWidth - dist));
}

async function zlibCompress(raw) {
  const cs = new CompressionStream("deflate");
  const writer = cs.writable.getWriter();
  writer.write(raw);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Render an opaque full-bleed LeiloesBR Radar PNG icon at `size` x `size`.
 * @param {number} size
 * @returns {Promise<Uint8Array>}
 */
export async function renderRadarPng(size) {
  const s = Math.max(16, Math.min(1024, Math.round(Number(size) || 192)));
  if (PNG_CACHE.has(s)) return PNG_CACHE.get(s);

  const scale = s / 64;
  const rowBytes = 1 + s * 3;
  const raw = new Uint8Array(rowBytes * s);
  const halfPx = 0.5 / scale;

  for (let y = 0; y < s; y++) {
    const rowOff = y * rowBytes;
    raw[rowOff] = 0; // filter type 0
    const gy = (y + 0.5) / scale;
    for (let x = 0; x < s; x++) {
      const gx = (x + 0.5) / scale;
      const tGrad = Math.max(0, Math.min(1, (gx + gy) / 128));
      let r = 37 + (79 - 37) * tGrad;
      let g = 99 + (70 - 99) * tGrad;
      let b = 235 + (229 - 235) * tGrad;

      const dCenter = Math.hypot(gx - 32, gy - 32);

      // Outer radar ring r=15.5, stroke=2.2, white 28%
      const aOuter = smoothCoverage(Math.abs(dCenter - 15.5), 1.1 + halfPx * 0.4) * 0.28;
      [r, g, b] = blendOver(r, g, b, 255, 255, 255, aOuter);

      // Inner radar ring r=8.8, stroke=2.2, white 58%
      const aInner = smoothCoverage(Math.abs(dCenter - 8.8), 1.1 + halfPx * 0.4) * 0.58;
      [r, g, b] = blendOver(r, g, b, 255, 255, 255, aInner);

      // Sweep beam from (32,32) to (43,21), stroke=2.7, #93c5fd
      const aBeam = smoothCoverage(distSegment(gx, gy, 32, 32, 43, 21), 1.35 + halfPx * 0.4);
      [r, g, b] = blendOver(r, g, b, 147, 197, 253, aBeam);

      // Center dot r=3.1, white
      const aDot = smoothCoverage(dCenter, 3.1 + halfPx * 0.4);
      [r, g, b] = blendOver(r, g, b, 255, 255, 255, aDot);

      // Amber blip at (43,21) r=3.1, #fbbf24
      const dBlip = Math.hypot(gx - 43, gy - 21);
      const aBlip = smoothCoverage(dBlip, 3.1 + halfPx * 0.4);
      [r, g, b] = blendOver(r, g, b, 251, 191, 36, aBlip);

      const p = rowOff + 1 + x * 3;
      raw[p] = Math.round(r);
      raw[p + 1] = Math.round(g);
      raw[p + 2] = Math.round(b);
    }
  }

  const ihdrData = new Uint8Array(13);
  const ihdrDv = new DataView(ihdrData.buffer);
  ihdrDv.setUint32(0, s, false);
  ihdrDv.setUint32(4, s, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB truecolor

  const idatData = await zlibCompress(raw);
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = pngChunk("IHDR", ihdrData);
  const idat = pngChunk("IDAT", idatData);
  const iend = pngChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let off = 0;
  for (const part of [sig, ihdr, idat, iend]) {
    png.set(part, off);
    off += part.length;
  }

  PNG_CACHE.set(s, png);
  return png;
}
