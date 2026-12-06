// Cutest Puppy — draws one cute puppy portrait with code and writes it to
// /output/entry.png (PNG, 800x800, no network, no dependencies).
//
// Style: a kawaii close-up portrait. Big glossy eyes, floppy chocolate ears,
// a cream muzzle with a pink tongue peeking out, blush cheeks and a little red
// bow — on a soft peach sky with a sun, clouds, floating hearts and a green
// hill at the bottom. Everything is drawn procedurally: gradients, rotated
// ellipses, polygons, bezier strokes and a hand-rolled PNG encoder.
//
// Run:  node main.ts        (Node >= 22.18, type stripping, no install)
//       writes /output/entry.png (created if missing)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- canvas ---
const W = 800;
const H = 800;
const SS = 2; // supersampling factor for smooth anti-aliased edges
const SW = W * SS;
const SH = H * SS;

// Float RGB buffer in supersampled space.
const buf = new Float32Array(SW * SH * 3);

type RGB = [number, number, number];

function blend(sx: number, sy: number, c: RGB, a: number): void {
  if (sx < 0 || sy < 0 || sx >= SW || sy >= SH || a <= 0) return;
  const i = (sy * SW + sx) * 3;
  const inv = 1 - a;
  buf[i] = c[0] * a + buf[i] * inv;
  buf[i + 1] = c[1] * a + buf[i + 1] * inv;
  buf[i + 2] = c[2] * a + buf[i + 2] * inv;
}

// Logical (800x800) -> supersampled coordinates.
const sx = (x: number): number => Math.round(x * SS);
const sy = (y: number): number => Math.round(y * SS);

// Vertical gradient background.
function gradient(top: RGB, bottom: RGB): void {
  for (let y = 0; y < SH; y++) {
    const t = y / (SH - 1);
    const r = top[0] + (bottom[0] - top[0]) * t;
    const g = top[1] + (bottom[1] - top[1]) * t;
    const b = top[2] + (bottom[2] - top[2]) * t;
    for (let x = 0; x < SW; x++) {
      const i = (y * SW + x) * 3;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
    }
  }
}

