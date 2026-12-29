// make_remix.mjs - writes YAADUMRX.CYS, the club remix of "Yaa Dum Dee" for ZXN+: all 15 tracks, 9 AY and 6 SID voices.
// The leads are the tune's own (tools/yaa_song/song6.asm, by the bar); the chords, the bass, the drums and everything the AYs play are made here.
//   SID 1 lead   2 bass   3 kick (and rolls)   4 chords   5 clap, hat, crash   6 harmony, or the lead's saw double
//   AY1 (middle) A plucked chord tones   B the lead an octave down   C shaker
//   AY2 (right)  A the plucks again 3 rows late   B chord stabs   C the lead's echo, 6 rows late
//   AY3 (left)   A the lead's echo, 3 rows late   B pad   C riser, counter line
//   node tools/make_remix.mjs [folder]      (default build)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || path.join(here, '..', 'build');
const T = 15, ROWS = 32, SPEED = 6;                          // 6 frames a row: 125 bpm
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14;
// ---- the instruments:  wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide (WAVE 0 with NOISE 1-7: a SID drum)
const PLUCK = 0, LEAD = 1, PAD = 2, BASS = 3, SHAKE = 4, MAJ = 5, MIN = 6, STAB = 7, SAW = 8, ECHO = 9, KICK = 10, SNARE = 11, HAT = 12, CLAP = 13, CRASH = 14, RISER = 15;
const INS = [
  [1, 0, 5, 0, 3,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],
  [1, 0, 9, 11, 7,  3, 14, 3, 8,  0, 0, 0,   8, 0, 0, 0],
  [1, 6, 9, 9, 8,   8, 8, 2, 6,   0, 0, 0,   8, 0, 0, 0],
  [2, 0, 7, 8, 3,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 19],
  [8, 0, 3, 0, 2,   8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],
  [1, 0, 7, 5, 5,   6, 12, 0, 0,  4, 7, 0,   8, 0, 0, 0],
  [1, 0, 7, 5, 5,   6, 12, 0, 0,  3, 7, 0,   8, 0, 0, 0],
  [1, 0, 6, 0, 4,   8, 8, 0, 0,   7, 12, 0,  8, 0, 0, 0],
  [2, 1, 8, 9, 7,   8, 8, 3, 8,   0, 0, 0,   8, 0, 0, 0],
  [1, 0, 6, 4, 6,   3, 13, 2, 8,  0, 0, 0,   8, 0, 0, 0],
  [0, 0, 0, 15, 5,  8, 8, 0, 0,   0, 0, 1,   8, 0, 0, 0],
  [0, 0, 0, 15, 6,  8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],
  [0, 0, 0, 15, 3,  8, 8, 0, 0,   0, 0, 3,   8, 0, 0, 0],
  [0, 0, 0, 15, 4,  8, 8, 0, 0,   0, 0, 4,   8, 0, 0, 0],
  [0, 0, 0, 15, 7,  8, 8, 0, 0,   0, 0, 5,   8, 0, 0, 0],
  [8, 14, 9, 15, 8, 8, 8, 0, 0,   0, 0, 5,   8, 0, 0, 0],
];
// ---- the tune's lead, by the bar: rows of [row, note 1-96 or 97 = off]
const lead = (() => {
  const pats = {}, ord = []; let cur = false;
  for (const l of fs.readFileSync(path.join(here, 'yaa_song', 'song6.asm'), 'utf8').split('\n')) {
    let m;
    if ((m = /^ord(\d):/.exec(l))) { cur = m[1] === '0'; continue; }
    if ((m = /^p(\d+): \.byte (.*)$/.exec(l))) { pats[m[1]] = m[2].split(',').map((x) => parseInt(x.replace('$', ''), 16)); cur = false; continue; }
    if (cur && /\.word p/.test(l)) ord.push(...[...l.matchAll(/p(\d+)/g)].map((x) => x[1]));
  }
  return ord.map((p) => { const o = []; let r = 0; for (const c of pats[p]) { if (c === 0xFF) break; if (c >= 0x70 || c === 0x61) continue; if (c <= 0x60) o.push([r, c === 0x60 ? 97 : c + 1]); r += c >= 0x62 ? c - 0x61 : 1; } return o; });
})();
// ---- the chords: root (0 = C) and kind, two to a bar
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 10, H: 11 };  // (B: B flat, H: B)
const ch = (s) => ({ root: N[s[0]], minor: s[1] === 'm' });
const HARM = { 21: 'Dm Dm', 22: 'C C', 23: 'G G', 24: 'Dm B', 25: 'Dm Dm', 26: 'C C', 27: 'G G', 28: 'Dm Dm', 29: 'Am Am',
  33: 'Dm G', 34: 'G Dm', 35: 'Dm G', 36: 'F Dm', 37: 'Dm F', 38: 'G Dm', 39: 'Dm G', 40: 'F F',
  47: 'D D', 48: 'D Hm', 49: 'D D', 50: 'D Hm', 51: 'D D', 52: 'D Hm', 53: 'D D', 54: 'D Hm',
  55: 'Dm G', 56: 'F C', 57: 'Dm G', 59: 'Dm G', 60: 'F C', 61: 'Dm G',
  63: 'Dm G', 64: 'F G', 65: 'Dm G', 66: 'F G', 67: 'Dm G', 68: 'F G', 69: 'Dm Dm', 70: 'G Dm',
  83: 'G Em', 84: 'G G', 85: 'G Em', 86: 'G G', 87: 'G F', 88: 'G G', 89: 'G Em', 90: 'G G',
  95: 'Dm G', 96: 'G Dm', 97: 'Dm G', 98: 'F Dm', 99: 'Dm Am', 100: 'Dm G', 101: 'Dm Am', 102: 'Dm Am' };
