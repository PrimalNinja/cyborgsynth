// Ondes Sinusoidales (the six stem MIDI files in tools/ondes_midi/) -> ONDESSIN.CYS for the CPC Cyborg Synthesizer.
// node tools/make_ondes.mjs [outdir]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './midi_read.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const ROWS = 32, NTRK = 12, SPEED = 7, TITLE = 'ONDES SINUSOIDALES';
const dir = path.join(here, 'ondes_midi');
const outDir = process.argv.slice(2).find((x) => !x.startsWith('--')) || path.join(here, '..', 'build');
// instruments: wave att dec sus rel pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const INS = [
  [1, 0, 5, 13, 3, 5, 10, 2, 9, 0, 0, 0, 0, 8, 0, 0],   // 0 saw lead (pulse, width sweeping)
  [1, 0, 4, 12, 2, 8, 11, 0, 0, 0, 0, 0, 9, 6, 1, 0],   // 1 bass through the low pass
  [2, 0, 5, 10, 3, 8, 8, 0, 0, 0, 0, 0, 6, 11, 1, 0],   // 2 distortion guitar (saw, low pass)
  [1, 0, 5, 2, 5, 6, 9, 0, 0, 0, 0, 0, 0, 8, 0, 0],     // 3 harp (plucked)
  [1, 3, 6, 11, 5, 8, 8, 3, 6, 0, 0, 0, 0, 8, 0, 0],    // 4 strings (slow attack)
  [1, 0, 6, 6, 5, 4, 12, 0, 0, 0, 0, 0, 0, 8, 0, 0],    // 5 electric piano
  [1, 2, 6, 12, 4, 8, 8, 2, 8, 0, 0, 0, 0, 8, 0, 0],    // 6 flute
  [2, 2, 6, 13, 5, 8, 8, 4, 7, 0, 0, 0, 0, 8, 0, 0],    // 7 high held notes: SID saw with a slow vibrato (the oscillation)
  [8, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 20, 0, 8, 0, 12],   // 8 kick
  [8, 0, 7, 0, 6, 8, 8, 0, 0, 0, 0, 3, 0, 8, 0, 0],     // 9 snare
  [8, 0, 4, 0, 4, 8, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0],     // 10 hat
  [1, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 0, 0, 8, 0, 8],     // 11 tom
  [1, 0, 0, 12, 4, 8, 8, 2, 8, 0, 0, 0, 0, 8, 0, 0],    // 12 AY lead
  [1, 3, 6, 11, 5, 8, 8, 3, 6, 0, 0, 0, 0, 8, 0, 0],    // 13 pad
  [2, 0, 6, 13, 4, 8, 8, 3, 8, 0, 0, 0, 10, 5, 1, 0],   // 14 saw through the low pass
  [8, 0, 9, 7, 9, 8, 8, 0, 0, 0, 0, 10, 0, 8, 0, 0],    // 15 crash
];
// GM patch -> instrument
const PI = { 33: 1, 81: 0, 50: 4, 30: 2, 46: 3, 49: 4, 73: 6, 4: 5 };
// tracks: AY 0-2, PlayCity 3-8, SID 9-11. Each group of (stem, role) owns tracks; notes sounding together in a group go to them highest first.
const T = {
  'Guitar/81': [0], 'Guitar/30': [8], 'Guitar/50': [2],
  'Keyboard/46': [1, 5], 'Keyboard/50': [4], 'Keyboard/30': [3],
  'Synth/46': [10, 2], 'Synth/50': [3], 'Synth/4': [2],
  'Strings/49': [4, 3], 'Strings/73': [0],
  'Bass/33': [9], 'Bass/81': [9],
  'HIGH': [11, 10],
  'Drums/kick': [6], 'Drums/snare': [6], 'Drums/hat': [7], 'Drums/crash': [7], 'Drums/tom': [7],
};
const DR = { 35: 'kick', 36: 'kick', 37: 'snare', 38: 'snare', 40: 'snare', 42: 'hat', 44: 'hat', 46: 'hat', 49: 'crash', 51: 'crash', 45: 'tom', 47: 'tom', 48: 'tom', 50: 'tom' };
const DI = { kick: [8, 15, 37], snare: [9, 13, 37], hat: [10, 7, 37], crash: [15, 12, 37], tom: [11, 13, null] };
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mid')).sort();
const ev = []; // {row, end, t group, n, v}
for (const f of files) {
  const stem = f.replace(/^ONDES_|\.mid$/g, '').toLowerCase().replace(/^./, (c) => c.toUpperCase());
  const m = parse(fs.readFileSync(path.join(dir, f)));
  for (const n of m.notes) {
    const row = Math.round(n.s * 4 / m.tpb), end = Math.max(row + 1, Math.round(n.e * 4 / m.tpb));
    if (n.c === 9) { const d = DR[n.n]; if (d) ev.push({ row, end: row + 1, g: 'Drums/' + d, n: n.n, v: n.v, drum: d }); continue; }
    let g = stem + '/' + m.progs[n.c];
    // the high held notes of the strings patches (C5 and up, a second or longer) go to a SID saw with vibrato
    if ((m.progs[n.c] === 50 || m.progs[n.c] === 49) && n.n >= 72 && end - row >= 8) g = 'HIGH';
    if (T[g]) ev.push({ row, end, g, n: n.n, v: n.v, high: g === 'HIGH' });
  }
}
const nRows = Math.max(...ev.map((e) => e.row)) + 1;
const nChunks = Math.ceil(nRows / ROWS);
const grid = Array.from({ length: nChunks * ROWS }, () => Array(NTRK).fill(null)); // [note, ins, vol]
const lastEnd = Array(NTRK).fill(0); // not used for placement, offs are set after
let lost = 0, placed = 0;
const byRow = new Map();
for (const e of ev) { const k = e.row + '|' + e.g; (byRow.get(k) || byRow.set(k, []).get(k)).push(e); }
const ends = []; // [row, track] note-offs wanted
for (const [k, list] of [...byRow].sort((a, b) => (b[1][0].g === 'HIGH') - (a[1][0].g === 'HIGH'))) {
  const g = list[0].g, tr = T[g];
  list.sort((a, b) => b.n - a.n);
  list.forEach((e, i) => {
    if (i >= tr.length) { lost++; return; }
    const t = tr[i], vol = Math.max(1, Math.min(15, Math.round(e.v / 127 * 15)));
    let cell;
    if (e.drum) { const d = DI[e.drum]; cell = [d[2] ?? Math.max(1, Math.min(96, 12 * 3 + 1 + (e.n - 45) * 1)), d[0], Math.max(1, Math.min(15, Math.round(e.v / 127 * 15)))]; }
    else { const nn = e.n - 12 + 1; cell = [Math.max(1, Math.min(96, nn)), e.high ? 7 : PI[+g.split('/')[1]], vol]; }
    const cur = grid[e.row][t];
    if (cur) { lost++; return; }
    grid[e.row][t] = cell; placed++;
    if (!e.drum) ends.push([e.end, t]);
  });
}
// note-offs where the track has nothing new on that row
for (const [r, t] of ends) { if (r < grid.length && !grid[r][t]) grid[r][t] = [97, 0, 15]; }
// the patterns: 32-row chunks; identical ones merge, the rest cluster to the 16 nearest (cells that differ are counted)
const chunks = [];
for (let c = 0; c < nChunks; c++) chunks.push(grid.slice(c * ROWS, (c + 1) * ROWS));
const key = (ch) => JSON.stringify(ch);
const uniq = [], idx = chunks.map((ch) => { const k = key(ch); let i = uniq.findIndex((u) => u.k === k); if (i < 0) { uniq.push({ k, ch, n: 0 }); i = uniq.length - 1; } uniq[i].n++; return i; });
const dist = (a, b) => { let d = 0; for (let r = 0; r < ROWS; r++) for (let t = 0; t < NTRK; t++) { const x = a[r][t], y = b[r][t]; if (!x && !y) continue; if (!x || !y || x[0] !== y[0] || x[1] !== y[1]) d++; } return d; };
const weight = (ch) => ch.reduce((s, row) => s + row.filter(Boolean).length, 0);
let reps = uniq.map((u, i) => i);
let mapTo = uniq.map((u, i) => i);
if (uniq.length > 16) {
  // k-medoids, 16 medoids, seeded by the most used chunks, 20 rounds
  const D = uniq.map((a) => uniq.map((b) => dist(a.ch, b.ch)));
  let med = uniq.map((u, i) => i).sort((a, b) => uniq[b].n - uniq[a].n).slice(0, 16);
  for (let it = 0; it < 30; it++) {
    const asg = uniq.map((u, i) => { let b = med[0]; for (const m of med) if (D[i][m] < D[i][b]) b = m; return b; });
    const nm = med.map((m) => { const mem = uniq.map((u, i) => i).filter((i) => asg[i] === m); let best = m, bs = Infinity; for (const c of mem) { const s = mem.reduce((a, i) => a + D[c][i] * uniq[i].n, 0); if (s < bs) { bs = s; best = c; } } return best; });
    if (nm.join() === med.join()) break; med = nm;
  }
  mapTo = uniq.map((u, i) => { let b = med[0]; for (const m of med) if (D[i][m] < D[i][b]) b = m; return b; });
  reps = med;
}
const slot = new Map(); reps.forEach((r, i) => slot.set(r, i));
const order = idx.map((u) => slot.get(mapTo[u]));
let kept = 0, total = 0;
chunks.forEach((ch, c) => { const rep = uniq[mapTo[idx[c]]].ch; total += weight(ch); for (let r = 0; r < ROWS; r++) for (let t = 0; t < NTRK; t++) { const x = ch[r][t], y = rep[r][t]; if (x && y && x[0] === y[0] && x[1] === y[1]) kept++; } });
// the file
const hdr = Buffer.alloc(32);
hdr.write('CYSY'); hdr[4] = 1; hdr[5] = order.length; hdr[6] = SPEED; hdr[7] = TITLE.length; hdr.write(TITLE, 8, 'latin1');
const ord = Buffer.alloc(64); order.forEach((p, k) => { ord[k] = p; });
const insB = Buffer.alloc(256); INS.forEach((f, i) => f.forEach((v, k) => { insB[i * 16 + k] = v; }));
const cn = Buffer.alloc(6144), cx = Buffer.alloc(6144, 15);
reps.forEach((ri, p) => { const ch = uniq[ri].ch; for (let r = 0; r < ROWS; r++) for (let t = 0; t < NTRK; t++) { const c = ch[r][t]; if (!c) continue; const i = (p * ROWS + r) * NTRK + t; cn[i] = c[0]; cx[i] = c[1] * 16 + c[2]; } });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'ONDESSIN.CYS'), Buffer.concat([hdr, ord, insB, cn, cx]));
// the song never repeats: its 46 chunks do not fit in 16 patterns, so most positions of ONDESSIN.CYS after the 7th play a stand-in. --parts: the same
// notes with nothing replaced, 16 chunks a file (ONDESS1.CYS, ONDESS2.CYS, ONDESS3.CYS)
if (process.argv.includes('--parts')) {
  for (let c0 = 0, n = 1; c0 < nChunks; c0 += 16, n++) {
    const part = chunks.slice(c0, c0 + 16), t = TITLE + ' ' + n;
    const h = Buffer.alloc(32), o = Buffer.alloc(64), a = Buffer.alloc(6144), b = Buffer.alloc(6144, 15);
    h.write('CYSY'); h[4] = 1; h[5] = part.length; h[6] = SPEED; h[7] = t.length; h.write(t, 8, 'latin1');
    part.forEach((ch, p) => { o[p] = p; for (let r = 0; r < ROWS; r++) for (let k = 0; k < NTRK; k++) { const c = ch[r][k]; if (!c) continue; const i = (p * ROWS + r) * NTRK + k; a[i] = c[0]; b[i] = c[1] * 16 + c[2]; } });
    fs.writeFileSync(path.join(outDir, 'ONDESS' + n + '.CYS'), Buffer.concat([h, o, insB, a, b]));
  }
}
console.log('ONDESSIN.CYS order', order.length, 'distinct 32-row chunks', uniq.length, '-> patterns', reps.length, '| notes placed', placed, 'not placed (no free track)', lost, '| cells exact after merging', kept, 'of', total, '| ~' + Math.round(order.length * ROWS * SPEED / 50) + ' s at speed', SPEED);
