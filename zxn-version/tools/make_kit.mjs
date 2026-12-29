// make_kit.mjs - writes the digidrum channel's samples (ZXN+): 16 bit WAV files, any rate, mono or stereo, made into 8 bit mono at the soft SID's 14113 Hz.
// build/EMBKIT0.BIN .. : Next banks 9 on (8K pages 18 on). The first 256 bytes are the table: for each of the 16 samples its page, the high byte of its address
// at #E000 (it starts on a 256 byte boundary) and its length in 256s, 0 = none.
//   node tools/make_kit.mjs [kit folder] [out folder]       (default tools/kit, build)
//   node tools/make_kit.mjs <kit folder> <NAME.KIT>         a song's own kit: the file ZXN+ loads with NAME.CYS, into banks 16-21, 96K at most. Its kit.json
//     can also have { "builtin": n } (the built in kit's sample n), { "of": n, "from": seconds } (this kit's sample n from there on, in no more memory)
//     and "semis": -5 (stored at a lower rate to save memory: played that many semitones under C-4, it is at its own pitch)
// The kit folder's kit.json: [{ "file": "kick.wav", "secs": 0.3, "drive": 1.3 }, ...] in the order of the instruments 0-F ("secs": the longest it may be)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2] || path.join(here, 'kit'), out = process.argv[3] || path.join(here, '..', 'build');
const SONG = /\.kit$/i.test(out);
const RATE = 875000 / 31 / 2, PAGE = SONG ? 32 : 18, BANKS = SONG ? 6 : 7;
const read = (f) => {
  const b = fs.readFileSync(f); let p = 12, ch = 1, sr = 0, bits = 0, d = null;
  while (p + 8 <= b.length) { const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); sr = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); } if (id === 'data') d = b.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); }
  if (bits !== 16 || !d) throw new Error(f + ': not a 16 bit WAV');
  const n = Math.floor(d.length / 2 / ch), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += d.readInt16LE((i * ch + c) * 2); x[i] = s / ch / 32768; }
  return { x, sr };
};
// to RATE: a windowed sinc, cutting at 6700 Hz
const resample = ({ x, sr }, secs, RATE) => {
  const n = Math.min(Math.floor(x.length / sr * RATE), Math.round(secs * RATE)), y = new Float64Array(n), fc = Math.min(RATE * 0.475, sr / 2.1) / sr * 2, W = 48;
  for (let i = 0; i < n; i++) { const c = i / RATE * sr, a = Math.max(0, Math.ceil(c - W)), e = Math.min(x.length - 1, Math.floor(c + W)); let s = 0; for (let k = a; k <= e; k++) { const t = k - c, u = Math.PI * t * fc; s += x[k] * (t === 0 ? 1 : Math.sin(u) / u) * (0.5 + 0.5 * Math.cos(Math.PI * t / W)); } y[i] = s * fc; }
  return y;
};
const kit = JSON.parse(fs.readFileSync(path.join(dir, 'kit.json'), 'utf8'));
const data = [Buffer.alloc(256)]; let at = 256;
kit.forEach((k, i) => {
  if (i > 15) throw new Error('16 samples at most');
  if (k.builtin !== undefined) { fs.readFileSync(path.join(path.dirname(out), 'EMBKIT0.BIN')).copy(data[0], i * 4, k.builtin * 4, k.builtin * 4 + 4); return; }
  if (k.of !== undefined) {
    const s = data[0].subarray(k.of * 4), d = Math.round(k.from * RATE * 2 ** ((kit[k.of].semis || 0) / 12) / 256), a = (s[0] << 5) + (s[1] - 0xE0) + d;
    data[0][i * 4] = a >> 5; data[0][i * 4 + 1] = 0xE0 + (a & 31); data[0][i * 4 + 2] = s[2] - d; return;
  }
  const rate = RATE * 2 ** ((k.semis || 0) / 12), y = resample(read(path.join(dir, k.file)), k.secs || 6, rate), pk = y.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-9), dr = k.drive || 1;
  let first = 0; while (first < y.length && Math.abs(y[first]) < pk * 0.02) first++;                     // it starts at once
  const z = Array.from(y.subarray(first), (v) => Math.tanh(v / pk * dr) / Math.tanh(dr)), fade = Math.min(z.length >> 1, Math.round(rate * 0.06));
  for (let j = 0; j < fade; j++) z[z.length - 1 - j] *= j / fade;
  const n = Math.ceil(z.length / 256) + 1, b = Buffer.alloc(n * 256, 128);                                // (and a silent 256 at the end)
  if (n > 255) throw new Error(k.file + ': too long');
  z.forEach((v, j) => { b[j] = Math.max(1, Math.min(255, Math.round(128 + v * 127))); });
  data[0][i * 4] = PAGE + (at >> 13); data[0][i * 4 + 1] = 0xE0 + ((at >> 8) & 31); data[0][i * 4 + 2] = n; at += b.length; data.push(b);
  console.log(i.toString(16).toUpperCase(), k.file, (z.length / rate).toFixed(2) + ' s');
});
if (at > BANKS * 16384) throw new Error('the kit is ' + at + ' bytes: ' + BANKS * 16384 + ' at most');
if (SONG) { data[0].write('CYKT', 64); fs.writeFileSync(out, Buffer.concat(data)); console.log('wrote ' + out + ': ' + at + ' bytes of ' + BANKS * 16384); process.exit(0); }
const all = Buffer.concat([...data, Buffer.alloc(BANKS * 16384 - at)]);
fs.mkdirSync(out, { recursive: true });
for (let b = 0; b < BANKS; b++) fs.writeFileSync(path.join(out, 'EMBKIT' + b + '.BIN'), all.subarray(b * 16384, (b + 1) * 16384));
console.log('the kit: ' + at + ' bytes of ' + BANKS * 16384);