const LOOP = ['Dm Dm', 'F F', 'C C', 'G G'];
// ---- the arrangement: a line a bar
const song = [];
const bar = (o) => song.push({ src: null, harm: null, kick: '', top: '', bass: '', chord: '', pluck: 0, pad: 0, stab: 0, shake: 0, dbl: 0, echo: 0, harmony: '', riser: 0, ...o });
const bars = (n, f) => { for (let i = 0; i < n; i++) bar(f(i)); };
const F4 = 'K...K...K...K...', FL = 'K...K...K...K.K.', TOP = '..h.C.h...h.C.h.', TOPF = '..h.C.h...h.C.hC', TOPH = 'h.h.C.h.h.h.C.hh';
const PUMP = '..R.r.R...R.r.RO'.replace(/r/g, 'R'), ROLL = '.RRO.RRO.RRO.RRO', LONG = 'R.....R...R.....';
const CH1 = 'x..x..x...x..x..', CH2 = '..x...x...x...x.';
// intro: the plucks come up, the kick, the shaker, a taste of the chant
bars(8, (i) => ({ harm: LOOP[i & 3], pluck: 4 + i, kick: i < 2 ? '' : i === 7 ? 'K...K...K.......' : F4, shake: i > 3 ? 7 : 0, pad: i > 3 ? 7 : 0, top: i > 5 ? '..h...h...h...h.' : '', riser: i === 4 ? 1 : 0, chant: i === 7 }));
bars(8, (i) => ({ harm: LOOP[i & 3], pluck: 10, kick: i === 7 ? 'K...K...KSSSSSSS' : F4, top: i === 0 ? 'X.h.C.h...h.C.h.' : i === 7 ? '..h.C.h.........' : TOP, bass: PUMP, shake: 9, pad: 8, stab: i > 3 ? 8 : 0, chant: i % 4 === 3 }));
// verse 1
bars(8, (i) => ({ src: 21 + i, kick: i === 7 ? 'K...K...K.S.SSSS' : F4, top: i === 0 ? 'X.h.C.h...h.C.h.' : i === 7 ? '..h.C.h.........' : TOP, bass: PUMP, chord: i > 3 ? CH2 : '', pluck: 8, shake: 8, pad: 7, echo: 7, dbl: i > 3 ? 8 : 0 }));
// the build: the drums double, the noise rises, then a hole
bars(4, (i) => ({ harm: ['Am Am', 'G G', 'Am Am', 'A A'][i], kick: ['K...K...K...K...', 'K.K.K.K.K.K.K.K.', 'SSSSSSSSSSSSSSSS', 'SSSSSSSSSSSS....'][i], bass: i < 2 ? 'R.R.R.R.R.R.R.R.' : '', pluck: 9 + i, shake: i < 3 ? 9 : 0, stab: 8 + i, riser: i === 0 ? 1 : 0, chant: i === 2, hole: i === 3, ramp: i >= 2 }));
// drop 1: the chorus, twice; the second time with the harmony
bars(16, (i) => ({ src: 33 + (i & 7), kick: i % 8 === 7 ? 'K...K...K.KSKSSS' : i % 4 === 3 ? FL : F4, top: i % 8 === 0 ? 'X.h.C.h.h.h.C.h.' : i % 8 === 7 ? '..h.C.h.........' : TOPH, bass: ROLL, chord: CH1, pluck: 9, shake: 10, pad: 8, stab: 9, dbl: 10, echo: 8, harmony: i > 7 ? 'third' : 'saw' }));
// the breakdown, in D major: no kick, then half time
bars(8, (i) => ({ src: 47 + i, kick: i < 4 ? '' : i === 7 ? 'K.......K.S.S.SS' : 'K.......K.K.....', top: i === 0 ? 'X...............' : i < 4 ? '' : '....h...C...h...', bass: i < 2 ? '' : LONG, chord: i < 4 ? '' : CH2, pluck: 9, pad: 10, shake: i < 4 ? 0 : 6, echo: 9, harmony: i > 3 ? 'third' : '', dbl: 0 }));
// the second hook
bars(8, (i) => { const s = [55, 56, 57, 55, 59, 60, 61, 60][i]; return { src: s, kick: i === 7 ? 'K...K...K.KSKSSS' : F4, top: i === 0 ? 'X.h.C.h...h.C.h.' : i === 7 ? '..h.C.h.........' : TOPF, bass: PUMP, chord: CH1, pluck: 8, shake: 9, pad: 8, stab: i > 3 ? 8 : 0, dbl: 8, echo: 8, harmony: i > 3 ? 'saw' : '' }; });
// verse 2
bars(8, (i) => ({ src: 63 + i, kick: i === 7 ? 'K...K...K.S.SSSS' : i % 4 === 3 ? FL : F4, top: i === 7 ? '..h.C.h.........' : TOPH, bass: ROLL, chord: CH2, pluck: 9, shake: 9, pad: 7, stab: 7, echo: 8, dbl: 8, counter: 1 }));
bars(4, (i) => ({ harm: ['Am Am', 'G G', 'Am Am', 'A A'][i], kick: ['K...K...K...K...', 'K.K.K.K.K.K.K.K.', 'SSSSSSSSSSSSSSSS', 'SSSSSSSSSSSS....'][i], top: i === 0 ? 'X...............' : '', bass: i < 2 ? 'RRRRRRRRRRRRRRRR' : '', pluck: 10 + i, shake: i < 3 ? 10 : 0, stab: 9 + i, chord: i < 3 ? 'x.x.x.x.x.x.x.x.' : '', riser: i === 0 ? 1 : 0, chant: i > 0 && i < 3, hole: i === 3, ramp: i >= 2 }));
// drop 2: the last hook, then the chorus with everything
bars(8, (i) => ({ src: 83 + i, kick: i === 7 ? 'K...K...KSKSKSSS' : i % 4 === 3 ? FL : F4, top: i === 0 ? 'X.h.C.h.h.h.C.h.' : i === 7 ? '..h.C.h.........' : TOPH, bass: ROLL, chord: CH1, pluck: 10, shake: 10, pad: 8, stab: 9, dbl: 10, echo: 9, harmony: 'third' }));
bars(8, (i) => ({ src: 33 + i, kick: i === 7 ? 'K...K...KSKSKSSS' : i % 2 ? FL : F4, top: i === 0 ? 'X.h.C.h.h.h.C.h.' : i === 7 ? '..h.C.h.........' : TOPH, bass: ROLL, chord: CH1, pluck: 10, shake: 11, pad: 9, stab: 10, dbl: 11, echo: 9, harmony: 'third', counter: 1 }));
// the outro: the tune's own last verse, the parts leaving one by one, and a last chord
bars(8, (i) => ({ src: 95 + i, kick: i > 5 ? '' : F4, top: i === 0 ? 'X.h.C.h...h.C.h.' : i < 4 ? TOP : i < 6 ? '..h...h...h...h.' : '', bass: i < 4 ? PUMP : i < 6 ? LONG : '', chord: i < 4 ? CH2 : '', pluck: 9 - (i >> 1), shake: i < 6 ? 8 - i : 0, pad: 9, echo: 9, dbl: i < 4 ? 8 : 0 }));
bars(2, (i) => ({ harm: 'D D', last: i + 1, pad: 0 }));
if (song.length & 1) throw new Error('an odd number of bars');
// ---- playing it into the cells
const rows = song.length * 16, note = Array.from({ length: rows }, () => new Uint8Array(T)), iv = Array.from({ length: rows }, () => new Uint8Array(T).fill(15));
const put = (r, t, n, ins, vol) => { if (r < 0 || r >= rows || vol <= 0) return; if (n !== 97 && (n < 1 || n > 96)) throw new Error('note ' + n + ' row ' + r + ' track ' + t); note[r][t] = n; iv[r][t] = n === 97 ? 15 : ins * 16 + Math.min(15, vol); };
const near = (pc, low) => { let n = pc + 1; while (n < low) n += 12; return n; };       // the lowest note of that pitch class from low up
const SCALE = [0, 2, 4, 5, 7, 9, 11], third = (n, major) => {                          // the note a third below in the scale (D dorian; D major in the breakdown)
  const sc = major ? [1, 2, 4, 6, 7, 9, 11] : SCALE; let k = n - 1, s = 0; while (s < 2) { k--; if (sc.includes(((k % 12) + 12) % 12)) s++; } return k + 1; };
