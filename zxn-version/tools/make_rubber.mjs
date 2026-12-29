// make_rubber.mjs - writes RUBBER.CYS, "RUBBER LIGHTNING": acid, breakbeats, rubber drums and electric guitar for ZXN+, all 16 tracks. An original song.
//   SID 1, 4 the leads   2 the 303   3 the rubber drums   5 the second guitar, the 303's echo   6 the guitar, the square 303
//   DIGI the breaks   AY1 A plucks C shaker   AY2 A the plucks late B pad   AY3 B pad C off-beat plucks
//   node tools/make_rubber.mjs [folder]      (default build)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || path.join(here, '..', 'build');
const T = 16, ROWS = 32, SPEED = 5, TITLE = 'RUBBER LIGHTNING', BARS = 128;      // 150 bpm
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14, DG = 15;
// ---- the instruments:  wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const ACUP = 0, ACUPS = 1, ACDN = 2, SQ = 3, RUB = 4, BOING = 5, GTR = 6, GTRB = 7, CHUG = 8, SCREAM = 9, LEAD = 10, PLUCK = 11, PAD = 12, SHAKE = 13, LEADB = 14, KICK = 15;
const INS = [
  [3, 0, 7, 15, 2,   0, 9, 0, 0,    0, 0, 0,   8, 0, 0, 0],    // 303, opening over the bars
  [3, 0, 7, 15, 2,   0, 9, 0, 0,    0, 0, 0,   8, 0, 0, 42],   //   sliding
  [3, 0, 6, 15, 2,   0, 6, 0, 0,    0, 0, 0,   8, 0, 0, 0],    //   closing
  [7, 0, 5, 15, 2,   0, 9, 0, 0,    0, 0, 0,   8, 0, 0, 0],    // the square 303
  [4, 0, 8, 6, 5,    8, 8, 0, 0,    0, 0, 0,   8, 0, 0, 15],   // rubber drum: a triangle falling a long way
  [4, 0, 9, 9, 6,    8, 8, 15, 11,  0, 0, 0,   8, 0, 0, 38],   //   stretched to another note, wobbling
  [3, 0, 10, 15, 5,  9, 8, 0, 0,    0, 0, 0,   8, 0, 0, 0],    // guitar: picked (the resonant saw, held half open)
  [3, 0, 10, 15, 6,  9, 8, 6, 7,    0, 0, 0,   8, 0, 0, 40],   //   hammered or bent
  [2, 0, 6, 7, 3,    8, 8, 0, 0,    7, 12, 0,  8, 0, 0, 0],    // power chord: a saw jumping root, fifth, octave 50 times a second
  [2, 0, 10, 14, 7,  8, 8, 13, 10,  0, 0, 0,   8, 0, 0, 34],   // scream and dive: a saw on a slow glide, shaken hard
  [1, 0, 9, 13, 7,   3, 14, 3, 8,   0, 0, 0,   8, 0, 0, 44],   // lead: Yaa Dum Dee's: a pulse, thin at first, its width sweeping open and shut
  [1, 0, 5, 0, 4,    6, 8, 0, 0,    0, 0, 0,   8, 0, 0, 0],    // plucks
  [1, 2, 9, 9, 8,    6, 9, 2, 6,    0, 0, 0,   8, 0, 0, 0],    // pad, and the leads' echo
  [8, 0, 3, 0, 2,    8, 8, 0, 0,    0, 0, 2,   8, 0, 0, 0],    // shaker
  [1, 0, 4, 3, 9,    3, 13, 2, 8,   0, 0, 0,   8, 0, 0, 0],    // the lead's echo: Yaa Dum Dee's, short
  [0, 0, 0, 15, 5,   8, 8, 0, 0,    0, 0, 1,   8, 0, 0, 0],    // the SID's kick
];
// ---- notes: C-4 = 49
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const N = (s) => { const m = /^([A-G])(#?)(\d)$/.exec(s); if (!m) throw new Error('note ' + s); return PC[m[1]] + (m[2] ? 1 : 0) + 12 * +m[3] + 1; };
const SC = [4, 6, 7, 9, 11, 0, 2], pcs = [...SC].sort((a, b) => a - b);             // E minor
const step = (n, k) => { const d = Math.sign(k); let c = Math.abs(k); while (c) { n += d; if (pcs.includes((n + 11) % 12)) c--; } return n; };
const near = (pc, low) => { let n = pc + 1; while (n < low) n += 12; return n; };
const deg = (root, d) => step(root, d - 1);
const CH = { Em: 4, C: 0, Am: 9, B: 11, G: 7, D: 2 };
const H1 = ['Em', 'Em', 'C', 'C', 'Am', 'Am', 'B', 'B'], H2 = ['Em', 'G', 'C', 'D', 'Em', 'G', 'Am', 'B'], H0 = ['Em', 'Em', 'Em', 'Em', 'Em', 'Em', 'C', 'D'];
const harm = Array.from({ length: BARS }, (_, b) => (b < 24 ? H0 : b < 40 ? H2 : b < 56 ? H1 : b < 72 ? H1 : b < 88 ? H0 : b < 104 ? H2 : b < 120 ? H1 : H2)[b % 8]);
harm[126] = harm[127] = 'Em';
const root = (b) => CH[harm[b]];
const rows = BARS * 16, LIFT = 104 * 16;                                            // from here all of it is a tone up
const note = Array.from({ length: rows }, () => new Uint8Array(T)), iv = Array.from({ length: rows }, () => new Uint8Array(T).fill(15));
const put = (r, t, n, ins, vol) => {
  if (r < 0 || r >= rows || vol <= 0) return;
  if (n !== 97) { if (harm[r >> 4] === 'B' && t !== DG && (n + 11) % 12 === 2) n++;               // B is major: D sharp, as the leads have it
    if (r >= LIFT && t !== DG && ins !== SHAKE && ins !== KICK) n += 2; if (n < 1 || n > 96) throw new Error('note ' + n + ' row ' + r); }
  note[r][t] = n; iv[r][t] = n === 97 ? 15 : ins * 16 + Math.min(15, vol);
};
const off = (r, t) => put(r, t, 97, 0, 1);
const range = (a, e, f) => { for (let b = a; b < e; b++) f(b, b - a); };
// ---- the 303. A degree from the bar's root; ! accent, ~ slides in, . off, _ held
const ACID = {
  a: '1! 1 8~ 1 . 1 1! 7~ 8 1 1! . 10 8~ 7 5',
  b: '1! . 1 8! 7~ 1 5 1! . 1 8~ 1 3! 4~ 5 7~',
  c: '1! 8~ 1 8! 1 10~ 8 1! 7~ 1 12! 8~ 1 5! 7 8~',
  d: '1! 1 1 3~ 1! 1 1 4~ 1! 1 1 5~ 8! 7~ 5 3~',
  l: '1! _ _ . 8 _ 7~ _ . 1 _ _ 5! _ 3~ _',
};
const acid = (b, pat, t, ins, slide, oct, v, late = 0) => ACID[pat].split(' ').forEach((k, r) => {
  const at = b * 16 + r + late; if (k === '_') return; if (k === '.') return off(at, t);
  put(at, t, deg(near(root(b), 20), parseInt(k, 10)) + 12 * oct, k.endsWith('~') && slide !== null ? slide : ins, k.endsWith('!') ? v : Math.max(2, Math.round(v * 0.68)));
});
const seq = (s, i) => s[i % s.length];
range(0, 8, (b, i) => acid(b, i < 4 ? 'l' : seq('ab', i), S2, ACUP, ACUPS, 0, 9 + (i >> 1)));
range(8, 24, (b, i) => acid(b, seq('abac', i), S2, ACUP, ACUPS, 0, 15));
range(24, 40, (b, i) => acid(b, seq('dadb', i), S2, i < 3 ? ACDN : ACUP, ACUPS, 0, 13));
range(40, 56, (b, i) => acid(b, seq('abad', i), S2, i < 3 ? ACDN : ACUP, ACUPS, 0, 13));
range(56, 60, (b) => acid(b, 'l', S2, ACDN, null, 0, 11)); off(60 * 16, S2);
range(64, 72, (b, i) => acid(b, i < 4 ? 'd' : 'c', S2, ACUP, ACUPS, 0, 9 + (i >> 1)));
range(72, 88, (b, i) => acid(b, seq('cbca', i), S2, ACUP, ACUPS, 0, 15));
range(88, 104, (b, i) => acid(b, seq('dadb', i), S2, i < 3 ? ACDN : ACUP, ACUPS, 0, 13));
range(104, 124, (b, i) => acid(b, seq('acbc', i), S2, ACUP, ACUPS, 0, 14));
range(124, 126, (b) => acid(b, 'l', S2, ACDN, null, 0, 13)); put(126 * 16, S2, near(4, 20), ACDN, 14); off(127 * 16, S2);
// its echo on SID 5; the square one against it on SID 6
range(16, 24, (b, i) => acid(b, seq('abac', i), S5, ACUP, null, 1, 7, 3)); range(72, 88, (b, i) => acid(b, seq('cbca', i), S5, ACUP, null, 1, 7, 3));
[24, 88].forEach((b) => off(b * 16 + 3, S5));
const SQP = ['8! . 5 . . 10! . 8 . 7! . 5 12! . 10 .', '. 8! 8 . 12! . 8 . 10! 8 . 7 . 5! 7 8'];
const square = (b, i, v) => SQP[i % 2].split(' ').forEach((k, r) => { if (k === '.') { if (r) off(b * 16 + r, S6); } else put(b * 16 + r, S6, deg(near(root(b), 20), parseInt(k, 10)) + 12, SQ, k.endsWith('!') ? v : v - 5); });
range(16, 24, (b, i) => square(b, i, 11)); range(72, 88, (b, i) => { if (i >= 4) square(b, i, 13); });
// ---- the rubber drums (SID 3): [row, note, stretched]; the notes are the bar's chord's
const RB = [
  [[0, 1], [3, 5], [6, 8], [8, 3, 1], [11, 1], [14, 5, 1]],
  [[0, 1], [2, 8], [4, 5, 1], [7, 1], [10, 10], [12, 8, 1], [14, 3, 1]],
  [[0, 8], [1, 5], [2, 3], [3, 1], [6, 1], [8, 12], [10, 8, 1], [12, 5, 1], [14, 1, 1]],
  [[0, 1], [3, 1], [6, 1], [8, 15], [9, 12], [10, 10], [11, 8], [12, 7], [13, 5], [14, 3], [15, 1]],
];
const rubber = (b, i, v) => RB[i % 4].forEach(([r, d, s]) => put(b * 16 + r, S3, deg(near(root(b), 32), d), s ? BOING : RUB, v));
const kicks = (b, s) => [...s].forEach((c, r) => { if (c === 'K') put(b * 16 + r, S3, 25, KICK, 12); });
range(2, 8, (b, i) => { if (i % 2 === 0 || i > 3) rubber(b, i, 11 + (i >> 1)); });
range(8, 24, (b, i) => rubber(b, i, 15)); range(24, 40, (b, i) => (i % 4 === 3 ? rubber(b, 3, 14) : kicks(b, 'K.K.......K.....')));
range(40, 56, (b, i) => (i % 4 === 3 ? rubber(b, 2 + (i >> 3), 14) : kicks(b, 'K.K.......K.....')));
range(56, 64, (b, i) => rubber(b, i, 15)); range(64, 70, (b, i) => rubber(b, 1 + (i & 1), 13)); range(72, 88, (b, i) => rubber(b, i, 15));
range(88, 104, (b, i) => (i % 4 === 3 ? rubber(b, 3, 14) : kicks(b, 'K.K.......KK....'))); range(104, 126, (b, i) => (i % 2 ? rubber(b, i >> 1, 14) : kicks(b, 'K...K...K...K...')));
put(126 * 16, S3, 25, KICK, 14);
// ---- the breaks (DIGI): a string a bar. The toms are bent too: a number is a tom going down, a letter u-z one going up
const D = { K: [1, 15], k: [0, 12], S: [3, 15], s: [2, 9], C: [5, 13], r: [4, 11], h: [7, 9], o: [8, 9], X: [9, 13] };
const brk = (b, s, dv = 0) => [...s].forEach((c, r) => {
  const at = b * 16 + r;
  if (D[c]) put(at, DG, 49, D[c][0], D[c][1] + dv);
  else if (c >= '1' && c <= '9') put(at, DG, 58 - 2 * +c, 11, 13 + dv);
  else if (c >= 'u' && c <= 'z') put(at, DG, 44 + 3 * (c.charCodeAt(0) - 117), 14, 13 + dv);
});
const BK = ['K.K.S.hs.sK.S.hs', 'K.K.S..s.sKKS.os', 'KsK.SssK.sK.S.so', 'K.KsS.hs.sKoS.CC'], CHOP = ['K.K.SsSsK.kKS.os', 'S.KKS.s.KsKsSoSs', 'KKK.S.sKSsK.S135', 'SSSSK.K.CsCsSuwy'];
const FILL = 'K.K.S.s.S1S3S579', FILL2 = 'SsSsuvwxSSSS1357', ROLL = 'KsSsKsSs13572468';
const crash = (s) => 'X' + s.slice(1);
range(4, 8, (b, i) => brk(b, ['r..r..r...r.r...', 'r..r..r.13..r.r.', 'K..r..K...r.S.r.', FILL][i], i < 2 ? 0 : -1));
const beat = (a, e, set, fill = FILL) => range(a, e, (b, i) => brk(b, i % 8 === 7 ? (i % 16 === 15 ? FILL2 : fill) : i % 8 === 0 ? crash(set[0]) : set[i % 4]));
beat(8, 24, BK); beat(24, 40, BK, ROLL); beat(40, 56, BK);
range(56, 64, (b, i) => brk(b, i === 0 ? 'X...............' : ['....r...1.3.....', '........S.....u.', '....r...1.3.5.7.', '..u..w..S...1357'][i % 4]));
range(64, 68, (b, i) => brk(b, ['K.......S.......', 'K.......S.....s.', 'K...K...S...S...', 'K...K...S.S.S.S.'][i]));
range(68, 71, (b, i) => { for (let r = 0; r < 16; r++) if (i || !(r & 1)) put(b * 16 + r, DG, 47 + i * 3 + (r >> 3), 3, 6 + i * 3 + (r >> 3)); });
brk(71, 'S.S.S.S.13579...');
range(72, 88, (b, i) => brk(b, i % 8 === 0 ? crash(CHOP[0]) : i % 8 === 7 ? FILL2 : CHOP[i % 4]));
beat(88, 104, [BK[0], BK[1], CHOP[0], BK[3]], ROLL); beat(104, 120, [CHOP[0], BK[2], CHOP[0], CHOP[1]], ROLL); beat(120, 126, CHOP);
brk(126, 'X...............'); brk(127, '1.2.3.4.5.6.7.8.', -2);
// ---- the theme: two saws. [row, note, length]
const T1 = [[0, 'B4', 12], [12, 'D5', 4], [16, 'E5', 16], [32, 'G5', 12], [44, 'F#5', 4], [48, 'E5', 12], [60, 'D5', 4], [64, 'C5', 12], [76, 'D5', 4], [80, 'E5', 12], [92, 'C5', 4], [96, 'B4', 16], [112, 'D#5', 14]];
const T2 = [[0, 'E5', 12], [12, 'F#5', 4], [16, 'G5', 16], [32, 'G5', 8], [40, 'A5', 8], [48, 'B5', 16], [64, 'C6', 12], [76, 'B5', 4], [80, 'A5', 12], [92, 'G5', 4], [96, 'F#5', 16], [112, 'D#5', 8], [120, 'F#5', 7]];
const T3 = [[0, 'B5', 14], [16, 'G5', 8], [24, 'B5', 8], [32, 'C6', 16], [48, 'G5', 8], [56, 'C6', 8], [64, 'E6', 16], [80, 'D6', 4], [84, 'C6', 4], [88, 'A5', 8], [96, 'B5', 16], [112, 'F#5', 8], [120, 'D#5', 7]];
const third = (s) => (s.startsWith('D#') ? N(s) - 4 : step(N(s), -2));
const line = (r0, ph, t, vol, o = {}) => ph.forEach(([r, s, len], i) => {
  const n = (o.harm ? third(s) : N(s)) - 12 + (o.up || 0), a = r0 + r + (o.late || 0);      // (an octave under what is written: higher up a saw has few harmonics left below 7 kHz, and whistles)
  put(a, t, n, o.ins ?? LEAD, vol);
  if (o.wide && len >= 14) put(a + (o.ins === LEADB ? 6 : 8), t, n, SCREAM, vol);              // a long one ends shaken, the two of them not together
  if (i === ph.length - 1 || ph[i + 1][0] > r + len) off(a + len, t); else if (len >= 8 && !o.tied) off(a + len - 1, t);   // (the next one is struck)
});
// how: 'echo', SID 4 repeats SID 1 three rows late, as in Yaa Dum Dee; 'oct', it plays the octave above; 'harm', a third below. Sweeping pulses all of them
const theme = (b, ph, how) => {
  const r = b * 16;
  if (how === 'echo') { line(r, ph, S1, 15, { up: 12 }); line(r, ph, S4, 12, { up: 12, late: 3, ins: LEADB }); } else { line(r, ph, S1, 15); line(r, ph, S4, how === 'oct' ? 9 : 12, how === 'oct' ? { up: 12 } : { harm: 1 }); }
};
theme(40, T1, 'echo'); theme(48, T2, 'oct'); if (note[48 * 16 + 1][S4] === 97) note[48 * 16 + 1][S4] = 0;     // (the echo's last note off fell in the octave's first note)
 theme(104, T2, 'oct'); theme(112, T3, 'harm');
// the breakdown: one alone, stretched; the build: two of them climbing apart
line(56 * 16, [[0, 'E5', 30], [32, 'G5', 28], [64, 'E5', 28], [96, 'D#5', 30]], S1, 13); line(56 * 16 + 64, [[0, 'C5', 28], [32, 'B4', 30]], S4, 12);
['E3', 'G3', 'B3', 'D4', 'E4', 'G4', 'B4', 'E5'].forEach((s, i) => { put((64 + i) * 16, S1, N(s), LEAD, 7 + i); put((64 + i) * 16 + 8, S4, N(s) - 5, LEAD, 6 + i); }); [S1, S4].forEach((t) => off(71 * 16 + 14, t));
// ---- the guitars. The riff: power chords on 6, the picked string an octave down on 5
const RIFF = ['1! . 1 1! . 1 3! . 1 . 1 1! 5! . 4! 3', '1! . 1 1! . 1 7! . 8! . 7! 5 . 3! 4! .'];
const riff = (b, i, v, both = 1) => RIFF[i % 2].split(' ').forEach((k, r) => {
  const at = b * 16 + r; if (k === '.') { if (r) { off(at, S6); if (both) off(at, S5); } return; }
  const n = deg(near(root(b), 32), parseInt(k, 10)), w = k.endsWith('!') ? v : v - 4; put(at, S6, n, CHUG, w); if (both) put(at, S5, n - 12, GTR, w - 1);
});
range(24, 40, (b, i) => riff(b, i, 15)); range(40, 56, (b, i) => riff(b, i, 11)); range(104, 124, (b, i) => riff(b, i, 13)); [56, 124].forEach((b) => { off(b * 16, S5); off(b * 16, S6); });
// dive bombs over the riff's ends
[[31, 'E4', 'E2'], [39, 'B4', 'E2']].forEach(([b, hi, lo]) => { put(b * 16, S1, N(hi), LEAD, 13); put(b * 16 + 6, S1, N(lo), SCREAM, 13); off(b * 16 + 15, S1); });
// ---- the solo, 16 bars
const G = (r, n, bend, v = 15) => { put(r, S6, n, bend ? GTRB : GTR, v); };
const solo = [];                                                                    // [row, note, bent, both]
const L = (b, l) => l.forEach(([r, s, x]) => solo.push([(88 + b) * 16 + r, typeof s === 'number' ? s : N(s), !!x]));
const tap = (b, low, shape) => { const c = near(root(88 + b), low); for (let r = 0; r < 16; r++) solo.push([(88 + b) * 16 + r, deg(c, shape[r % shape.length]), r % shape.length !== 0]); };
const run = (b, from, d, r0 = 0, n = 16) => { let k = from; for (let r = 0; r < n; r++) { solo.push([(88 + b) * 16 + r0 + r, k, r % 4 > 1]); k = step(k, r % 4 === 3 ? -d * 1 : d); } };
L(0, [[0, 'D5'], [2, 'E5', 1], [10, 'D5', 1], [12, 'B4', 1], [14, 'D5', 1]]); L(1, [[0, 'E5'], [1, 'G5', 1], [2, 'E5', 1], [3, 'D5', 1], [4, 'B4'], [6, 'D5', 1], [8, 'G5'], [10, 'A5', 1], [11, 'B5', 1]]);
L(2, [[0, 'B5'], [4, 'C6', 1], [8, 'B5', 1], [10, 'G5', 1], [12, 'E5'], [14, 'G5', 1]]); run(3, N('D5'), 1);
tap(4, 53, [1, 3, 5, 8]); tap(5, 53, [1, 3, 5, 8, 5, 3]); tap(6, 53, [8, 5, 3, 1]); L(7, [[0, 'F#5'], [1, 'A5', 1], [2, 'B5', 1], [8, 'D#6', 1], [12, 'B5', 1], [14, 'F#5', 1]]);
tap(8, 53, [1, 8, 5, 10]); tap(9, 53, [1, 5, 8, 10, 8, 5]); L(10, Array.from({ length: 16 }, (_, r) => [r, ['G5', 'G5', 'A5', 'B5'][r >> 2]])); L(11, [[0, 'D6'], [2, 'E6', 1], [10, 'D6', 1], [12, 'B5', 1], [14, 'A5', 1]]);
run(12, N('E6'), -1); tap(13, 53, [10, 8, 5, 3, 1, 3, 5, 8]); L(14, [[0, 'C6'], [2, 'E6', 1], [8, 'D6', 1], [10, 'C6', 1], [12, 'A5', 1], [14, 'C6', 1]]);
solo.sort((a, b) => a[0] - b[0]).forEach(([r, n0, x]) => { const n = n0 - 12; G(r, n, x); if (r < 96 * 16) put(r + 3, S5, n, x ? GTRB : GTR, 7); else put(r, S5, step(n, -2), x ? GTRB : GTR, 11); });
put(103 * 16, S6, N('B4'), GTR, 15); put(103 * 16 + 2, S6, N('D#5'), GTRB, 15); put(103 * 16 + 8, S6, N('B2'), SCREAM, 14); off(103 * 16 + 15, S6);
put(103 * 16, S5, N('F#4'), GTR, 11); put(103 * 16 + 2, S5, N('B4'), GTRB, 11); put(103 * 16 + 8, S5, N('F#2'), SCREAM, 11); off(103 * 16 + 15, S5);
// the leads hold the chords under it, low
range(88, 103, (b) => { put(b * 16, S1, near(root(b), 41), LEAD, 8); put(b * 16, S4, deg(near(root(b), 41), 5), LEAD, 8); }); [S1, S4].forEach((t) => off(103 * 16, t));
// ---- the AYs: plucks and their echo, pads, stabs, shaker
const FIG = [[1, 5, 8, 10, 8, 5, 3, 5], [1, 3, 5, 8, 10, 8, 5, 3]];
range(0, 126, (b) => {
  const v = b < 8 ? 6 + (b >> 1) : b >= 56 && b < 72 ? 10 : b >= 40 && b < 56 ? 7 : b >= 88 && b < 104 ? 6 : 8, dense = (b >= 40 && b < 56) || b >= 64;
  for (let r = 0; r < 16; r += dense ? 1 : 2) { const q = near(root(b), 45) , n = deg(q, FIG[b & 1][(dense ? r : r >> 1) % 8]); put(b * 16 + r, A1A, n, PLUCK, r & 1 ? v - 2 : v); put(b * 16 + r + 3, A2A, n, PLUCK, v - 3); }
});
let last = ''; range(0, 126, (b) => { if (harm[b] !== last || b % 8 === 0) { const c = near(root(b), 37), v = b < 8 ? 8 : b >= 56 && b < 72 ? 8 : (b >= 40 && b < 56) || (b >= 104 && b < 120) ? 3 : 7; put(b * 16, A2B, harm[b] === 'B' ? c + 4 : deg(c, 3), PAD, v); put(b * 16, A3B, c + 7, PAD, v); } last = harm[b]; });
put(126 * 16, A2B, N('G4'), PAD, 9); put(126 * 16, A3B, N('B4'), PAD, 9);
range(8, 124, (b) => { if (b >= 56 && b < 72) return; for (const r of b % 2 ? [3, 6, 11, 14] : [0, 3, 6, 10]) put(b * 16 + r, A3C, near(root(b), 49) + (r & 1 ? 7 : 0), PLUCK, 7); });
range(6, 126, (b) => { if (b >= 56 && b < 64) return; for (let r = 0; r < 16; r++) put(b * 16 + r, A1C, 60, SHAKE, 8 - (r % 4 === 2 ? 0 : r & 1 ? 4 : 2)); });
// ---- the end: all of them on the chord, then falling
put(126 * 16, S1, N('E5'), LEAD, 14); put(126 * 16, S4, N('B4'), LEAD, 13); put(126 * 16, S6, N('E3'), CHUG, 15); put(126 * 16, S5, N('G4'), GTRB, 12);
[[S1, 'E2'], [S4, 'E3'], [S5, 'B2']].forEach(([t, s]) => put(127 * 16, t, N(s), SCREAM, 13));
for (let t = 0; t < T; t++) if (t !== DG) off(rows - 2, t);
// ---- the balance (as make_ondesrx.mjs)
for (let q = 0; q < rows; q++) for (let t = 0; t < T; t++) {
  if (!note[q][t] || note[q][t] === 97) continue;
  const i = iv[q][t] >> 4, v = iv[q][t] & 15, w = t < 9 ? v + (i === SHAKE ? 1 : 3) : t === DG ? Math.round(v * 0.72) : v;
  iv[q][t] = i * 16 + Math.max(1, Math.min(15, w));
}
// ---- the file (version 3: it says 16 tracks)
const uniq = [], order = [];
for (let p = 0; p < rows / ROWS; p++) {
  const n = Buffer.alloc(ROWS * T), x = Buffer.alloc(ROWS * T);
  for (let r = 0; r < ROWS; r++) for (let t = 0; t < T; t++) { n[r * T + t] = note[p * ROWS + r][t]; x[r * T + t] = iv[p * ROWS + r][t]; }
  const c = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(c)); if (k < 0) { k = uniq.length; uniq.push(c); } order.push(k);
}
if (order.length > 64) throw new Error('too long: ' + order.length);
const h = Buffer.alloc(32), o = Buffer.alloc(64), ib = Buffer.alloc(256), m = Buffer.alloc(16);
h.write('CYSY'); h[4] = 3; h[5] = order.length; h[6] = SPEED; h[7] = TITLE.length; h.write(TITLE, 8, 'latin1');
order.forEach((p, k) => { o[k] = p; }); INS.forEach((q, k) => q.forEach((v, f) => { ib[k * 16 + f] = v; })); m[0] = uniq.length; m[1] = T;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'RUBBER.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
const per = Array.from({ length: T }, (_, t) => note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
console.log('RUBBER.CYS: ' + BARS + ' bars, ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (rows * SPEED / 50 / 60).toFixed(2) + ' minutes; notes a track ' + per.join(' '));
