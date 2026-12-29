// gen_acid.mjs - writes build/EMBACID.BIN: the 303 waves of ZXN+'s soft SID (nxsid6.asm: nx_acid), Next bank 40 (8K pages 80 and 81).
// Page 80 is a saw and 81 a square, each through a resonant four pole low pass at 32 cutoffs: a row of 256 signed bytes, one cycle, for each. The
// cutoff is in harmonics of the note (1.3 to 40), so it follows the pitch. The engine sweeps through the rows; it has no filter to run.
//   node tools/gen_acid.mjs [out.bin]
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const out = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'build', 'EMBACID.BIN');
const HARM = 48, RESO = 3.8, DRIVE = 0.8, PEAK = 42, RMS = 23;       // RESO: 4 would whistle by itself. PEAK: three voices a plane must stay inside a signed byte
const bin = Buffer.alloc(16384);
export const cutoff = (c) => 1.3 * 2 ** (c / 31 * Math.log2(40 / 1.3));
for (const sq of [0, 1]) for (let c = 0; c < 32; c++) {
  const fc = cutoff(c), y = new Float64Array(256);
  for (let h = 1; h <= HARM; h++) {
    if (sq && !(h & 1)) continue;
    // 1 / ((1 + jw)^4 + k), at w = h / fc (the peak of its resonance is at w = 1)
    const w = h / fc; let re = 1, im = 0;
    for (let i = 0; i < 4; i++) [re, im] = [re - im * w, im + re * w];
    re += RESO; const m = Math.hypot(re, im), ph = -Math.atan2(im, re), a = (1 + RESO * 0.6) / (h * m) * Math.min(1, (HARM + 8 - h) / 16);
    for (let i = 0; i < 256; i++) y[i] += a * Math.sin(2 * Math.PI * h * i / 256 + ph);
  }
  // a little overdrive, then its harmonics above HARM taken out again
  const z = y.map((v) => Math.tanh(DRIVE * v)), q = new Float64Array(256);
  for (let h = 1; h <= HARM; h++) { let s = 0, k = 0; for (let i = 0; i < 256; i++) { const t = 2 * Math.PI * h * i / 256; s += z[i] * Math.sin(t); k += z[i] * Math.cos(t); } for (let i = 0; i < 256; i++) { const t = 2 * Math.PI * h * i / 256; q[i] += (s * Math.sin(t) + k * Math.cos(t)) / 128; } }
  const pk = Math.max(...q.map(Math.abs)), rms = Math.sqrt(q.reduce((a, v) => a + v * v, 0) / 256), g = Math.min(PEAK / pk, RMS / rms);
  for (let i = 0; i < 256; i++) bin.writeInt8(Math.round(q[i] * g), sq * 8192 + c * 256 + i);
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, bin);
console.log('wrote ' + out);
