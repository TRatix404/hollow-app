#!/usr/bin/env node
/* ===== hollow-app / scripts/make-icon.js =====
   生成 assets/icon.png（256×256 RGBA，窗口/任务栏用的那枚）。
   零依赖：PNG 编码只有 IHDR+IDAT+IEND，压缩用 node 内置 zlib。
   几何与 web/assets/graphics/mark.svg 保持一致（圆角底板 + 空心环 + 中心点）。

   用法：node scripts/make-icon.js        （改完脚本重跑一次即可） */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;
const OUT = path.join(__dirname, '..', 'assets', 'icon.png');

/* ---------- 圆角矩形距离场（负数在内、正数在外） ---------- */
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}
/* 1.5px 抗锯齿：把距离场压成 0~1 的覆盖率 */
function cover(d) {
  const t = 0.5 - d / 1.5;
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}
function hex(s) {
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/* 三色斜向渐变（青 → 紫 → 金），t 取 (x+y) 归一化 */
const RING = [hex('#5ac8fa'), hex('#bf5af2'), hex('#ffd60a')];
function ringColor(t) {
  return t < 0.5 ? mix(RING[0], RING[1], t / 0.5) : mix(RING[1], RING[2], (t - 0.5) / 0.5);
}
const BG_TOP = hex('#2c2c34');
const BG_BOT = hex('#16161b');

const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 4);
  raw[row] = 0;                                   // filter: None
  for (let x = 0; x < SIZE; x++) {
    const c = row + 1 + x * 4;
    const base = cover(sdRoundRect(x, y, 128, 128, 116, 116, 52));
    if (base <= 0) continue;                       // 底板外：完全透明
    const bg = mix(BG_TOP, BG_BOT, y / (SIZE - 1));
    let r = bg[0], g = bg[1], b = bg[2], a = base;

    const ring = cover(Math.abs(sdRoundRect(x, y, 128, 128, 50, 50, 30)) - 9);
    const dot = cover(Math.hypot(x - 127.5, y - 127.5) - 13);
    const mark = Math.min(1, ring + dot);
    if (mark > 0) {
      const rc = ringColor((x + y) / (2 * (SIZE - 1)));
      r += (rc[0] - r) * mark; g += (rc[1] - g) * mark; b += (rc[2] - b) * mark;
    }
    raw[c] = Math.round(r); raw[c + 1] = Math.round(g); raw[c + 2] = Math.round(b);
    raw[c + 3] = Math.round(a * 255);
  }
}

/* ---------- PNG 封装 ---------- */
const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; ihdr[9] = 6;                                     // 8-bit RGBA

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log('wrote', OUT, png.length + ' bytes');
