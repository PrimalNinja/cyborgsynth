// make_ondes15.mjs - writes ONDESS15.CYS: Ondes Sinusoidales, whole, for ZXN+ (9 AY and 6 SID voices).
// The notes and the parts come from the web version's song (tools/ondes_song/ondes_web.json, its samples left out); the lengths from the stem
// MIDI files the web song was made from (tools/ondes_midi/). The web song has 60 channels: each note asks for a voice in order of importance, its part's own first.
//   node tools/make_ondes15.mjs [folder]      (default build)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './midi_read.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || path.join(here, '..', 'build');
const T = 15, ROWS = 32, SPEED = 7, TITLE = 'ONDES SINUSOIDALES 15';                 // 7 frames a row: 107 bpm (the web song is 110)
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14;
// ---- the instruments:  wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide (WAVE 0 with NOISE 1-7: a SID drum)
const BASS = 0, LEAD = 1, GTR = 2, HARP = 3, PAD = 4, STR = 5, EP = 6, HIGH = 7, LEADA = 8, SOFT = 9, KICK = 10, SNARE = 11, HAT = 12, RIM = 13, CRASH = 14, GTRA = 15;
const INS = [
  [2, 0, 7, 10, 3,  8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],    // bass: saw
  [2, 0, 8, 11, 5,  8, 8, 3, 8,   0, 0, 0,   8, 0, 0, 0],    // lead: saw, vibrato
  [1, 0, 8, 9, 4,   3, 12, 0, 0,  0, 0, 0,   8, 0, 0, 0],    // guitar on a SID: a thin pulse, its width moving
  [1, 0, 6, 0, 5,   6, 10, 0, 0,  0, 0, 0,   8, 0, 0, 0],    // harp: plucked
  [1, 5, 8, 11, 7,  8, 10, 2, 6,  0, 0, 0,   8, 0, 0, 0],    // synth strings
  [1, 4, 7, 11, 6,  6, 9, 3, 7,   0, 0, 0,   8, 0, 0, 0],    // strings
  [1, 0, 8, 4, 6,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],    // electric piano on an AY
  [2, 4, 8, 11, 7,  8, 8, 3, 7,   0, 0, 0,   8, 0, 0, 0],    // strings and synth strings on a SID: saw
  [1, 0, 8, 11, 5,  4, 12, 3, 8,  0, 0, 0,   8, 0, 0, 0],    // lead on an AY
  [4, 1, 8, 10, 6,  8, 8, 2, 8,   0, 0, 0,   8, 0, 0, 0],    // flute and electric piano on a SID: triangle
  [0, 0, 0, 15, 5,  8, 8, 0, 0,   0, 0, 1,   8, 0, 0, 0],
  [0, 0, 0, 15, 6,  8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],
  [0, 0, 0, 15, 3,  8, 8, 0, 0,   0, 0, 3,   8, 0, 0, 0],
  [0, 0, 0, 15, 2,  8, 8, 0, 0,   0, 0, 6,   8, 0, 0, 0],
  [0, 0, 0, 15, 7,  8, 8, 0, 0,   0, 0, 5,   8, 0, 0, 0],
  [1, 0, 7, 9, 4,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],    // guitar on an AY
];
const AY = [A1A, A2A, A3A, A1B, A2B, A3B, A1C, A2C, A3C];
// ---- the parts: the web song's channels; pri: who wins a voice; own: the voices it asks for first; ay / sid: its instruments; va / vs: its volume there at velocity typ
const PART = [
  { ch: [4, 5], name: 'bass', pri: 100, own: [S2], ay: GTRA, sid: BASS, va: 10, vs: 14, typ: 0.46 },
  { ch: [6, 7, 8], name: 'low lead', pri: 88, own: [S6, S4], ay: LEADA, sid: LEAD, va: 11, vs: 11, typ: 0.42 },
  { ch: [33, 34, 35, 36, 37, 38], name: 'lead', pri: 95, own: [S1, S4, A1B], ay: LEADA, sid: LEAD, va: 11, vs: 13, typ: 0.54 },
  { ch: [60], name: 'flute', pri: 90, own: [S4, S1], ay: LEADA, sid: SOFT, va: 10, vs: 14, typ: 0.31 },
  { ch: [23, 24, 25, 26], name: 'guitar', pri: 76, own: [S6, A2B, A3B, A2C], ay: GTRA, sid: GTR, va: 9, vs: 11, typ: 0.37 },
  { ch: [9, 10], name: 'low guitar', pri: 66, own: [S6, A1C], ay: GTRA, sid: GTR, va: 9, vs: 11, typ: 0.42 },
  { ch: [45, 46, 47], name: 'harp', pri: 74, own: [A1A, A2A, A1C], ay: HARP, sid: HARP, va: 10, vs: 10, typ: 0.42 },
  { ch: [11, 12, 13, 14, 15, 16], name: 'harp 2', pri: 72, own: [A3A, A3C, A2C], ay: HARP, sid: HARP, va: 9, vs: 9, typ: 0.42 },
  { ch: [27, 28, 29, 30, 31, 32], name: 'synth line', pri: 80, own: [S4, S6, A2B, A3B], ay: PAD, sid: HIGH, va: 9, vs: 11, typ: 0.54 },
  { ch: [39, 40, 41, 42, 43, 44], name: 'e-piano', pri: 75, own: [S6, S4, A1C, A2C, A3C], ay: EP, sid: SOFT, va: 10, vs: 13, typ: 0.42 },
  { ch: [54, 55, 56, 57, 58, 59], name: 'strings', pri: 68, own: [A2C, A3C, A2B, A3B, S4], ay: STR, sid: HIGH, va: 8, vs: 9, typ: 0.31 },
  { ch: [48, 49, 50, 51, 52, 53], name: 'synth chords', pri: 62, own: [A2B, A3B, A2C, A3C, A1C], ay: PAD, sid: HIGH, va: 8, vs: 9, typ: 0.42 },
  { ch: [17, 18, 19, 20, 21, 22], name: 'key chords', pri: 58, own: [A3B, A2B, A3C, A2C, A1C], ay: PAD, sid: HIGH, va: 8, vs: 9, typ: 0.42 },
];
const partOf = {}; PART.forEach((p) => p.ch.forEach((c, i) => { partOf[c] = [p, i]; }));
// ---- the notes
const web = JSON.parse(fs.readFileSync(path.join(here, 'ondes_song', 'ondes_web.json'), 'utf8')), snd = Object.fromEntries(web.sounds.map((s) => [s.id, s]));
const midi = new Map(), dir = path.join(here, 'ondes_midi');                          // row|note -> the lengths in rows
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mid'))) { const m = parse(fs.readFileSync(path.join(dir, f))); for (const n of m.notes) if (n.c !== 9) { const k = Math.round(n.s * 4 / m.tpb) + '|' + n.n; (midi.get(k) || midi.set(k, []).get(k)).push(Math.max(1, Math.round((n.e - n.s) * 4 / m.tpb))); } }
const nRows = web.seq.length * 64, notes = [], drums = [];
web.seq.forEach((q, p) => { for (const c of web.pads[q.pad - 1].channels) for (const [k, v] of Object.entries(c.steps)) {
  const r = p * 64 + +k - 1, s = snd[v.s];
  if (v.n === undefined) { drums.push({ r, name: s.name }); continue; }
  const [part, i] = partOf[c.id], ls = midi.get(r + '|' + v.n), size = (s.h + s.d) * 110 / 60 * 4;             // (size: how long the web sound can last)
  const len = ls ? ls.reduce((a, b) => (Math.abs(b - size) < Math.abs(a - size) ? b : a)) : Math.max(1, Math.round(size / 2));
  notes.push({ r, n: v.n - 11, v: v.v, part, i, ch: c.id, len });
} });
// what a note is worth: its part; the lines before the inner notes; less where another note sounds the same one, or it is an octave of one
const at = Array.from({ length: nRows }, () => []); notes.forEach((x) => at[x.r].push(x));
at.forEach((l) => l.forEach((x) => {
  const mine = l.filter((y) => y.part === x.part), top = Math.max(...mine.map((y) => y.n)), low = Math.min(...mine.map((y) => y.n));
  if (x.part.name === 'bass') { x.pri = x.i ? 60 : 120; return; }                   // the low one has the bass voice; the octave above it takes what is free
  x.pri = x.part.pri - (mine.length > 1 && x.n !== top ? (x.n === low ? 8 : 14) : 0);
  for (const y of l) if (y !== x && (y.part.pri > x.part.pri || (y.part === x.part && (y.n > x.n || (y.n === x.n && y.i < x.i))))) { if (y.n === x.n) x.pri -= 30; else if ((y.n - x.n) % 12 === 0) x.pri -= 10; }
}));
// ---- the cells
const note = Array.from({ length: nRows }, () => new Uint8Array(T)), iv = Array.from({ length: nRows }, () => new Uint8Array(T).fill(15));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), drumAt = new Uint8Array(nRows);
// the drums: SID 3 has the kick, the snare and the rim, SID 5 the hats and the crash (and the snare or the rim when SID 3 is taken)
const DN = { drum_16: 'kk_rm_htg_op', htg2: 'htg', sn2: 'sn' };
for (const d of drums) {
  const has = (DN[d.name] || d.name).split('_'), a = [], b = [];
  if (has.includes('kk')) a.push([KICK, 25, 15]);
  if (has.includes('sn')) (a.length ? b : a).push([SNARE, 40, 14]);
  if (has.includes('cr')) b.push([CRASH, 90, 13]);
  if (has.includes('rm') || has.includes('rmg')) (a.length ? b : a).push([RIM, 60, a.length ? 9 : 11]);
  if (has.some((x) => /^htg?$/.test(x))) b.push([HAT, 60, has.includes('op') ? 12 : 9]);
  const hit = (t, q) => { if (q) { note[d.r][t] = q[1]; iv[d.r][t] = q[0] * 16 + q[2]; } };
  hit(S3, a[0]); hit(S5, b.find((q) => q[0] !== RIM) || b[0]);
  for (let r = Math.max(0, d.r - 6); r < Math.min(nRows, d.r + 7); r++) drumAt[r] = 1;
}
// a voice for each note
const voice = Array.from({ length: T }, () => ({ end: 0, start: -99, x: null })), lineOn = {}, stat = new Map(PART.map((p) => [p, { n: 0, lost: 0, cut: 0, same: 0 }]));
for (let r = 0; r < nRows; r++) {
  for (const x of at[r].sort((a, b) => b.pri - a.pri)) {
    const st = stat.get(x.part); st.n++;
    const pluck = x.part.ay === HARP, len = pluck ? Math.max(x.len, 3) : x.len;
    const allowed = (t) => (t !== S3 && t !== S5 || (() => { for (let k = r; k < Math.min(nRows, r + len + 1); k++) if (drumAt[k]) return false; return !note[r][t]; })()) && (t !== S2 || x.part.name === 'bass') && !(note[r][t]);
    const all = x.part.name === 'bass' && x.i === 0 ? [S2] : [...new Set([lineOn[x.ch], ...x.part.own, ...AY, S6, S4, S3, S5, S1])].filter((t) => t !== undefined);
    // the same note from another part already on this row: once is enough when the voices are short
    const twin = voice.findIndex((v, t) => v.x && v.x.r === r && v.x.n === x.n && t !== S2 && v.end - r >= Math.min(len, 6));
    const free = all.filter((t) => allowed(t) && voice[t].end <= r);
    let t = free[0];
    if (twin >= 0 && free.length < 3) { st.same++; continue; }
    if (t === undefined) {                                                            // take the voice with the least left to say
      const cost = (t) => { const v = voice[t], age = r - v.start; return v.x.pri - age * (v.x.part.ay === HARP ? 14 : 5) - (v.end - r <= 1 ? 15 : 0); };
      const c = all.filter((t) => allowed(t) && voice[t].x && voice[t].start < r).sort((a, b) => cost(a) - cost(b))[0];
      if (c === undefined || cost(c) >= x.pri - 4) { st.lost++; continue; }
      t = c; stat.get(voice[t].x.part).cut++;
    }
    const sid = t >= S1, p = x.part, vol = clamp(Math.round((sid ? p.vs : p.va) + Math.log2(x.v / p.typ) * (sid ? 3 : 2)), 3, 15);
    note[r][t] = clamp(x.n, 1, 96); iv[r][t] = (sid ? p.sid : p.ay) * 16 + vol;
    voice[t] = { end: r + len, start: r, x }; lineOn[x.ch] = t; x.t = t;
  }
  // the notes that end here with nothing after them
  voice.forEach((v, t) => { if (v.x && v.end === r + 1 && r + 1 < nRows) v.off = true; });
}
// the note offs, now that every note has its voice
const lastOn = Array(T).fill(null);
for (let r = 0; r < nRows; r++) for (let t = 0; t < T; t++) {
  const l = lastOn[t]; if (l && r === l.end && !note[r][t]) { note[r][t] = 97; lastOn[t] = null; }
  const x = at[r].find((y) => y.t === t); if (x) lastOn[t] = { end: r + (x.part.ay === HARP ? Math.max(x.len, 3) : x.len) }; else if (note[r][t] && note[r][t] !== 97) lastOn[t] = null;
}
for (let t = 0; t < T; t++) if (lastOn[t]) note[nRows - 1][t] = 97;
// ---- the file (version 3: 15 tracks)
const uniq = [], order = [];
for (let p = 0; p < nRows / ROWS; p++) {
  const n = Buffer.alloc(ROWS * T), x = Buffer.alloc(ROWS * T);
  for (let r = 0; r < ROWS; r++) for (let t = 0; t < T; t++) { n[r * T + t] = note[p * ROWS + r][t]; x[r * T + t] = iv[p * ROWS + r][t]; }
  const c = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(c)); if (k < 0) { k = uniq.length; uniq.push(c); } order.push(k);
}
if (order.length > 64 || uniq.length > 64) throw new Error('too long: ' + order.length);
const h = Buffer.alloc(32), o = Buffer.alloc(64), ib = Buffer.alloc(256), m = Buffer.alloc(16);
h.write('CYSY'); h[4] = 3; h[5] = order.length; h[6] = SPEED; h[7] = TITLE.length; h.write(TITLE, 8, 'latin1');
order.forEach((p, k) => { o[k] = p; }); INS.forEach((q, k) => q.forEach((v, f) => { ib[k * 16 + f] = v; })); m[0] = uniq.length; m[1] = T;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'ONDESS15.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
let N = 0, L = 0, C = 0, D = 0; for (const [p, s] of stat) { N += s.n; L += s.lost; C += s.cut; D += s.same; if (process.argv.includes('--parts')) console.log('  ' + p.name.padEnd(13), 'notes', s.n, 'left out', s.lost, 'doubles left out', s.same, 'cut short', s.cut); }
// how much of the web song is there: each row's different pitches, once each
let want = 0, got = 0; at.forEach((l, r) => { for (const n of new Set(l.map((x) => x.n))) { want++; if (note[r].includes(n)) got++; } });
const per = Array.from({ length: T }, (_, t) => note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
console.log('ONDESS15.CYS: ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (nRows * SPEED / 50 / 60).toFixed(2) + ' minutes; notes ' + N + ', left out ' + L + ', doubles left out ' + D + ', cut short ' + C + '; different pitches kept ' + got + ' of ' + want + ' (' + (100 * got / want).toFixed(1) + '%); notes a track ' + per.join(' '));
