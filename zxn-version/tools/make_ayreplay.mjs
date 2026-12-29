// make_ayreplay.mjs - turns an AY register log (tools/zxsynth_run.py --log) into build/ayreplay.bin, the frames tools/ayreplay.asm replays.
// usage: node tools/make_ayreplay.mjs ayregs.txt [from_s=2] [to_s=20]      (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [log, f0 = '2', t1 = '20'] = process.argv.slice(2);
const t0 = Number(f0), tEnd = Number(t1);
const frames = new Map(); let n = 0;
for (const line of fs.readFileSync(log, 'utf8').split('\n')) {
  const p = line.trim().split(/\s+/); if (p.length < 4) continue;
  const t = Number(p[0]); if (t < t0 || t > tEnd) continue;
  const f = Math.floor((t - t0) / 0.02 + 1e-9); if (!frames.has(f)) frames.set(f, new Map());
  frames.get(f).set(p[1] + ',' + p[2], Number(p[3])); n = Math.max(n, f + 1);
}
const code = [0xFF, 0xFE, 0xFD], out = [];
for (let f = 0; f < n; f++) {
  const w = [...(frames.get(f) || new Map())].map(([k, v]) => [...k.split(',').map(Number), v]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  out.push(w.length); for (const [c, r, v] of w) out.push(code[c], r, v);
}
out.push(255);
fs.mkdirSync(path.join(here, '..', 'build'), { recursive: true });
fs.writeFileSync(path.join(here, '..', 'build', 'ayreplay.bin'), Buffer.from(out));
console.log('frames', n, 'bytes', out.length);
