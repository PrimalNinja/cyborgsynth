// make_ondesrx.mjs - writes ONDESSRX.CYS, the acid remix of Ondes Sinusoidales for ZXN+: all 16 tracks.
// Two long oscillating saw leads, a TB-303 (and a second, square one), a guitar solo with bends, and the digidrum channel.
// The harmony is the song's (C minor, A flat, F minor, G minor); the guitar's runs and the plucks' figure are the song's own notes (tools/ondes_song); the rest is made here.
//   SID 1, 4 the leads   2 the 303   5 its echo, the second guitar   6 the square 303, the guitar   3 the kick under the digidrums
//   AY1 (middle) A plucks B the lead an octave down C shaker   AY2 (right) A the plucks 3 rows late B pad C the lead 6 rows late   AY3 (left) A the lead 3 rows late B pad C stabs
//   node tools/make_ondesrx.mjs [folder] [--sweep]      (default build; --sweep writes ONDESSR2.CYS, the same with the sweeping pulse lead)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const SWEEP = process.argv.includes('--sweep');                                 // the second mix: Yaa Dum Dee's lead, a pulse whose width sweeps
const outDir = process.argv.slice(2).find((x) => !x.startsWith('--')) || path.join(here, '..', 'build');
const T = 16, ROWS = 32, SPEED = 6, TITLE = SWEEP ? 'ONDES ACID, SWEEP LEAD' : 'ONDES SINUSOIDALES ACID';        // 125 bpm
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14, DG = 15;
// ---- the instruments:  wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const KICK = 0, ACUP = 1, ACUPS = 2, ACDN = 3, ACDNS = 4, SQ = 5, LEAD = 6, LEADV = 7, LEADW = 8, GTR = 9, GTRB = 10, PLUCK = 11, PAD = 12, SHAKE = 13, STAB = 14, ECHO = 15;
const INS = [
  [0, 0, 0, 15, 5,   8, 8, 0, 0,   0, 0, 1,   8, 0, 0, 0],     // the SID's kick
  [3, 0, 8, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // 303, its cutoff opening over the bars
  [3, 0, 8, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 42],    //   the same, sliding from the note before
  [3, 0, 7, 15, 2,   0, 6, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // 303, closing
  [3, 0, 7, 15, 2,   0, 6, 0, 0,   0, 0, 0,   8, 0, 0, 42],
  [7, 0, 6, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // the square 303
  [2, 2, 9, 13, 7,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // lead: a saw, straight
  [2, 2, 9, 13, 7,   8, 8, 4, 7,   0, 0, 0,   8, 0, 0, 38],    //   glides, and begins to move
  [2, 2, 9, 13, 8,   8, 8, 10, 6,  0, 0, 0,   8, 0, 0, 37],    //   the wide oscillation
  [3, 0, 10, 15, 5,  9, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // guitar: picked
  [3, 0, 10, 15, 6,  9, 8, 6, 7,   0, 0, 0,   8, 0, 0, 39],    //   bent or hammered, with vibrato
  [1, 0, 5, 0, 4,    6, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // plucks
  [1, 6, 9, 9, 8,    8, 8, 2, 6,   0, 0, 0,   8, 0, 0, 0],     // pad
  [8, 0, 3, 0, 2,    8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],     // shaker
  [1, 0, 6, 0, 4,    8, 8, 0, 0,   7, 12, 0,  8, 0, 0, 0],     // stab: root, fifth, octave
  [1, 1, 8, 8, 7,    4, 8, 3, 7,   0, 0, 0,   8, 0, 0, 0],     // the lead's echo and double on the AYs
];
if (SWEEP) {
  INS[LEAD] = [1, 0, 9, 13, 7,   3, 14, 3, 8,   0, 0, 0,   8, 0, 0, 44];         // thin at first, its width sweeping open and shut
  INS[LEADV] = [1, 0, 9, 13, 7,  3, 14, 3, 8,   0, 0, 0,   8, 0, 0, 37];         //   on a slower glide
  INS[LEADW] = [1, 0, 9, 13, 8,  3, 14, 9, 7,   0, 0, 0,   8, 0, 0, 37];         //   and shaken
  INS[ECHO] = [1, 0, 4, 3, 9,    3, 13, 2, 8,   0, 0, 0,   8, 0, 0, 0];          // its echo, on the other SID
}
// ---- notes: C-4 = 49
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const N = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('note ' + s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * +m[3] + 1; };
const SC = [0, 2, 3, 5, 7, 8, 10];                                              // C minor
const near = (pc, low) => { let n = (pc % 12) + 1; while (n < low) n += 12; return n; };
const deg = (root, d) => { let k = SC.indexOf((root - 1) % 12); if (k < 0) throw new Error('root ' + root); k += d - 1; return root - SC[SC.indexOf((root - 1) % 12)] + SC[k % 7] + 12 * Math.floor(k / 7); };
const below = (n, steps) => { let k = n - 1, s = 0; while (s < steps) { k--; if (SC.includes(((k % 12) + 12) % 12)) s++; } return k + 1; };
const ROOT = { Cm: 0, Ab: 8, Fm: 5, Gm: 7, Bb: 10, Eb: 3 };
const H1 = ['Cm', 'Cm', 'Ab', 'Ab', 'Fm', 'Fm', 'Gm', 'Gm'], H2 = ['Fm', 'Fm', 'Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Cm'];
// ---- the form
const BARS = 104, rows = BARS * 16;
const note = Array.from({ length: rows }, () => new Uint8Array(T)), iv = Array.from({ length: rows }, () => new Uint8Array(T).fill(15));
const put = (r, t, n, ins, vol) => { if (r < 0 || r >= rows || vol <= 0) return; if (n !== 97 && (n < 1 || n > 96)) throw new Error('note ' + n + ' row ' + r); note[r][t] = n; iv[r][t] = n === 97 ? 15 : ins * 16 + Math.min(15, vol); };
const harm = Array.from({ length: BARS }, (_, b) => (b >= 48 && b < 64 ? H2 : H1)[b % 8]);
harm[102] = harm[103] = 'Cm';
const root = (b) => ROOT[harm[b]];
// ---- the 303: a token a row. A degree of the scale from the bar's root, ! an accent, ~ slides in, . off, _ held
const ACID = {
  a: '1! 1 8 1 . 1 3~ 1 7! 1 8~ 1 1 . 5 7~',
  b: '1! 1 1 8~ 1 . 7! 8~ 1 1 3! 4~ 5 . 8! 1',
  c: '1! . 1 1 8! 7~ 1 . 1! 3 1 5~ 8! 1 7 8~',
  d: '1! 8~ 1 1 10! 8~ 1 7 1! 8~ 1 3 5! 7~ 8 12~',
  l: '1! _ _ 1 . . 8 _ 7~ _ _ 1 . . 5 _',
};
const acid = (b, pat, t, ins, slide, oct, v, late = 0) => ACID[pat].split(' ').forEach((k, r) => {
  const at = b * 16 + r + late;
  if (k === '_') return; if (k === '.') { put(at, t, 97, 0, 1); return; }
  put(at, t, deg(near(root(b), 21), parseInt(k, 10)) + 12 * oct, k.endsWith('~') && slide !== null ? slide : ins, k.endsWith('!') ? v : Math.max(2, Math.round(v * 0.68)));
});
const range = (a, e, f) => { for (let b = a; b < e; b++) f(b, b - a); };
// intro: closed, opening; then with the kick; then under the leads; the break closes it; the drop opens it wide
range(4, 16, (b, i) => acid(b, i < 4 ? 'l' : i % 2 ? 'b' : 'a', S2, ACUP, ACUPS, 0, i < 4 ? 11 : 14));
range(16, 32, (b, i) => acid(b, i % 4 === 3 ? 'c' : 'a', S2, i < 6 ? ACDN : ACUP, i < 6 ? ACDNS : ACUPS, 0, 14));
range(32, 36, (b) => acid(b, 'l', S2, ACDN, ACDNS, 0, 13));
range(36, 40, (b, i) => acid(b, i < 2 ? 'b' : 'd', S2, ACUP, ACUPS, 0, 13));
range(40, 56, (b, i) => acid(b, ['a', 'd', 'b', 'd', 'c', 'd', 'b', 'd'][i % 8], S2, ACUP, ACUPS, 0, 15));
range(56, 72, (b, i) => acid(b, i % 2 ? 'b' : 'c', S2, i < 5 ? ACDN : ACUP, i < 5 ? ACDNS : ACUPS, 0, 14));
range(72, 88, (b, i) => acid(b, i % 4 === 3 ? 'c' : 'a', S2, i < 5 ? ACDN : ACUP, i < 5 ? ACDNS : ACUPS, 0, 14));
range(88, 100, (b, i) => acid(b, ['d', 'b', 'd', 'c'][i % 4], S2, ACUP, ACUPS, 0, 15));
range(100, 103, (b, i) => acid(b, i < 2 ? 'a' : 'l', S2, ACDN, ACDNS, 0, 14 - 2 * i));
put(103 * 16, S2, N('C2'), ACDN, 13); put(103 * 16 + 8, S2, 97, 0, 1);
// its echo, 3 rows late, where SID 5 has nothing else
range(12, 16, (b) => acid(b, b % 2 ? 'b' : 'a', S5, ACUP, null, 0, 6, 3));
range(40, 56, (b, i) => acid(b, ['a', 'd', 'b', 'd', 'c', 'd', 'b', 'd'][i % 8], S5, ACUP, null, 1, 7, 3));
put(56 * 16 + 3, S5, 97, 0, 1); put(16 * 16 + 3, S5, 97, 0, 1);
// the square one, an octave up, against it
const SQP = ['1! . 5 . 8! . . 5 . 7! . 8 . . 3 .', '. 8! . 7 . 5! . 3 . 8! . 10 . 8! 7 5'];
const square = (b, i, v) => SQP[i % 2].split(' ').forEach((k, r) => { if (k !== '.') put(b * 16 + r, S6, deg(near(root(b), 21), parseInt(k, 10)) + 12, SQ, k.endsWith('!') ? v : v - 5); else if (r) put(b * 16 + r, S6, 97, 0, 1); });
range(40, 56, (b, i) => { if (i >= 4) square(b, i, 12); });
range(88, 100, (b, i) => square(b, i, 11));
// ---- the long leads: [row in the phrase, note, length]; what follows at once glides
const P1 = [[0, 'G4', 28], [28, 'Bb4', 4], [32, 'C5', 24], [56, 'Bb4', 4], [60, 'G4', 4], [64, 'Ab4', 16], [80, 'C5', 12], [92, 'Eb5', 4], [96, 'D5', 28]];
const P2 = [[0, 'Eb5', 28], [28, 'D5', 4], [32, 'C5', 12], [44, 'Eb5', 20], [64, 'F5', 24], [88, 'Eb5', 4], [92, 'F5', 4], [96, 'G5', 30]];
const P3 = [[0, 'F5', 12], [12, 'Ab5', 20], [32, 'G5', 24], [56, 'F5', 4], [60, 'Eb5', 4], [64, 'Eb5', 14], [80, 'F5', 12], [92, 'D5', 4], [96, 'C5', 30]];
const P4 = [[0, 'Ab5', 14], [16, 'C6', 14], [32, 'Bb5', 8], [40, 'G5', 24], [64, 'C6', 12], [76, 'Bb5', 4], [80, 'D6', 12], [92, 'Bb5', 4], [96, 'C6', 31]];
const lead = (r0, ph, t, vol, how = {}) => ph.forEach(([r, s, len], i) => {
  if (SWEEP) {                                                                   // struck, one cell a note (another would start the sweep again), a row's gap after a long one
    const n = (how.below ? below(N(s), how.below) : N(s)) + (how.up || 0), a = r0 + r + (how.late || 0), last = i === ph.length - 1 || ph[i + 1][0] > r + len;
    put(a, t, n, how.echo ? ECHO : LEAD, vol); if (last) put(a + len, t, 97, 0, 1); else if (len >= 8) put(a + len - 1, t, 97, 0, 1);
    return;
  }
  const n = (how.below ? below(N(s), how.below) : N(s)) + (how.up || 0), a = r0 + r + (how.late || 0), tied = i > 0 && ph[i - 1][0] + ph[i - 1][2] === r;
  put(a, t, n, how.ay ? ECHO : tied ? LEADV : LEAD, vol);
  if (!how.ay) { const w = how.second ? 9 : 12, v = how.second ? 4 : 6; if (!tied && len > v + 2) put(a + v, t, n, LEADV, vol); if (len > w + 3) put(a + w, t, n, LEADW, vol); }
  if (i === ph.length - 1 || ph[i + 1][0] > r + len) put(a + len, t, 97, 0, 1);
});
const twin = (b, ph, o = {}) => {
  const r = b * 16;
  if (SWEEP) {                                                                   // SID 4: the lead's echo three rows late, or the octave over it, or the harmony
    const w = o.sweep || 'harm';
    lead(r, ph, S1, 15, { up: w === 'oct' ? -12 : 0 });
    if (w === 'echo') lead(r, ph, S4, 12, { late: 3, echo: 1 }); else lead(r, ph, S4, w === 'oct' ? 9 : 12, w === 'oct' ? {} : { below: 2 });
    return;
  }
  lead(r, ph, S1, 14, { up: o.up || 0 }); lead(r, ph, S4, 13, { below: o.below ?? 2, second: 1, up: o.up || 0 });
  lead(r, ph, A3A, 9, { ay: 1, late: 3 }); lead(r, ph, A2C, 8, { ay: 1, late: 6 }); if (!o.thin) lead(r, ph, A1B, 9, { ay: 1, up: -12 });
};
twin(16, P1, { below: 7, thin: 1, sweep: 'echo' }); twin(24, P2, { below: 2 });
twin(48, P3, { below: 2, sweep: 'echo' }); twin(56, P4, { below: 5, sweep: 'oct' }); twin(64, P2, { below: 5, sweep: 'echo' });
twin(88, P2, { below: 2 }); lead(96 * 16, [[0, 'Eb5', 28], [28, 'F5', 4], [32, 'G5', 60]], S1, 14); lead(96 * 16, [[0, 'C5', 28], [28, 'D5', 4], [32, 'Eb5', 60]], S4, 13, { second: 1 });
// the break: one of them alone, very wide
lead(32 * 16, [[0, 'C5', 60], [64, 'Ab4', 28], [92, 'Bb4', 4], [96, 'G4', 30]], S1, 13); lead(32 * 16, [[2, 'G4', 58], [66, 'F4', 26], [92, 'G4', 4], [96, 'D5', 28]], S4, 12, { second: 1 });
// ---- the guitar solo. The song's own runs, by bar and row
const web = JSON.parse(fs.readFileSync(path.join(here, 'ondes_song', 'ondes_web.json'), 'utf8'));
const run = (bar) => { const p = web.pads[(bar - 1) >> 2], c = p.channels.find((x) => x.id === 33), o = []; if (c) for (const [k, v] of Object.entries(c.steps)) { const r = +k - 1 - ((bar - 1) & 3) * 16; if (r >= 0 && r < 16) o.push([r, v.n - 11]); } return o.sort((a, b) => a[0] - b[0]); };
const g = (r, t, n, bend, v) => put(r, t, n, bend ? GTRB : GTR, v);
const solo = [];                                                                // [row, note, bent]
const sl = (b, l) => l.forEach(([r, s, x]) => solo.push([(72 + b) * 16 + r, typeof s === 'string' ? N(s) : s, !!x]));
const runs = (b, bar, up = 0) => sl(b, run(bar).map(([r, n], i, l) => [r, n + up, i > 0 && r % 4 === 1 && l[i - 1][0] === r - 1]));
sl(0, [[0, 'Bb4'], [2, 'C5', 1], [10, 'Bb4', 1], [12, 'G4', 1], [14, 'Bb4', 1]]); runs(1, 45, 12);
sl(2, [[0, 'C5'], [2, 'D5', 1], [3, 'Eb5', 1], [12, 'D5', 1], [14, 'C5', 1]]); sl(3, [[0, 'Eb5', 1], [6, 'F5', 1], [8, 'Eb5', 1], [10, 'C5'], [12, 'Bb4', 1], [14, 'Ab4', 1]]);
runs(4, 40, 0); sl(5, [[0, 'F5'], [3, 'G5', 1], [8, 'F5', 1], [10, 'Eb5', 1], [12, 'C5'], [14, 'D5', 1]]);
runs(6, 46, 12); sl(7, [[0, 'D5'], [2, 'F5'], [3, 'G5', 1]]);
// the second time two of them, and it climbs
runs(8, 21, 12); runs(9, 22, 12);
sl(10, [[0, 'Eb5'], [1, 'Eb5'], [2, 'Eb5'], [3, 'Eb5'], [4, 'F5'], [5, 'F5'], [6, 'F5'], [7, 'F5'], [8, 'G5'], [9, 'G5'], [10, 'G5'], [11, 'G5'], [12, 'Ab5'], [13, 'Ab5'], [14, 'Bb5'], [15, 'Bb5']]);
sl(11, [[0, 'Bb5'], [2, 'C6', 1], [14, 'Bb5', 1]]); sl(12, [[0, 'Ab5', 1], [4, 'G5', 1], [6, 'F5', 1], [8, 'Ab5', 1], [12, 'G5', 1], [14, 'F5', 1]]);
sl(13, [[0, 'C5'], [1, 'F5'], [2, 'Ab5'], [3, 'F5'], [4, 'C5'], [5, 'F5'], [6, 'Ab5'], [7, 'F5'], [8, 'D5'], [9, 'F5'], [10, 'Ab5'], [11, 'F5'], [12, 'D5'], [13, 'F5'], [14, 'Ab5'], [15, 'C6', 1]]);
sl(14, [[0, 'Bb5'], [2, 'D6', 1], [12, 'C6', 1], [14, 'Bb5', 1]]); sl(15, [[0, 'G5', 1], [12, 'G4', 1]]);
solo.sort((a, b) => a[0] - b[0]);
solo.forEach(([r, n, x], i) => { g(r, S6, n, x, 14); if (r < 80 * 16) { const f = solo.find((q) => q[0] === r + 3); g(r + 3, S5, n, x, 7); } else g(r, S5, below(n, 2), x, 11); });
put(88 * 16, S5, 97, 0, 1);
// under the solo the leads hold the chords, low
range(72, 88, (b, i) => { if (i % 2 === 0) { const c = root(b); [[S1, 0, 37], [S4, 7, 41]].forEach(([t, k, low]) => { const n = near(c + k, low); put(b * 16, t, n, LEADV, 8); put(b * 16 + 16, t, n, LEADW, 8); }); } });
[S1, S4].forEach((t) => { if (!note[88 * 16][t]) put(88 * 16, t, 97, 0, 1); });
// ---- the plucks: the song's figure (bar 12: D Eb D Bb D G D Eb) as steps from the chord
const FIG = [2, 3, 2, 0, 2, 5, 2, 3], pluckV = (b) => (b < 8 ? 6 + (b >> 1) : b < 16 ? 9 : b < 32 ? 6 : b < 40 ? 9 : b < 72 ? 7 : b < 88 ? 5 : b < 100 ? 8 : b < 102 ? 6 : 0);
range(0, 103, (b) => { const v = pluckV(b); if (!v) return; const base = near(7, 44); for (let r = 0; r < 16; r += 2) { const n = deg(base, FIG[(r / 2) % 8] + 3); put(b * 16 + r, A1A, n, PLUCK, v); if (r % 4 === 2 || b >= 40) put(b * 16 + r + 1, A1A, deg(near(root(b), 49), [1, 5, 8, 3][(r / 2) % 4]), PLUCK, v - 2); }
  for (let r = 0; r < 16; r++) { const q = note[b * 16 + r][A1A]; if (q && q !== 97) put(b * 16 + r + 3, A2A, q, PLUCK, (iv[b * 16 + r][A1A] & 15) - 2); } });
// the pads: the chord's third and fifth, the stabs, the shaker
let last = '';
range(0, 102, (b) => { const v = b < 4 ? 8 : b < 16 ? 7 : b < 32 ? 8 : b < 40 ? 10 : 7; if (harm[b] !== last || b % 8 === 0) { put(b * 16, A2B, deg(near(root(b), 37), 3), PAD, v); put(b * 16, A3B, deg(near(root(b), 37), 5), PAD, v); } last = harm[b]; });
[A2B, A3B].forEach((t, i) => { put(102 * 16, t, [N('Eb4'), N('G4')][i], PAD, 9); put(103 * 16 + 8, t, 97, 0, 1); });
range(16, 100, (b) => { if (b >= 32 && b < 40) return; const v = b < 40 ? 7 : 9; for (const r of b % 2 ? [3, 6, 10, 14] : [2, 6, 11, 14]) put(b * 16 + r, A3C, near(root(b), 49), STAB, v); });
range(6, 101, (b) => { const q = b < 8 ? 5 : b >= 32 && b < 36 ? 0 : b < 40 ? 8 : 9; if (q) for (let r = 0; r < 16; r++) put(b * 16 + r, A1C, 60, SHAKE, q - (r % 4 === 2 ? 0 : r & 1 ? 4 : 2)); });
// ---- the drums: a string a bar for the digidrums, one for the SID's kick
const D = { K: [1, 15], k: [0, 13], S: [3, 15], s: [2, 11], C: [5, 13], c: [6, 11], r: [4, 11], h: [7, 9], o: [8, 9], X: [9, 13], 1: [14, 13], 2: [13, 13], 3: [12, 13], 4: [11, 13], 5: [10, 14] };
const drums = (b, s, k = 'K...K...K...K...', dv = 0) => { [...s].forEach((c, r) => { if (D[c]) put(b * 16 + r, DG, 49, D[c][0], D[c][1] + dv); }); [...k].forEach((c, r) => { if (c === 'K') put(b * 16 + r, S3, 25, KICK, 14); }); };
const NO = '................', F4 = 'K...K...K...K...';
const G1 = 'K.o.C.o.K.o.C.oh', G2 = 'K.o.C.ohK.kkC.o.', G3 = 'K.ohC.o.k.K.C.oh', FILL = 'K.o.S.o.1.2.3.45', FILL2 = 'K.S.S.1122334455';
range(4, 8, (b, i) => drums(b, i < 2 ? '....r.......r...' : i === 3 ? '....r...1.2.3.45' : '....r..r....r.r.', NO));
range(8, 16, (b, i) => drums(b, i === 0 ? 'X...r.h...h.r.h.' : i === 7 ? FILL : i < 4 ? 'K.h.r.h.K.h.r.hh' : 'K.o.C.o.K.o.C.oh'));
range(16, 32, (b, i) => drums(b, i % 8 === 0 ? 'X...C.o.K.o.C.oh' : i % 8 === 7 ? (i > 8 ? FILL2 : FILL) : i % 4 === 3 ? G3 : i % 2 ? G2 : G1));
drums(32, 'X...............', 'K...............'); range(33, 36, (b, i) => drums(b, i === 2 ? '....r.......r.rr' : '....r.......r...', NO));
drums(36, 'K...S...K...S...', 'K.......K.......'); drums(37, 'K.S.S.S.K.S.S.S.', 'K...K...K...K...');
[38, 39].forEach((b, i) => { for (let r = 0; r < 16; r++) if (!(i && r > 11)) put(b * 16 + r, DG, 49 + i * 2 + (i ? r >> 2 : 0), 3, 7 + ((i * 16 + r) >> 2)); });
range(40, 56, (b, i) => drums(b, i % 8 === 0 ? 'X...C.o.K.o.C.oh' : i % 8 === 7 ? FILL2 : i % 2 ? G3 : G2, i % 4 === 3 ? 'K...K...K...K.K.' : F4));
range(56, 72, (b, i) => drums(b, i % 8 === 0 ? 'X...S.o.K.o.S.oh' : i % 8 === 7 ? FILL2 : i % 2 ? 'K.ohS.o.k.K.S.sh' : 'K.o.S.ohK.k.S.o.'));
// (the solo: rock, half as busy)
range(72, 88, (b, i) => drums(b, i % 8 === 0 ? 'X.h.S.h.K.K.S.h.' : i === 15 ? FILL2 : i % 8 === 7 ? FILL : i % 2 ? 'K.h.S.hkK.k.S.h.' : 'K.h.S.h.k.K.S.ho', i % 2 ? 'K......KK.K.....' : 'K.......K.K.....'));
range(88, 100, (b, i) => drums(b, i % 4 === 0 ? 'X...C.o.K.o.C.oh' : i % 4 === 3 ? FILL2 : i % 2 ? G3 : G2, i % 2 ? 'K...K...K...K.K.' : F4));
range(100, 102, (b, i) => drums(b, i ? 'K.o.C.o.1.2.3.45' : 'X...C.o.K.o.C.oh')); drums(102, 'X...............', 'K...............'); drums(103, 'K...............', 'K...............');
// the end: the two leads fall together
put(102 * 16, S1, N('G5'), LEADW, 14); put(102 * 16, S4, N('Eb5'), LEADW, 13); put(103 * 16, S1, N('C3'), LEADV, 14); put(103 * 16, S4, N('C2'), LEADV, 13);
put(100 * 16, S6, 97, 0, 1);
for (let t = 0; t < T; t++) put(103 * 16 + 12, t, 97, 0, 1);
if (SWEEP) for (const b of [56, 72]) if (note[b * 16 + 1][S4] === 97) note[b * 16 + 1][S4] = 0;     // (the echo's last note off fell in the next part's first note)
// ---- the balance: the AYs up against the DAC, the drums where they do not press the mix against its ceiling, the 303 under the leads
for (let q = 0; q < rows; q++) for (let t = 0; t < T; t++) {
  if (!note[q][t] || note[q][t] === 97) continue;
  const i = iv[q][t] >> 4, v = iv[q][t] & 15, b = q >> 4, under = (b >= 16 && b < 32) || (b >= 56 && b < 88);
  const w = t < 9 ? v + (i === SHAKE ? 1 : 3) : t === DG ? Math.round(v * 0.72) : t === S3 ? v - 2 : (t === S2 && under) ? Math.round(v * 0.88) : v;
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
fs.writeFileSync(path.join(outDir, SWEEP ? 'ONDESSR2.CYS' : 'ONDESSRX.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
const per = Array.from({ length: T }, (_, t) => note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
console.log((SWEEP ? 'ONDESSR2' : 'ONDESSRX') + '.CYS: ' + BARS + ' bars, ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (rows * SPEED / 50 / 60).toFixed(2) + ' minutes; notes a track ' + per.join(' '));
if (process.argv.includes('--solo')) for (const b of [40, 45, 46, 21, 22]) console.log(b, JSON.stringify(run(b)));