const chant = [0, 2, 4, 6];
let lastChord = '';
song.forEach((b, i) => {
  const r0 = i * 16, h = (b.harm || HARM[b.src]).split(' ').map(ch), major = b.src >= 47 && b.src <= 54;
  const at = (r) => h[r >> 3], mode = (c) => (c.minor ? MIN : MAJ), tones = (c) => [0, c.minor ? 3 : 4, 7, 12];
  if (b.last) {
    if (b.last === 1) { put(r0, S1, near(2, 61), LEAD, 13); put(r0, S2, near(2, 25), BASS, 15); put(r0, S3, 25, KICK, 15); put(r0, S4, near(2, 49), MAJ, 13); put(r0, S5, 90, CRASH, 15); put(r0, S6, near(9, 49), SAW, 11);
      [2, 9, 6].forEach((pc, k) => { put(r0, [A1A, A2B, A3B][k], near(pc, 37), PAD, 11); }); put(r0, A1B, near(2, 49), LEAD, 9); [A2A, A2C, A3A].forEach((t, k) => put(r0 + 3 * (k + 1), t, near([6, 9, 2][k], 61), PLUCK, 10 - 2 * k)); put(r0 + 2, A1C, 60, SHAKE, 6); put(r0 + 2, A3C, 97, 0, 1);
    } else for (let t = 0; t < T; t++) put(r0, t, 97, 0, 1);
    return;
  }
  // the drums
  [...b.kick].forEach((c, r) => { if (c === 'K') put(r0 + r, S3, 25, KICK, 15); if (c === 'S') put(r0 + r, S3, 40, SNARE, b.ramp ? 7 + (((i & 1) * 16 + r) >> 2) : 13); });
  [...b.top].forEach((c, r) => { const d = { h: [HAT, 10], C: [r === 15 ? CLAP : SNARE, 13], X: [CRASH, 14] }[c]; if (d) put(r0 + r, S5, 60, d[0], d[1]); });
  if (b.shake) for (let r = 0; r < 16; r++) put(r0 + r, A1C, 60, SHAKE, b.shake - (r & 3 ? (r & 1 ? 4 : 0) : 3));
  // the bass
  [...b.bass].forEach((c, r) => { const n = near(at(r).root, 22); if (c === 'R') put(r0 + r, S2, n, BASS, 14); if (c === 'O') put(r0 + r, S2, n + 12, BASS, 12); if (c === '.' && r && 'RO'.includes(b.bass[r - 1]) && b.bass !== LONG) put(r0 + r, S2, 97, 0, 1); });
  if (!b.bass) put(r0, S2, 97, 0, 1);
  // the chords
  [...b.chord].forEach((c, r) => { if (c === 'x') put(r0 + r, S4, near(at(r).root, 44), mode(at(r)), 11); });
  if (!b.chord) put(r0, S4, 97, 0, 1);
  if (b.stab) for (let r = 2; r < 16; r += 4) put(r0 + r, A2B, near(at(r).root, 49), mode(at(r)), b.stab + 2);
  else put(r0, A2B, 97, 0, 1);
  // the plucks, and again on the right
  if (b.pluck) for (let r = 0; r < 16; r++) {
    const c = at(r), n = near(c.root, 46) + tones(c)[[0, 2, 3, 1, 2, 3, 0, 2][r & 7]] + (r % 16 > 11 ? 12 : 0), v = b.pluck - (r & 1 ? 2 : 0);
    if (b.hole && r > 11) continue;
    put(r0 + r, A1A, n, PLUCK, v); if (i || r > 2) put(r0 + r + 3, A2A, n, PLUCK, v - 1);
  }
  // the pad: a tone of the chord, held; its own voice moves as little as it can
  if (b.pad) for (const r of [0, 8]) { const c = at(r), key = c.root + (c.minor ? 'm' : ''); if (r === 0 || key !== lastChord) put(r0 + r, A3B, near((c.root + 7) % 12, 37), PAD, b.pad); lastChord = key; }
  else put(r0, A3B, 97, 0, 1);
  if (b.riser) { put(r0, A3C, 60, RISER, 12); put(r0 + 64, A3C, 97, 0, 1); }        // four bars, then off
  // the lead, its double, its echoes and its harmony
  const L = b.src ? lead[b.src] : b.chant ? chant.flatMap((r) => [[r, 63], [r + 1, 97]]) : [];
  if (b.src || b.chant) for (const [r, n] of L) {
    const on = n !== 97;
    put(r0 + r, S1, n, LEAD, 13);
    if (b.dbl) put(r0 + r, A1B, on ? n - 12 : 97, LEAD, b.dbl);
    if (b.echo || b.chant) { const e = b.echo || 6; put(r0 + r + 3, A3A, n, ECHO, e); put(r0 + r + 6, A2C, n, ECHO, e - 1); }
    if (b.harmony) put(r0 + r, S6, on ? (b.harmony === 'third' ? third(n, major) : n - 12) : 97, SAW, 10);
  }
  if (!b.harmony) put(r0, S6, 97, 0, 1);
  // the counter line on the left: the chord's third and fifth, long
  if (b.counter) for (const [r, k] of [[0, 1], [6, 2], [8, 2], [14, 1]]) put(r0 + r, A3C, near(at(r).root, 49) + tones(at(r))[k], ECHO, 9);
  if (b.hole) for (let t = 0; t < T; t++) put(r0 + 12, t, 97, 0, 1);
});
// how it sits: the lead's notes on the beat a semitone from a note of the chord
{ let on = 0, bad = []; song.forEach((b, i) => { if (!b.src) return; const h = HARM[b.src].split(' ').map(ch); for (const [r, n] of lead[b.src]) if (n !== 97 && r % 4 === 0) { on++; const c = h[r >> 3], pc = (n - 1) % 12; if ([0, c.minor ? 3 : 4, 7].every((x) => (c.root + x) % 12 !== pc) && [0, c.minor ? 3 : 4, 7].some((x) => { const q = Math.abs((c.root + x) % 12 - pc); return q === 1 || q === 11; })) bad.push(b.src + ':' + r); } }); console.log('on the beat ' + on + ', a semitone off the chord ' + bad.length + ' ' + [...new Set(bad)].join(' ')); }
// ---- the file (version 3: 15 tracks)
const uniq = [], order = [];
for (let p = 0; p < song.length / 2; p++) {
  const n = Buffer.alloc(ROWS * T), x = Buffer.alloc(ROWS * T);
  for (let r = 0; r < ROWS; r++) for (let t = 0; t < T; t++) { n[r * T + t] = note[p * ROWS + r][t]; x[r * T + t] = iv[p * ROWS + r][t]; }
  const c = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(c)); if (k < 0) { k = uniq.length; uniq.push(c); } order.push(k);
}
const TITLE = 'YAA DUM DEE (REMIX)', h = Buffer.alloc(32), o = Buffer.alloc(64), ib = Buffer.alloc(256), m = Buffer.alloc(16);
if (order.length > 64 || uniq.length > 64) throw new Error('too long: ' + order.length);
h.write('CYSY'); h[4] = 3; h[5] = order.length; h[6] = SPEED; h[7] = TITLE.length; h.write(TITLE, 8, 'latin1');
order.forEach((p, k) => { o[k] = p; }); INS.forEach((q, k) => q.forEach((v, f) => { ib[k * 16 + f] = v; })); m[0] = uniq.length; m[1] = T;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'YAADUMRX.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
const per = Array.from({ length: T }, (_, t) => note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
console.log('YAADUMRX.CYS: ' + song.length + ' bars, ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (rows * SPEED / 50 / 60).toFixed(2) + ' minutes; notes a track ' + per.join(' '));
