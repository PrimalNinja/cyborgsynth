// make_16.mjs - writes the 16 track remixes of the older songs for ZXN+, from the song files themselves (they are not changed):
//   IRONHR16 PULSEN16 CRIMSR16 ORBITD16 NEONRA16   the 12 track tunes, arranged again: the lead on a sweeping pulse with its echo, 303s, power chords, a drop, breaks on DIGI
//   YAADUM16   the 6 SID Yaa Dum Dee, every note of it, with plucks, pads, a shaker and the lead's double on the AYs, and the drums on DIGI too
//   YAADRX16   the Yaa Dum Dee remix, its clap, hats and crash on DIGI, a 303 where they were
//   ONDESS16   Ondes Sinusoidales, its drums on DIGI too, the lead's echo where the hats were
//   node tools/make_16.mjs [folder]      (default build; the songs it reads are there)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || path.join(here, '..', 'build');
const T = 16, ROWS = 32;
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14, DG = 15;
// ---- a song file: { order, speed, title, ins, T, cell(p, r, t) -> [note, ins, vol] or null }
const read = (name) => {
  const b = fs.readFileSync(path.join(outDir, name + '.CYS')), v1 = b[4] === 1, tr = v1 ? 12 : b[353], base = v1 ? 352 : 368, np = v1 ? 16 : b[352], sz = ROWS * tr;
  return { speed: b[6], order: [...b.subarray(32, 32 + b[5])], T: tr, ins: Array.from({ length: 16 }, (_, i) => [...b.subarray(96 + i * 16, 112 + i * 16)]),
    cell: (p, r, t) => { const k = r * tr + t, n = b[(v1 ? base + p * sz : base + p * sz * 2) + k], x = b[(v1 ? base + np * sz + p * sz : base + p * sz * 2 + sz) + k]; return n ? [n, x >> 4, x & 15] : null; } };
};
class Song {
  constructor(rows, speed, title, ins) { this.rows = rows; this.speed = speed; this.title = title; this.ins = ins; this.note = Array.from({ length: rows }, () => new Uint8Array(T)); this.iv = Array.from({ length: rows }, () => new Uint8Array(T).fill(15)); }
  put(r, t, n, i, v) { if (r < 0 || r >= this.rows || v <= 0) return; if (n !== 97 && (n < 1 || n > 96)) throw new Error(this.title + ': note ' + n + ' row ' + r); this.note[r][t] = n; this.iv[r][t] = n === 97 ? 15 : i * 16 + Math.max(1, Math.min(15, Math.round(v))); }
  ays(k) { for (let r = 0; r < this.rows; r++) for (let t = 0; t < S1; t++) if (this.note[r][t] && this.note[r][t] !== 97) { const v = this.iv[r][t]; this.iv[r][t] = (v & 240) | Math.min(15, (v & 15) + k); } }      // the AYs up by k, to sit with six SIDs
  off(r, t) { if (r >= 0 && r < this.rows && !this.note[r][t]) this.put(r, t, 97, 0, 1); }
  write(file) {
    const uniq = [], order = [];
    for (let p = 0; p < this.rows / ROWS; p++) {
      const n = Buffer.alloc(ROWS * T), x = Buffer.alloc(ROWS * T);
      for (let r = 0; r < ROWS; r++) for (let t = 0; t < T; t++) { n[r * T + t] = this.note[p * ROWS + r][t]; x[r * T + t] = this.iv[p * ROWS + r][t]; }
      const c = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(c)); if (k < 0) { k = uniq.length; uniq.push(c); } order.push(k);
    }
    if (order.length > 64) throw new Error('too long: ' + order.length);
    const h = Buffer.alloc(32), o = Buffer.alloc(64), ib = Buffer.alloc(256), m = Buffer.alloc(16);
    h.write('CYSY'); h[4] = 3; h[5] = order.length; h[6] = this.speed; h[7] = this.title.length; h.write(this.title, 8, 'latin1');
    order.forEach((p, k) => { o[k] = p; }); this.ins.forEach((q, k) => q.forEach((v, f) => { ib[k * 16 + f] = v; })); m[0] = uniq.length; m[1] = T;
    fs.writeFileSync(path.join(outDir, file + '.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
    const per = Array.from({ length: T }, (_, t) => this.note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
    console.log(file + '.CYS: ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (this.rows * this.speed / 50 / 60).toFixed(2) + ' minutes; notes a track ' + per.join(' '));
  }
}
const near = (pc, low) => { let n = pc + 1; while (n < low) n += 12; return n; };
// DIGI, the built in kit: a string a bar. 1-9 a tom, lower and lower
const D = { K: [1, 15], k: [0, 12], S: [3, 15], s: [2, 9], C: [5, 13], r: [4, 11], h: [7, 9], o: [8, 9], X: [9, 13] }, DV = 0.72;
const digi = (S, r0, s, g = 1) => [...s].forEach((c, r) => { if (D[c]) S.put(r0 + r, DG, 49, D[c][0], D[c][1] * DV * g); else if (c >= '1' && c <= '9') S.put(r0 + r, DG, 58 - 2 * +c, 11, 13 * DV * g); });

// ======== the 12 track tunes
const ACUP = 0, ACUPS = 1, SQ = 2, BASS = 3, LEAD = 4, ECHO = 5, CHUG = 6, GTR = 7, GTRB = 8, PAD = 9, KICK = 10, SNARE = 11, PLUCK = 12, SHAKE = 13, ARPM = 14, ARPN = 15;
//   wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const INS = [
  [3, 0, 7, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // 303, opening over the bars
  [3, 0, 7, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 42],    //   sliding
  [7, 0, 5, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // the square 303
  [2, 0, 7, 10, 3,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 19],    // the rubber bass
  [1, 0, 9, 12, 8,   3, 14, 3, 8,  0, 0, 0,   8, 0, 0, 0],     // the lead: a pulse, its width sweeping
  [1, 0, 4, 3, 9,    3, 13, 2, 8,  0, 0, 0,   8, 0, 0, 0],     //   its echo
  [2, 0, 7, 8, 4,    8, 8, 0, 0,   7, 12, 0,  8, 0, 0, 0],     // power chord
  [3, 0, 10, 15, 5,  9, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // guitar
  [3, 0, 10, 15, 6,  9, 8, 6, 7,   0, 0, 0,   8, 0, 0, 40],    //   bent
  [2, 5, 9, 11, 8,   8, 8, 2, 6,   0, 0, 0,   8, 0, 0, 0],     // strings
  [0, 0, 0, 15, 5,   8, 8, 0, 0,   0, 0, 1,   8, 0, 0, 0],
  [0, 0, 0, 15, 6,   8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],
  [1, 0, 5, 0, 4,    6, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // plucks
  [8, 0, 3, 0, 2,    8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],     // shaker
  [1, 0, 6, 7, 5,    5, 12, 0, 0,  4, 7, 0,   8, 0, 0, 0],     // chords on one voice, major
  [1, 0, 6, 7, 5,    5, 12, 0, 0,  3, 7, 0,   8, 0, 0, 0],     //   minor
];
const ACID = {
  a: '1! 1 8~ 1 . 1 1! 7~ 8 1 1! . 10 8~ 7 5', b: '1! . 1 8! 7~ 1 5 1! . 1 8~ 1 3! 4~ 5 7~',
  c: '1! 8~ 1 8! 1 10~ 8 1! 7~ 1 12! 8~ 1 5! 7 8~', d: '1! 1 1 3~ 1! 1 1 4~ 1! 1 1 5~ 8! 7~ 5 3~', l: '1! _ _ . 8 _ 7~ _ . 1 _ _ 5! _ 3~ _',
};
const SQP = ['8! . 5 . . 10! . 8 . 7! . 5 12! . 10 .', '. 8! 8 . 12! . 8 . 10! 8 . 7 . 5! 7 8'];
const RIFFS = {
  gallop: ['1! 1 1 1! 1 1 8! . 1 1 1! 1 7! . 5! .', '1! 1 1 1! 1 1 8! . 10! . 8! . 7! . 5! .'],
  stomp: ['1! . 1 1! . 1 3! . 1 . 1 1! 5! . 4! 3', '1! . 1 1! . 1 7! . 8! . 7! 5 . 3! 4! .'],
  held: ['1! _ _ _ _ . 1! . 1! _ _ _ 7! _ 5! _', '1! _ _ _ _ . 8! . 7! _ _ _ 5! _ 3! _'],
};
const FIG = [[1, 5, 8, 10, 8, 5, 3, 5], [1, 3, 5, 8, 10, 8, 5, 3]];
const FILL = 'K.K.S.s.S1S3S579', FILL2 = 'KsSsK.SsSSSS1357';
const F4 = ['..h.', 'K.h.C.hhK.h.C.ho', 'K.hhC.h.K.hkC.oh'], CLUB = ['K.h.C.h.K.h.C.ho', 'K.hhC.hkK.h.C.oh'], ROCK = ['K.h.S.hkK.k.S.h.', 'K.h.S.h.KkK.S.ho'], BRK = ['K.K.S.hs.sK.S.hs', 'K.K.S..s.sKKS.os', 'KsK.SssK.sK.S.so', 'K.KsS.hs.sKoS.CC'],
  CHOP = ['K.K.SsSsK.kKS.os', 'S.KKS.s.KsKsSoSs', 'KKK.S.sKSsK.S135', 'SSSSK.K.CsCsS135'], HALF = ['K.....h.S.....h.', 'K..k..h.S...k.o.'];
const FAM = { lead: 10, dbl: 0, harm: 2, pads: [3, 4], bass: 9, arp: 11, ord: [0, 1, 2, 3, 4, 5, 6, 7, 6, 8, 2, 3, 4, 5, 6, 7, 6, 8, 9, 10, 'D2', 'D3', 'D2', 'D3', 11, 12, 11, 12, 6, 7, 6, 8, 13] };
const NEO = { lead: 0, dbl: -1, harm: 1, pads: [10, 11], bass: 9, arp: 3, ord: [0, 1, 2, 3, 4, 5, 6, 7, 6, 8, 9, 10, 'D2', 'D3', 'D2', 'D3', 2, 3, 4, 5, 6, 7, 6, 8, 6, 7, 6, 8, 11] };
const TUNES = [
  { from: 'IRONHRZN', to: 'IRONHR16', title: 'IRON HORIZON 16', key: 4, map: FAM, verse: ROCK, chorus: BRK, drop: CHOP, riff: 'gallop', acid: 'dadb' },
  { from: 'PULSENGN', to: 'PULSEN16', title: 'PULSE ENGINE 16', key: 2, map: FAM, verse: CLUB, chorus: CLUB, drop: BRK, riff: 'stomp', acid: 'abac' },
  { from: 'CRIMSRAD', to: 'CRIMSR16', title: 'CRIMSON RAID 16', key: 7, map: FAM, verse: HALF, chorus: ROCK, drop: BRK, riff: 'held', acid: 'bdbc' },
  { from: 'ORBITDEB', to: 'ORBITD16', title: 'ORBITAL DEBRIS 16', key: 0, map: FAM, verse: BRK, chorus: BRK, drop: CHOP, riff: 'stomp', acid: 'cbca' },
  { from: 'NEONRAIN', to: 'NEONRA16', title: 'NEON RAIN 16', key: 9, map: NEO, verse: HALF, chorus: CLUB, drop: BRK, riff: 'held', acid: 'abad' },
];
for (const q of TUNES) {
  const src = read(q.from), m = q.map, S = new Song(m.ord.length * ROWS, src.speed, q.title, INS), last = m === FAM ? 13 : 11, seen = {};
  const secOf = (p) => (typeof p === 'string' ? 'drop' : p === last ? 'outro' : p < 2 ? 'intro' : p < 4 ? 'verse' : p < 6 ? 'verse2' : p < 9 ? 'chorus' : p < 11 ? 'break' : 'solo');
  const SC = [0, 2, 3, 5, 7, 8, 10].map((x) => (x + q.key) % 12);
  // the chord of a bar: what the source's arpeggio plays
  const chord = (p, bar) => { for (let r = bar * 16; r < ROWS; r++) { const c = src.cell(p, r, m.arp); if (c && c[0] !== 97) return { root: (c[0] - 1) % 12, tones: [0, src.ins[c[1]][9], src.ins[c[1]][10]] }; if (r > bar * 16 && !c && r % 16 === 15) break; } return bar ? chord(p, 0) : null; };
  const deg = (c, low, d) => { const own = c.tones.map((x) => (c.root + x) % 12); let n = near(c.root, low), k = d - 1; const sc = SC.map((x) => (own.includes((x + 1) % 12) && !SC.includes((x + 1) % 12) ? (x + 1) % 12 : x)); while (k > 0) { n++; if (sc.includes((n + 11) % 12)) k--; } return n; };
  const tone = (c, low, k) => near(c.root, low) + c.tones[k % 3] + 12 * Math.floor(k / 3);
  // how high the lead lies: a sweeping pulse is best between C-4 and C-6
  let sum = 0, cnt = 0; for (let p = 0; p <= last; p++) for (let r = 0; r < ROWS; r++) { const c = src.cell(p, r, m.lead); if (c && c[0] !== 97) { sum += c[0]; cnt++; } }
  const drop8 = sum / cnt > 66 ? 12 : 0;
  let prev = '', bars = 0;
  m.ord.forEach((p0, pos) => {
    const sec = secOf(p0), p = typeof p0 === 'string' ? +p0.slice(1) : p0, R = pos * ROWS, next = pos + 1 < m.ord.length ? secOf(m.ord[pos + 1]) : '', lastOf = next !== sec;
    if (sec !== prev) { seen[sec] = (seen[sec] || 0) + 1; bars = 0; for (let t = 0; t < DG; t++) S.put(R, t, 97, 0, 1); }
    prev = sec; const pass = seen[sec], big = sec === 'chorus' || sec === 'solo';
    const ch = [chord(p, 0), chord(p, 1)], at = (r) => ch[r >> 4], end = (lastOf ? R + ROWS : S.rows);
    const put = (r, t, n, i, v) => { if (R + r < end) S.put(R + r, t, n, i, v); };
    const rubs = (r, n) => { const c = ch[Math.min(31, r) >> 4]; return c.tones.some((x) => { const d = (n + 23 - c.root - x) % 12; return d === 1 || d === 11; }); };      // (a semitone from a note of the chord)
    const acid = (b, pat, t, oct, v, late = 0) => ACID[pat].split(' ').forEach((k, r) => { if (k === '_') return; const a = b * 16 + r + late; if (k === '.') return put(a, t, 97, 0, 1); put(a, t, deg(ch[b], 20, parseInt(k, 10)) + 12 * oct, k.endsWith('~') && !late ? ACUPS : ACUP, k.endsWith('!') ? v : v * 0.68); });
    const riff = (b, i, v, low) => RIFFS[q.riff][i % 2].split(' ').forEach((k, r) => { const a = b * 16 + r; if (k === '_') return; if (k === '.') { put(a, S6, 97, 0, 1); if (low) put(a, S5, 97, 0, 1); return; } const n = deg(ch[b], 28, parseInt(k, 10)), w = k.endsWith('!') ? v : v - 4; put(a, S6, n, CHUG, w); if (low) put(a, S5, n - (n > 24 ? 12 : 0), GTR, w - 2); });
    for (let b = 0; b < 2; b++, bars++) {
      const c = ch[b], r0 = b * 16, fill = lastOf && b === 1;
      // the drums: DIGI, and the SID's kick and snare under it
      const set = sec === 'chorus' ? q.chorus : sec === 'solo' ? q.chorus : sec === 'drop' ? q.drop : q.verse;
      let s = set[bars % set.length], sk = 'K...S...K...S...';
      if (sec === 'intro') { s = p === 0 ? (b ? '....h.......h.o.' : '............h...') : ['K.....h.K.....h.', 'K...K...S.S.SSSS'][b]; sk = p === 0 ? '' : 'K.......K.......'; }
      if (sec === 'break') { s = p === 9 ? ['X...............', '........r.....r.'][b] : ['K...K...K...K...', 'S.S.S.S.SSSSSSSS'][b]; sk = p === 9 ? '' : ['K...K...K...K...', 'K.K.K.K.SSSSSSSS'][b]; }
      if (sec === 'outro') { s = b ? '' : 'X...............'; sk = b ? '' : 'K...............'; }
      if (fill && !['intro', 'break', 'outro'].includes(sec)) { s = pass % 2 ? FILL : FILL2; sk = 'K...S...K.S.SSSS'; }
      if (bars === 0 && ['verse', 'chorus', 'solo', 'drop'].includes(sec)) s = 'X' + s.slice(1);
      digi(S, R + r0, s, sec === 'intro' ? 0.8 : 1);
      [...sk].forEach((k, r) => { if (k === 'K') put(r0 + r, S3, 25, KICK, 11); if (k === 'S') put(r0 + r, S3, 40, SNARE, sec === 'break' ? 6 + (r >> 1) : 10); });
      // the plucks, and three rows late on the right; the shaker; the pads
      const pv = { intro: 7 + p * 2, verse: 6, verse2: 7, chorus: 8, break: 8, drop: 8, solo: 7, outro: 6 }[sec], dense = sec !== 'intro' && !(sec === 'verse' && pass === 1);
      if (sec !== 'outro' || b === 0) for (let r = 0; r < 16; r += dense ? 1 : 2) { const n = tone(c, 45, [0, 2, 3, 4, 3, 2, 1, 2][(dense ? r : r >> 1) % 8]), v = pv + 3 - (r & 1 ? 2 : 0) - (sec === 'outro' ? r >> 1 : 0); put(r0 + r, A1A, n, PLUCK, v); put(r0 + r + 3, A2A, n, PLUCK, v - 3); }
      if (!['intro', 'break', 'outro'].includes(sec) || (sec === 'intro' && p === 1)) for (let r = 0; r < 16; r++) put(r0 + r, A1C, 60, SHAKE, 9 - (r % 4 === 2 ? 0 : r & 1 ? 4 : 2));
      put(r0, A2B, tone(c, 37, 1), PAD, big ? 8 : 9); put(r0, A3B, tone(c, 37, 2), PAD, big ? 8 : 9);
      // chords off the beat on the left, from the second verse on
      if (['verse2', 'chorus', 'drop', 'solo'].includes(sec)) for (const r of b ? [3, 6, 11, 14] : [2, 6, 10, 14]) { put(r0 + r, A3A, near(c.root, 49), c.tones[1] === 3 ? ARPN : ARPM, 9); if (r < 15) put(r0 + r + 1, A3A, 97, 0, 1); }
      // SIDs 5 and 6: strings, the chord, the guitars, the 303s
      const mode = c.tones[1] === 3 ? ARPN : c.tones[1] === 4 ? ARPM : CHUG;
      if (sec === 'intro' || sec === 'break' || sec === 'outro') { put(r0, S5, tone(c, 40, 1), PAD, sec === 'intro' ? 8 + p : 9); put(r0, S6, tone(c, 40, 2), PAD, sec === 'intro' ? 7 + p : 8); }
      if (sec === 'verse' || sec === 'verse2') { for (const r of [0, 6, 12]) put(r0 + r, S6, near(c.root, 44), mode, 9); if (pass > 1 || sec === 'verse2') acid(b, q.acid[bars % 4], S5, 1, sec === 'verse2' ? 9 : 7); }
      if (sec === 'chorus') { riff(b, bars, pass > 1 ? 12 : 11, pass > 1); if (pass === 1) put(r0, S5, tone(c, 40, 1), PAD, 8); }
      if (sec === 'drop') { acid(b, q.acid[bars % 4], S2, 0, 15); if (pos % 4 && bars > 3) riff(b, bars, 12, false); else acid(b, q.acid[bars % 4], S5, 1, 7, 3); SQP[bars % 2].split(' ').forEach((k, r) => { if (bars < 4) return; if (k === '.') { put(r0 + r, S4, 97, 0, 1); return; } put(r0 + r, S4, deg(c, 20, parseInt(k, 10)) + 12, SQ, k.endsWith('!') ? 12 : 7); }); }
      if (sec === 'solo') acid(b, q.acid[bars % 4], S2, 0, 14);
      if (sec === 'break') { ACID.l.split(' ').forEach((k, r) => { if (p === 10 || k === '_') return; if (k === '.') return put(r0 + r, S2, 97, 0, 1); put(r0 + r, S2, deg(c, 20, parseInt(k, 10)), ACUP, 9); }); if (p === 10) acid(b, 'd', S2, 0, 9 + b * 3); }
    }
    // the bass: the tune's own
    if (!['drop', 'solo', 'break'].includes(sec)) for (let r = 0; r < ROWS; r++) { const c = src.cell(p, r, m.bass); if (c) put(r, S2, c[0], BASS, c[0] === 97 ? 1 : 14); }
    // the lead and its echo or its third below; an octave up on an AY, and later still on another
    if (sec !== 'drop') for (let r = 0; r < ROWS; r++) {
      const c = src.cell(p, r, m.lead); if (!c) continue; const on = c[0] !== 97, n = on ? c[0] - drop8 : 97, g = sec === 'solo';
      put(r, S1, n, LEAD, g ? 11 : 14);
      const h = big && sec === 'chorus' ? src.cell(p, r, m.harm) : null;
      if (h) put(r, S4, h[0] === 97 ? 97 : h[0] - drop8, LEAD, 10); else if (sec !== 'chorus') put(r + 3, S4, n, ECHO, 10);
      if (sec === 'chorus' || sec === 'verse2' || g) put(r, A1B, on ? Math.min(96, n + 12) : 97, LEAD, 8);
      if ((sec !== 'verse' || pass > 1) && !(on && rubs(r + 6, n))) put(r + 6, A2C, n, ECHO, 8);
      if (g) { put(r, S6, on ? n - 12 : 97, r % 4 ? GTRB : GTR, 15); put(r + 3, S5, on ? n - 12 : 97, GTR, 7); }
    }
    // a counter line for the later choruses: the chord's third and fifth, long
    if (sec === 'chorus' && pass > 1) for (const [r, k] of [[0, 1], [6, 2], [12, 3], [16, 1], [22, 2], [28, 3]]) put(r, A3C, tone(at(r), 49, k), ECHO, 9);
    if (sec === 'outro') { put(0, S1, tone(ch[0], 49, 3), LEAD, 12); put(3, S4, tone(ch[0], 49, 2), ECHO, 10); for (let t = 0; t < DG; t++) S.put(R + 26, t, 97, 0, 1); }
  });
  S.ays(2); S.write(q.to);
}

// ======== a longer song with its own tracks kept
const keep = (from, title, move) => { const s = read(from), S = new Song(s.order.length * ROWS, s.speed, title, s.ins.map((x) => [...x])); s.order.forEach((p, k) => { for (let r = 0; r < ROWS; r++) for (let t = 0; t < s.T; t++) { const c = s.cell(p, r, t); if (c && !(move && move(t, c))) S.put(k * ROWS + r, t, c[0], c[1], c[2]); } }); return [S, s, (r, t) => s.cell(s.order[r >> 5], r & 31, t)]; };
// the drums of a row on DIGI: the most important one. NOISE 1-7 of the SID drums: kick snare hat clap crash rim tom
const DR = { 5: [9, 13, 5], 1: [1, 15, 4], 2: [3, 15, 6], 4: [5, 13, 6], 7: [11, 13, 3], 3: [7, 9, 1], 6: [4, 11, 2] };
const drums = (S, s, cell, g = 1) => { for (let r = 0; r < S.rows; r++) { let best = null, vol = 0; for (let t = S1; t < s.T; t++) { const c = cell(r, t), i = c && c[0] !== 97 ? s.ins[c[1]] : null, d = i && i[0] === 0 ? DR[i[11]] : null; if (d && (!best || d[2] > best[2])) { best = d; vol = c[2] / 14; } } if (best) S.put(r, DG, 49, best[0], best[1] * DV * g * Math.min(1, vol)); } };

// ---- Yaa Dum Dee: the six SIDs as they are
{
  const [S, s, cell] = keep('YAADUMD6', 'YAA DUM DEE 16'), PL = 0, PD = 15, SH = 13; S.ins[PL] = [1, 0, 5, 0, 4, 6, 8, 0, 0, 0, 0, 0, 8, 0, 0, 0]; S.ins[PD] = [1, 5, 9, 9, 8, 8, 8, 2, 6, 0, 0, 0, 8, 0, 0, 0];
  for (let r = 0; r < S.rows; r++) for (let t = 0; t < s.T; t++) { const c = cell(r, t); if (c && c[0] !== 97 && (c[1] === PL || c[1] === PD)) throw new Error('instrument taken'); }
  drums(S, s, cell, 0.9);
  for (let r = 0; r < S.rows; r++) for (let t = 0; t < DG; t++) if (S.note[r][t] && S.note[r][t] !== 97 && S.iv[r][t] >> 4 === SH) { S.note[r][t] = 0; S.iv[r][t] = 15; }      // (its one clap is on DIGI: the shaker has the number)
  S.ins[SH] = [...INS[SHAKE]];
  // what the SIDs hold at a row, and whether a note would rub against it
  const held = []; { const now = Array(T).fill(0); for (let r = 0; r < S.rows; r++) { for (let t = S1; t < s.T; t++) { const c = cell(r, t); if (c) now[t] = c[0] === 97 || s.ins[c[1]][0] === 0 ? 0 : c[0]; } held.push([now[S1], now[S2], now[S5]].filter(Boolean)); } }
  const rub = (n, a, e) => { let k = 0; for (let r = a; r < Math.min(S.rows, e); r++) if (held[r].some((x) => { const d = Math.abs(x - n) % 12; return d === 1 || d === 11; })) k++; return k > (e - a) / 8; };
  // the chord that sounds: the root and kind the chord instruments (5 major, 6 minor, 7 a fifth) play, for as long as its bar
  const H = []; let cur = null, age = 99;
  for (let r = 0; r < S.rows; r++) { for (let t = S1; t < s.T; t++) { const c = cell(r, t); if (c && c[0] !== 97 && c[1] >= 5 && c[1] <= 7) { cur = { root: (c[0] - 1) % 12, tones: c[1] === 5 ? [0, 4, 7] : c[1] === 6 ? [0, 3, 7] : [0, 7, 12] }; age = 0; } } if (age++ > 15) cur = null; H.push(cur); }
  // (what comes later in the beat is already its chord: the plucks start on the beat with it)
  for (let r = S.rows - 1; r > 0; r--) if (H[r] && !H[r - 1] && r % 8) for (let k = r - 1; k >= (r & ~7); k--) if (!H[k]) H[k] = H[r];
  let key = '', on = 0;
  for (let r = 0; r < S.rows; r++) {
    const h = H[r], bar = r >> 4, v = bar < 21 ? 8 : 10;
    if (h) { const tn = (low, k) => near(h.root, low) + h.tones[k % 3] + 12 * Math.floor(k / 3), n = tn(45, [0, 2, 3, 1, 2, 3, 0, 2][r & 7]); if (!rub(n, r, r + 2)) { S.put(r, A1A, n, PL, v - (r & 1 ? 2 : 0)); S.put(r + 3, A2A, n, PL, v - 4 + (r & 1 ? 0 : 1)); }
      const k = h.root + '/' + h.tones[1]; if (k !== key || r % 32 === 0) { let e = r + 1; while (e < S.rows && e % 32 && H[e] && H[e].root === h.root && H[e].tones[1] === h.tones[1]) e++;
        [[A2B, 1], [A3B, 2]].forEach(([t, q]) => { let n = tn(37, q); if (n > 60) n -= 12; if (rub(n, r, e)) S.put(r, t, 97, 0, 1); else S.put(r, t, n, PD, 8); }); } key = k; on = 1;
      if (r % 4 === 2 && !rub(near(h.root, 49), r, r + 2)) { S.put(r, A3A, near(h.root, 49), h.tones[1] === 4 ? 5 : h.tones[1] === 3 ? 6 : 7, 8); S.put(r + 1, A3A, 97, 0, 1); } }
    else if (on) { S.put(r, A2B, 97, 0, 1); S.put(r, A3B, 97, 0, 1); on = 0; key = ''; }
    if (S.note[r][DG] || (r & 15 && S.note.slice(r & ~15, r).some((x) => x[DG]))) S.put(r, A1C, 60, SH, 9 - (r % 4 === 2 ? 0 : r & 1 ? 4 : 2));
    const l = cell(r, S1); if (l && (l[0] === 97 || (l[1] === 1 || l[1] === 2))) { S.put(r, A1B, l[0] === 97 ? 97 : Math.min(96, l[0] + (l[0] < 60 ? 12 : 0)), 1, 7); if (l[0] !== 97 && !rub(l[0], r + 6, r + 9)) S.put(r + 6, A2C, l[0], 9, 7); }
    const b = cell(r, S2); if (b && b[0] !== 97 && s.ins[b[1]][0] !== 0) S.put(r, A3C, b[0] + 12, PL, 9);      // the bass picked an octave up
  }
  for (let t = 0; t < DG; t++) if (t < S1) S.put(S.rows - 1, t, 97, 0, 1);
  S.ays(2); S.write('YAADUM16');
}
// ---- its remix: SID 5's clap, hats and crash go to DIGI, a 303 on the bass's notes takes their place
{
  const [S, s, cell] = keep('YAADUMRX', 'YAA DUM DEE REMIX 16', (t, c) => t === S5), AC = 12, ACS = 13; drums(S, s, cell);
  S.ins[AC] = [...INS[ACUP]]; S.ins[ACS] = [...INS[ACUPS]];
  const root = []; let cur = 0; for (let r = 0; r < S.rows; r++) { if (r % 8 === 0) { cur = 0; for (let k = r; k < Math.min(S.rows, r + 8); k++) { const c = cell(k, S2); if (c && c[0] !== 97) { cur = (c[0] - 1) % 12 + 1; break; } } } root.push(cur); }
  const P5 = ['1! . 8 1 . 1! 8~ . 5! . 1 8~ . 1! 7 8~', '1! 1 8~ . 1! . 5 8! . 1 8~ 1 5! . 8~ 7'], ST = { 1: 0, 5: 7, 7: 10, 8: 12 }; let was = false;
  for (let r = 0; r < S.rows; r++) { const k = P5[(r >> 4) & 1].split(' ')[r & 15], bar = r >> 4, soft = bar < 24 || (bar >= 44 && bar < 52);
    if (!root[r]) { if (was) S.put(r, S5, 97, 0, 1); was = false; continue; } was = true;
    if (k === '.') S.put(r, S5, 97, 0, 1); else S.put(r, S5, near(root[r] - 1, 32) + ST[parseInt(k, 10)], k.endsWith('~') ? ACS : AC, (soft ? 7 : 9) * (k.endsWith('!') ? 1 : 0.7)); }
  for (let t = 0; t < DG; t++) S.off(S.rows - 1, t);
  S.write('YAADRX16');
}
// ---- Ondes: SID 5's hats and crash go to DIGI; there the lead comes back, three rows late
{
  const isDrum = (s, c) => c[0] !== 97 && s.ins[c[1]][0] === 0, src = read('ONDESS15'), [S, s, cell] = keep('ONDESS15', 'ONDES SINUSOIDALES 16', (t, c) => t === S5 && isDrum(src, c)), EC = 12; drums(S, s, cell);
  S.ins[EC] = [...INS[ECHO]]; let n = 0;
  const busy = new Uint8Array(S.rows); { let on = 0; for (let r = 0; r < S.rows; r++) { const c = S.note[r][S5]; if (c) on = c === 97 ? 0 : 1; busy[r] = on || c === 97 ? 1 : 0; } }
  for (let r = 0; r + 6 < S.rows; r++) { const c = cell(r, S1); if (!c || c[0] === 97 || busy[r + 3] || busy[r + 4] || busy[r + 5]) continue; S.put(r + 3, S5, c[0], EC, Math.max(5, c[2] - 3)); n++; for (let k = r + 4; k < Math.min(S.rows, r + 11); k++) { if (S.note[k][S5]) break; if (k === r + 9) S.put(k, S5, 97, 0, 1); } }
  // SID 3's hits that came with a hat keep their place; HAT's instrument number is the echo's now
  for (let r = 0; r < S.rows; r++) if (S.note[r][S3] && S.note[r][S3] !== 97 && cell(r, S3) && s.ins[cell(r, S3)[1]][11] === 3) S.put(r, S3, 0, 0, 1);
  S.write('ONDESS16');
}