// Filled ellipse, optionally rotated (degrees), in logical coordinates.
function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: RGB,
  a = 1,
  rotDeg = 0,
): void {
  const rot = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const r = Math.max(rx, ry);
  const x0 = Math.max(0, sx(cx - r - 2));
  const x1 = Math.min(SW - 1, sx(cx + r + 2));
  const y0 = Math.max(0, sy(cy - r - 2));
  const y1 = Math.min(SH - 1, sy(cy + r + 2));
  for (let py = y0; py <= y1; py++) {
    const ly = py / SS - cy;
    for (let px = x0; px <= x1; px++) {
      const lx = px / SS - cx;
      // Rotate point back into the ellipse's own frame.
      const ex = lx * cos + ly * sin;
      const ey = -lx * sin + ly * cos;
      const d = (ex / rx) * (ex / rx) + (ey / ry) * (ey / ry);
      if (d <= 1) blend(px, py, c, a);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}

// Scanline filled polygon (even-odd rule), logical coordinates.
function poly(pts: [number, number][], c: RGB, a = 1): void {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const y0 = Math.max(0, sy(minY));
  const y1 = Math.min(SH - 1, sy(maxY));
  const n = pts.length;
  for (let py = y0; py <= y1; py++) {
    const y = py / SS;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x1, y1p] = pts[i];
      const [x2, y2p] = pts[(i + 1) % n];
      if ((y1p <= y && y2p > y) || (y2p <= y && y1p > y)) {
        xs.push(x1 + ((y - y1p) / (y2p - y1p)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, sx(xs[k]));
      const x1 = Math.min(SW - 1, sx(xs[k + 1]));
      for (let px = x0; px <= x1; px++) blend(px, py, c, a);
    }
  }
}

// Thick line with round caps (a capsule), logical coordinates.
function thickLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
  c: RGB,
  a = 1,
): void {
  const r = w / 2;
  const x0 = Math.max(0, sx(Math.min(x1, x2) - r - 1));
  const x1p = Math.min(SW - 1, sx(Math.max(x1, x2) + r + 1));
  const y0 = Math.max(0, sy(Math.min(y1, y2) - r - 1));
  const y1p = Math.min(SH - 1, sy(Math.max(y1, y2) + r + 1));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  for (let py = y0; py <= y1p; py++) {
    const y = py / SS;
    for (let px = x0; px <= x1p; px++) {
      const x = px / SS;
      let t = len2 === 0 ? 0 : ((x - x1) * dx + (y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const nx = x1 + t * dx - x;
      const ny = y1 + t * dy - y;
      if (nx * nx + ny * ny <= r * r) blend(px, py, c, a);
    }
  }
}

// Quadratic bezier stroke, sampled into short thick segments.
function bezier(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  w: number,
  c: RGB,
  a = 1,
): void {
  const steps = 28;
  let px = x1;
  let py = y1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
    const y = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
    thickLine(px, py, x, y, w, c, a);
    px = x;
    py = y;
  }
}

// A little heart: two circles + a downward triangle.
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  circle(cx - s * 0.42, cy - s * 0.18, s * 0.52, c, a);
  circle(cx + s * 0.42, cy - s * 0.18, s * 0.52, c, a);
  poly(
    [
      [cx - s * 0.88, cy - s * 0.05],
      [cx + s * 0.88, cy - s * 0.05],
      [cx, cy + s * 0.95],
    ],
    c,
    a,
  );
}

// Four-point sparkle.
function sparkle(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  poly(
    [
      [cx, cy - s],
      [cx + s * 0.22, cy - s * 0.22],
      [cx + s, cy],
      [cx + s * 0.22, cy + s * 0.22],
      [cx, cy + s],
      [cx - s * 0.22, cy + s * 0.22],
      [cx - s, cy],
      [cx - s * 0.22, cy - s * 0.22],
    ],
    c,
    a,
  );
}

// A paw print: one pad + three toes.
function pawPrint(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  ellipse(cx, cy + s * 0.35, s * 0.62, s * 0.48, c, a);
  circle(cx - s * 0.55, cy - s * 0.25, s * 0.26, c, a);
  circle(cx, cy - s * 0.45, s * 0.26, c, a);
  circle(cx + s * 0.55, cy - s * 0.25, s * 0.26, c, a);
}

// ---------------------------------------------------------------- palette --
const SKY_TOP: RGB = [255, 243, 224];
const SKY_BOTTOM: RGB = [255, 220, 186];
const SUN: RGB = [255, 233, 168];
const SUN_RAY: RGB = [255, 217, 122];
const CLOUD: RGB = [255, 255, 255];
const HILL: RGB = [199, 231, 172];
const SHADOW: RGB = [232, 168, 124];
const FUR: RGB = [243, 196, 140];
const FUR_OUTLINE: RGB = [217, 154, 85];
const FUR_DARK: RGB = [232, 176, 110];
const EAR: RGB = [138, 90, 51];
const EAR_INNER: RGB = [178, 124, 71];
const PATCH: RGB = [229, 167, 99];
const MUZZLE: RGB = [255, 246, 230];
const EYE: RGB = [46, 27, 18];
const NOSE: RGB = [74, 42, 30];
const MOUTH: RGB = [107, 66, 38];
const TONGUE: RGB = [255, 143, 163];
const TONGUE_LINE: RGB = [229, 106, 130];
const BLUSH: RGB = [255, 159, 176];
const BOW: RGB = [232, 74, 95];
const BOW_DARK: RGB = [201, 51, 71];
const HEART_PINK: RGB = [255, 143, 171];
const WHITE: RGB = [255, 255, 255];
const PAW: RGB = [217, 160, 91];

// ------------------------------------------------------------- background --
gradient(SKY_TOP, SKY_BOTTOM);

// Sun with soft rays, top-left.
circle(112, 108, 74, SUN_RAY, 0.28);
for (let i = 0; i < 8; i++) {
  const ang = (i * Math.PI) / 4 + Math.PI / 8;
  const x1 = 112 + Math.cos(ang) * 56;
  const y1 = 108 + Math.sin(ang) * 56;
  const x2 = 112 + Math.cos(ang) * 84;
  const y2 = 108 + Math.sin(ang) * 84;
  thickLine(x1, y1, x2, y2, 10, SUN_RAY, 0.45);
}
circle(112, 108, 44, SUN, 0.95);

// Soft clouds.
ellipse(265, 152, 72, 22, CLOUD, 0.85);
ellipse(305, 140, 48, 18, CLOUD, 0.85);
ellipse(230, 140, 40, 15, CLOUD, 0.85);
ellipse(605, 118, 66, 20, CLOUD, 0.8);
ellipse(640, 106, 44, 16, CLOUD, 0.8);

// Green hill along the bottom.
ellipse(400, 940, 720, 190, HILL, 0.95);

// Floating hearts.
heart(120, 300, 18, HEART_PINK, 0.85);
heart(682, 282, 22, HEART_PINK, 0.85);
heart(702, 520, 16, HEART_PINK, 0.8);
heart(96, 522, 14, HEART_PINK, 0.8);
heart(642, 148, 14, HEART_PINK, 0.75);
heart(318, 176, 12, HEART_PINK, 0.75);

// Faint background paw prints.
pawPrint(132, 648, 15, PAW, 0.3);
pawPrint(688, 662, 15, PAW, 0.3);

// Sparkles.
sparkle(178, 222, 13, WHITE, 0.9);
sparkle(636, 392, 11, WHITE, 0.85);
sparkle(622, 606, 12, WHITE, 0.85);
sparkle(152, 622, 10, WHITE, 0.85);

// Soft ground shadow under the puppy.
ellipse(400, 772, 245, 26, SHADOW, 0.35);

// ------------------------------------------------------------------ puppy --
// Floppy ears (behind the head).
ellipse(212, 408, 92, 168, EAR, 1, 26);
ellipse(588, 408, 92, 168, EAR, 1, -26);
ellipse(222, 420, 58, 128, EAR_INNER, 1, 26);
ellipse(578, 420, 58, 128, EAR_INNER, 1, -26);

// Head: soft outline, then the fur.
ellipse(400, 432, 232, 212, FUR_OUTLINE, 0.55);
ellipse(400, 430, 224, 204, FUR);

// Little forehead tuft.
poly(
  [
    [378, 238],
    [392, 206],
    [402, 238],
  ],
  FUR_DARK,
);
poly(
  [
    [396, 236],
    [410, 202],
    [420, 236],
  ],
  FUR_DARK,
);

// Tan patch over the left eye.
ellipse(318, 388, 78, 62, PATCH, 0.92, -12);

// Muzzle: big cream area with two cheek puffs.
circle(330, 548, 56, MUZZLE);
circle(470, 548, 56, MUZZLE);
ellipse(400, 542, 140, 100, MUZZLE);

// Blush cheeks.
ellipse(282, 508, 34, 20, BLUSH, 0.75, -8);
ellipse(518, 508, 34, 20, BLUSH, 0.75, 8);

// Eyes: huge, glossy, with sparkle highlights.
function eye(cx: number, cy: number): void {
  circle(cx, cy, 46, EYE);
  circle(cx, cy, 46, EYE); // solid
  circle(cx - 15, cy - 16, 16, WHITE, 0.98);
  circle(cx + 13, cy + 12, 7, WHITE, 0.9);
  circle(cx + 20, cy - 8, 4, WHITE, 0.85);
}
eye(318, 416);
eye(482, 416);

// Eyelashes on the outer corners.
thickLine(280, 382, 266, 368, 5, EYE, 0.9);
thickLine(276, 396, 258, 388, 5, EYE, 0.9);
thickLine(520, 382, 534, 368, 5, EYE, 0.9);
thickLine(524, 396, 542, 388, 5, EYE, 0.9);

// Eyebrows.
bezier(284, 356, 316, 336, 350, 352, 7, FUR_DARK, 0.9);
bezier(450, 352, 484, 336, 516, 356, 7, FUR_DARK, 0.9);

// Nose: soft rounded triangle with a shine.
circle(378, 492, 17, NOSE);
circle(422, 492, 17, NOSE);
ellipse(400, 500, 33, 23, NOSE);
ellipse(388, 492, 11, 6, WHITE, 0.55, -18);

// Mouth: a little "w" smile under the nose.
thickLine(400, 524, 400, 534, 6, MOUTH);
bezier(400, 532, 378, 556, 348, 550, 6, MOUTH);
bezier(400, 532, 422, 556, 452, 550, 6, MOUTH);

// Tongue peeking out below the smile.
ellipse(400, 592, 31, 40, TONGUE);
thickLine(400, 566, 400, 616, 3, TONGUE_LINE, 0.8);

// Whisker dots on the muzzle.
for (const [dx, dy] of [
  [-108, 6],
  [-98, 26],
  [-112, 30],
  [108, 6],
  [98, 26],
  [112, 30],
] as [number, number][]) {
  circle(400 + dx, 540 + dy, 3, FUR_DARK, 0.55);
}

// Paws peeking in at the bottom edge.
ellipse(298, 762, 72, 34, FUR);
ellipse(502, 762, 72, 34, FUR);
for (const px of [272, 298, 324]) thickLine(px, 748, px, 768, 4, FUR_DARK, 0.7);
for (const px of [476, 502, 528]) thickLine(px, 748, px, 768, 4, FUR_DARK, 0.7);

// Little red bow on the right ear.
poly(
  [
    [566, 252],
    [518, 226],
    [524, 278],
  ],
  BOW,
);
poly(
  [
    [566, 252],
    [612, 226],
    [606, 278],
  ],
  BOW,
);
poly(
  [
    [566, 252],
    [556, 282],
    [576, 282],
  ],
  BOW_DARK,
);
circle(566, 252, 13, BOW_DARK);

// ------------------------------------------------------------- PNG encode --
// Downsample the supersampled buffer to 800x800 RGB.
const rgb = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let oy = 0; oy < SS; oy++) {
      for (let ox = 0; ox < SS; ox++) {
        const i = ((y * SS + oy) * SW + (x * SS + ox)) * 3;
        r += buf[i];
        g += buf[i + 1];
        b += buf[i + 2];
      }
    }
    const o = (y * W + x) * 3;
    const n = SS * SS;
    rgb[o] = Math.max(0, Math.min(255, Math.round(r / n)));
    rgb[o + 1] = Math.max(0, Math.min(255, Math.round(g / n)));
    rgb[o + 2] = Math.max(0, Math.min(255, Math.round(b / n)));
  }
}

// CRC-32 (IEEE) table.
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    rgb.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const png = encodePng();
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${W}x${H} ${png.length} bytes`);
