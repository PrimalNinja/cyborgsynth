// make_alien.mjs - writes ALIENHRT.CYS: Alien Heartache for ZXN+, all 16 tracks. With --voice the singer's own voice is on DIGI too, and ALIENHRT.KIT is written with it.
// The vocal and backing melodies, the bass, the synth and the strings are the song's own (tools/alien/notes.json: seconds, from its MIDI stems), on its 85 bpm grid,
// 91 bars. Made here, on its chords: the 303s, the power chords, the guitar solo, the arpeggios and the drums. The clips are cut from the vocal stem.
//   SID 1 the lead vocal's line   2 the bass, the 303   3 SID drums   4 the backing vocals, the lead's echo   5 strings, second guitar   6 strings, power chords, the solo, 303
//   DIGI the drums, and the voice   AY1 A arpeggio, AY2 A its echo   AY1 C shaker   the other AYs the synth part
//   node tools/make_alien.mjs [folder]      (default build)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const VOICE = process.argv.includes('--voice'); if (VOICE) process.argv.splice(process.argv.indexOf('--voice'), 1);      // the singer's own voice, and the kit it needs
const outDir = process.argv[2] || path.join(here, '..', 'build');
const T = 16, ROWS = 32, SPEED = 9, TITLE = 'ALIEN HEARTACHE', BARS = 92, rows = BARS * 16;       // 9 frames a row: 83 bpm (the song: 85)
const A1A = 0, A1B = 1, A1C = 2, A2A = 3, A2B = 4, A2C = 5, A3A = 6, A3B = 7, A3C = 8, S1 = 9, S2 = 10, S3 = 11, S4 = 12, S5 = 13, S6 = 14, DG = 15;
const ACUP = 0, ACUPS = 1, BASS = 2, LEAD = 3, ECHO = 4, CHUG = 5, GTR = 6, GTRB = 7, PAD = 8, KICK = 9, SNARE = 10, HAT = 11, PLUCK = 12, SOFT = 13, SHAKE = 14, SCREAM = 15;
// ---- the instruments:  wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const INS = [
  [3, 0, 8, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // 303, opening over the bars
  [3, 0, 8, 15, 2,   0, 9, 0, 0,   0, 0, 0,   8, 0, 0, 40],    //   sliding
  [2, 0, 8, 12, 5,   8, 8, 0, 0,   0, 0, 0,   8, 0, 0, 19],    // the rubber bass
  [1, 0, 9, 12, 8,   3, 14, 3, 8,  0, 0, 0,   8, 0, 0, 43],    // the lead: a pulse, its width sweeping
  [1, 0, 4, 3, 9,    3, 13, 2, 8,  0, 0, 0,   8, 0, 0, 0],     //   its echo
  [2, 0, 7, 8, 4,    8, 8, 0, 0,   7, 12, 0,  8, 0, 0, 0],     // power chord
  [3, 0, 10, 15, 5,  9, 8, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // guitar
  [3, 0, 10, 15, 6,  9, 8, 6, 7,   0, 0, 0,   8, 0, 0, 40],    //   bent
  [2, 6, 9, 11, 9,   8, 8, 2, 6,   0, 0, 0,   8, 0, 0, 0],     // strings
  [0, 0, 0, 15, 5,   8, 8, 0, 0,   0, 0, 1,   8, 0, 0, 0],
  [0, 0, 0, 15, 6,   8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],
  [0, 0, 0, 15, 3,   8, 8, 0, 0,   0, 0, 3,   8, 0, 0, 0],
  [1, 0, 6, 0, 5,    6, 9, 0, 0,   0, 0, 0,   8, 0, 0, 0],     // plucks, the arpeggio
  [1, 3, 9, 9, 7,    6, 10, 2, 6,  0, 0, 0,   8, 0, 0, 0],     // the synth's long notes
  [8, 0, 3, 0, 2,    8, 8, 0, 0,   0, 0, 2,   8, 0, 0, 0],     // shaker
  [2, 0, 10, 14, 8,  8, 8, 12, 9,  0, 0, 0,   8, 0, 0, 34],    // scream and dive
];
// ---- the harmony: a chord a half bar (8 rows), bars from 1
const H = `G#m G#m,G#m G#m,C#m C#m,F# F#,B B,E E,C#m C#m,G#m G#m,D# D#,G#m G#m,C#m C#m,F# F#,B B,E E,C#m C#m,D# D#,D# D#,G#m G#m,C#m C#m,F# F#,B D#,G#m G#m,C#m C#m,F# F#,B B,D# D#,
C#m C#m,F# F#,B B,E E,C#m C#m,D# D#,D# D#,D# D#,G#m G#m,C#m C#m,F# F#,B B,E E,C#m C#m,D# D#,D# D#,G#m G#m,C#m C#m,F# F#,B B,E E,C#m C#m,D# G#m,G#m D#,C#m C#m,C#m C#m,C#m C#m,C#m C#m,C#m C#m,C#m C#m,C#m C#m,C#m C#m,
C#m G#m,G#m C#m,C#m F#,F# B,B E,E C#m,C#m D#,D# D#,G#m G#m,G#m C#m,C#m F#,F# B,B E,E C#m,C#m D#,D# D#,G#m C#m,C#m C#m,C#m C#m,C#m C#m,C#m G#m,G#m C#m,C#m F#,F# B,B E,E C#m,C#m D#,D# D#,D# G#,G# G#,G# G#,G# G#,D# G#m,G#m G#m`
  .replace(/\n/g, '').split(',').flatMap((b) => b.split(' '));
if (H.length !== BARS * 2) throw new Error('chords: ' + H.length / 2);
const PCS = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const hAt = (r) => H[Math.min(H.length - 1, Math.max(0, r >> 3))], rootAt = (r) => PCS[hAt(r).replace('m', '')], minor = (r) => hAt(r).endsWith('m');
const SCALE = [1, 3, 4, 6, 8, 10, 11];                                          // G sharp minor
const scAt = (r) => (hAt(r) === 'D#' ? [1, 3, 4, 7, 8, 10, 11] : hAt(r) === 'G#' ? [0, 1, 3, 6, 8, 10, 11] : SCALE);      // D# and the last G# are major
const near = (pc, low) => { let n = pc + 1; while (n < low) n += 12; return n; };
const deg = (r, low, d) => { let n = near(rootAt(r), low); const s = scAt(r); for (let k = d - 1; k > 0;) { n++; if (s.includes((n + 11) % 12)) k--; } return n; };
const triad = (r, low, k) => { const t = [0, minor(r) ? 3 : 4, 7], o = Math.floor(k / 3); return near(rootAt(r), low) + t[k - o * 3] + 12 * o; };
// ---- the cells
const note = Array.from({ length: rows }, () => new Uint8Array(T)), iv = Array.from({ length: rows }, () => new Uint8Array(T).fill(15));
const put = (r, t, n, ins, vol) => { if (r < 0 || r >= rows || vol <= 0) return; if (n !== 97 && (n < 1 || n > 96)) throw new Error('note ' + n + ' row ' + r); note[r][t] = n; iv[r][t] = n === 97 ? 15 : ins * 16 + Math.max(1, Math.min(15, Math.round(vol))); };
const off = (r, t) => { if (r >= 0 && r < rows && !note[r][t]) put(r, t, 97, 0, 1); };
const span = (a, e, f) => { for (let b = a; b <= e; b++) f(b, b - a, (b - 1) * 16); };      // bars a to e, from 1
// ---- the song's notes on the grid
const src = JSON.parse(fs.readFileSync(path.join(here, 'alien', 'notes.json'), 'utf8')), P = 0.17647, OFS = 0.0505;
const part = (k) => src[k].map(([s, e, n, v]) => { const r = Math.round((s + OFS) / P); return { r, len: Math.max(1, Math.round((e + OFS) / P) - r), d: e - s, n: n - 11, v }; }).filter((x) => x.r >= 0 && x.r < rows);
// one line of them: the longest where two fall together
const mono = (l) => { const m = new Map(); for (const x of l) { const y = m.get(x.r); if (!y || x.d > y.d) m.set(x.r, x); } return [...m.values()].sort((a, b) => a.r - b.r).map((x, i, a) => ({ ...x, len: Math.min(x.len, i + 1 < a.length ? a[i + 1].r - x.r : 99) })); };
const vox = mono(part('Vocals')), back = mono(part('Backing Vocals')), bass = mono(part('Bass'));
// ---- the voice (DIGI, instruments 8-12 of the kit): at the rows it was sung, whole lines or whole words, each one sung to its end. The drums on DIGI wait; SID 3's go on
const CLIP = { sky: [8, 17], skies: [9, 12], cry: [10, 19], cry2: [11, 12], beep: [12, 4] }, busy = new Uint8Array(rows);
const say = (r, c, vol = 15) => { if (!VOICE) return; const len = CLIP[c][1]; put(r, DG, 49, CLIP[c][0], vol); for (let k = r; k < Math.min(rows, r + len); k++) { if (busy[k]) throw new Error('the voice is cut at row ' + k); busy[k] = 1; } };
const beeps = (r, vol) => { say(r, 'beep', vol); say(r + 4, 'beep', vol); };
say(418, 'sky'); say(513, 'cry'); say(970, 'sky'); say(1065, 'cry'); say(1274, 'sky'); say(1369, 'cry');
say(33 * 16 + 8, 'skies'); beeps(41 * 16 + 8, 13); span(52, 58, (b, i, r) => beeps(r + (i % 2 ? 8 : 0), 11 + (i >> 1)));
say(58 * 16 + 12, 'cry2'); say(68 * 16, 'skies'); say(71 * 16 + 8, 'cry2'); span(88, 90, (b, i, r) => beeps(r + 8, 12 - i)); say(90 * 16 + 8, 'skies', 10);
// ---- the lead line: the singer's own, on the sweeping pulse, lower in level where the voice itself is heard
const LV = (r) => (busy[r] && note.slice(Math.max(0, r - 18), r + 1).some((q) => q[DG]) ? 9 : 14);
vox.forEach((x, i) => { put(x.r, S1, x.n, LEAD, LV(x.r)); const nx = vox[i + 1]; if (!nx || nx.r > x.r + x.len) off(x.r + x.len, S1); });
// the verse again, for the first instrumental: the same chords, 25 bars on
vox.filter((x) => x.r >= 144 && x.r < 272).forEach((x) => { put(x.r + 400, S1, x.n + 12 > 72 ? x.n : x.n + 12, LEAD, 14); off(x.r + 400 + x.len, S1); });
// SID 4: the backing vocals; where there are none, the lead three rows late
back.forEach((x) => { put(x.r, S4, x.n, LEAD, 10); off(x.r + x.len, S4); });
const backAt = new Uint8Array(rows); back.forEach((x) => { for (let k = Math.max(0, x.r - 2); k < Math.min(rows, x.r + x.len + 3); k++) backAt[k] = 1; });
for (let r = rows - 4; r >= 0; r--) if (note[r][S1] && note[r][S1] !== 97 && !backAt[r + 3] && !note[r + 3][S4]) put(r + 3, S4, note[r][S1], ECHO, (iv[r][S1] & 15) - 3);
// ---- the bass: the song's in the verses; the 303 on its chords from the instrumentals to the end
const ACID = { a: '1! 1 8~ 1 . 1 7! 8~', b: '1! . 1 8! 1 5~ 8! 7~', c: '1! 8~ 1 10! 8~ 1 7 8~', l: '1! _ _ 8 _ 7~ _ .' };
const acid = (r0, pat, t, oct, v, late = 0) => ACID[pat].split(' ').forEach((k, i) => { const r = r0 + i + late; if (k === '_') return; if (k === '.') return put(r, t, 97, 0, 1); put(r, t, deg(r0, 21, parseInt(k, 10)) + 12 * oct, k.endsWith('~') ? ACUPS : ACUP, k.endsWith('!') ? v : v * 0.7); });
const halves = (a, e, f) => span(a, e, (b, i, r) => { f(r, i * 2); f(r + 8, i * 2 + 1); });
bass.forEach((x) => { const b = (x.r >> 4) + 1; if (b >= 10 && b <= 33 || b >= 43 && b <= 50) { put(x.r, S2, x.n < 20 ? x.n + 12 : x.n, BASS, 14); if (x.len > 2) off(x.r + x.len, S2); } });
span(5, 8, (b, i, r) => { put(r, S2, near(rootAt(r), 21), BASS, 8 + i); off(r + 14, S2); });
halves(18, 21, (r, i) => acid(r, i % 2 ? 'b' : 'a', S2, 0, 12)); halves(34, 42, (r, i) => acid(r, 'abcb'[i % 4], S2, 0, 14));
halves(51, 58, (r, i) => acid(r, i < 8 ? 'l' : 'ab'[i % 2], S2, 0, 8 + (i >> 2))); halves(59, 73, (r, i) => acid(r, 'abac'[i % 4], S2, 0, 13));
halves(74, 78, (r, i) => acid(r, 'l', S2, 0, 11)); halves(79, 90, (r, i) => acid(r, 'abcb'[i % 4], S2, 0, 13 - (i > 18 ? 3 : 0))); put(90 * 16, S2, near(3, 21), BASS, 12); put(90 * 16 + 8, S2, near(8, 21), BASS, 13); off(91 * 16 + 12, S2);
// ---- SIDs 5 and 6
const two = (r, len, v, lo = 40) => { put(r, S5, triad(r, lo, 1), PAD, v); put(r, S6, triad(r, lo, 2), PAD, v); if (len) { off(r + len, S5); off(r + len, S6); } };
const str = part('Strings'), top = new Map(); str.forEach((x) => { (top.get(x.r) || top.set(x.r, []).get(x.r)).push(x); });       // the intro: the song's strings, their two upper lines
top.forEach((l, r) => { l.sort((a, b) => b.n - a.n); if (l[0]) { put(r, S5, l[0].n, PAD, 11); off(r + l[0].len, S5); } if (l[1]) { put(r, S6, l[1].n, PAD, 10); off(r + l[1].len, S6); } });
let was = ''; const pads = (a, e, v) => halves(a, e, (r) => { if (hAt(r) !== was || r % 32 === 0) two(r, 0, v); was = hAt(r); });
pads(9, 17, 7); pads(22, 24, 8); pads(43, 50, 8); pads(74, 78, 9);
const RIFF = ['1! . 1 1! . 1 8! .', '1! . 1 7! . 8! 5 .'];
const riff = (r0, i, v) => RIFF[i % 2].split(' ').forEach((k, j) => { const r = r0 + j; if (k === '.') { if (j) { off(r, S6); off(r, S5); } return; } const n = deg(r0, 28, parseInt(k, 10)), w = k.endsWith('!') ? v : v - 4; put(r, S6, n, CHUG, w); put(r, S5, n - (n > 24 ? 12 : 0), GTR, w - 2); });
halves(25, 33, (r, i) => riff(r, i, 12)); halves(60, 66, (r, i) => riff(r, i, 14)); halves(80, 86, (r, i) => riff(r, i, 13));
halves(34, 42, (r, i) => { acid(r, 'cbca'[i % 4], S6, 1, 11); acid(r, 'abcb'[i % 4], S5, 1, 7, 3); }); off(42 * 16 + 3, S5);
// the beep bops answered by the machine
span(51, 58, (b, i, r) => { for (const k of i % 2 ? [0, 2, 4, 6] : [8, 10, 12, 14]) { put(r + k, S6, near(rootAt(r + k), 57) + (k % 4 ? 7 : 0), LEAD, 9 + (i >> 2)); off(r + k + 1, S6); } if (i % 2 === 0) put(r, S5, near(rootAt(r), 37), PAD, 8); });
// the build into the last chorus, and into the drop
for (let k = 0; k < 8; k++) put(58 * 16 + k * 2, S5, near(8, 33) + [0, 3, 7, 12, 15, 19, 24, 27][k], SCREAM, 7 + k); off(59 * 16, S5);
// the solo: bars 68-73, on the half bars' chords, a run or a bend
const solo = (r0, i) => {
  const g = (k, n, b, v = 15) => { put(r0 + k, S6, n, b ? GTRB : GTR, v); put(r0 + k, S5, near(rootAt(r0), 25) + [7, 12][i % 2] + (n - near(rootAt(r0), 25) > 24 ? 12 : 0), b ? GTRB : GTR, 7); };
  const t = (k) => triad(r0, 40, k);
  if (i % 4 === 0) { g(0, t(3) - 2, 0); g(1, t(3), 1); g(5, t(4), 1); g(6, t(3), 1); g(7, t(2), 1); }
  else if (i % 4 === 1) [3, 5, 4, 3, 2, 4, 3, 2].forEach((x, k) => g(k, t(x), k % 2));
  else if (i % 4 === 2) [0, 1, 2, 3, 4, 5, 6, 5].forEach((x, k) => g(k, t(x), k % 4 !== 0));
  else { g(0, t(5), 0); g(1, t(6), 1); g(6, t(5), 1); g(7, t(4), 1); }
};
halves(68, 73, (r, i) => { if (r >= 67 * 16 + 0) solo(r, i); }); put(73 * 16 - 4, S6, near(3, 57), GTR, 15); put(73 * 16 - 2, S6, near(3, 17), SCREAM, 14); off(73 * 16 + 5, S6);
halves(68, 73, (r) => { put(r, S1, triad(r, 45, 0), LEAD, 9); put(r, S4, triad(r, 45, 2), LEAD, 8); }); off(73 * 16, S1); off(73 * 16, S4);
halves(87, 90, (r, i) => { if (i % 2 === 0) two(r, 0, 10); }); put(90 * 16, S6, near(3, 28), CHUG, 13); put(90 * 16 + 8, S6, near(8, 28), CHUG, 14); put(90 * 16 + 8, S5, near(8, 45), GTRB, 12); put(91 * 16, S5, near(8, 9), SCREAM, 12); off(91 * 16 + 12, S5); off(91 * 16 + 8, S6);
// ---- the synth part on the AYs left: six voices, the outer notes first, a voice taken from the note with least left
const pool = [A2B, A3B, A2C, A3C, A1B, A3A], held = pool.map(() => ({ end: 0, at: -9 })), syn = part('Synth'), by = new Map(); syn.forEach((x) => { (by.get(x.r) || by.set(x.r, new Map()).get(x.r)).set(x.n, x); });
let lost = 0, kept = 0;
[...by.keys()].sort((a, b) => a - b).forEach((r) => {
  const l = [...by.get(r).values()].sort((a, b) => b.n - a.n); if (l.length > 2) l.splice(1, 0, l.pop());
  l.forEach((x) => {
    let k = held.findIndex((h) => h.end <= r); if (k < 0) { k = held.reduce((m, h, i) => (h.at < r && (m < 0 || h.end < held[m].end) ? i : m), -1); if (k < 0) { lost++; return; } }
    let n = x.n; while (n > 84) n -= 12; while (n < 10) n += 12;
    put(r, pool[k], n, x.len >= 3 ? SOFT : PLUCK, x.len >= 3 ? 7 : 9); held[k] = { end: r + x.len, at: r }; kept++;
  });
});
pool.forEach((t) => { let e = -1; for (let r = 0; r < rows; r++) { const x = note[r][t] && note[r][t] !== 97 ? [...(by.get(r)?.values() || [])].find((q) => (q.n - note[r][t]) % 12 === 0) : null; if (x) e = r + x.len; else if (r === e) off(r, t); } });
// where the song's synth rests, they hold the chord, soft
halves(10, 90, (r) => { let q = 0; for (let k = r - 4; k < r + 8; k++) for (const t of pool) if (k >= 0 && note[k][t] && note[k][t] !== 97) q++; if (q === 0) { put(r, A2B, triad(r, 37, 1), SOFT, 6); put(r, A3B, triad(r, 37, 2), SOFT, 6); off(r + 7, A2B); off(r + 7, A3B); } });
// ---- the arpeggio and its echo, the shaker
const lift = (b) => (b <= 8 ? 4 : b <= 17 ? 6 : b <= 24 ? 7 : b <= 33 ? 8 : b <= 42 ? 9 : b <= 50 ? 6 : b <= 58 ? 7 : b <= 73 ? 9 : b <= 78 ? 6 : b <= 86 ? 9 : 7);
span(3, 90, (b, i, r0) => { for (let k = 0; k < 16; k++) { if (b <= 17 && k & 1) continue; const r = r0 + k, n = triad(r, 45, b <= 17 ? [0, 1, 2, 3, 4, 3, 2, 1][(k >> 1) % 8] : [0, 2, 3, 4, 3, 2, 1, 2][k % 8]), v = lift(b) - (k & 1 ? 2 : 0); put(r, A1A, n, PLUCK, v); put(r + 3, A2A, n, PLUCK, v - 2); } });
span(10, 90, (b, i, r) => { if (b >= 74 && b <= 75) return; for (let k = 0; k < 16; k++) if (b > 17 || k % 2 === 0) put(r + k, A1C, 60, SHAKE, (b <= 17 ? 5 : 8) - (k % 4 === 2 ? 0 : k & 1 ? 3 : 2)); });
// ---- the drums. DIGI: the kit's 0 kick 1 snare 2 clap 3 open hat 4 crash 5 closed hat 6 and 7 toms. SID 3 under it all
const D = { K: [0, 14], k: [0, 10], S: [1, 14], s: [1, 8], C: [2, 13], o: [3, 9], X: [4, 13], h: [5, 9], 1: [6, 13, 6], 2: [6, 13, 0], 3: [7, 13, 2], 4: [7, 14, -3] };
const digi = (r0, s) => [...s].forEach((c, k) => { const r = r0 + k; if (D[c] && !busy[r] && !note[r][DG]) put(r, DG, 49 + (D[c][2] || 0), D[c][0], D[c][1]); });
const sidk = (r0, s, v) => [...s].forEach((c, k) => { const q = { K: [KICK, 25, v], S: [SNARE, 40, v - 1], s: [SNARE, 40, v - 6], h: [HAT, 60, v - 5] }[c]; if (q) put(r0 + k, S3, q[1], q[0], q[2]); });
const V = ['K.h.S.h.K.k.S.h.', 'K.h.S.hk..K.S.ho'], C1 = ['K.hkS.hsK.kkS.oh', 'K.okS.hs.kK.S.oC'], M = ['KkhsS.kshKk.SsoS', 'K.KkSshsKkKsS.CC'], F = 'K.S.K.SsS1S12234', F2 = 'KsSsKsSsSSSS1234';
const beat = (a, e, set, sk, v, fill = F) => span(a, e, (b, i, r) => { const s = b === e || i % 8 === 7 ? fill : set[i % set.length]; digi(r, i % 8 === 0 ? 'X' + s.slice(1) : s); sidk(r, sk[i % sk.length], v); });
beat(10, 17, V, ['K...S...K.K.S...'], 11); beat(18, 21, C1, ['K.hhS.hhK.hhS.hh'], 12); beat(22, 25, V, ['K...S...K.K.S...'], 12, F2);
beat(26, 33, C1, ['K.hhS.hsK.hhS.hh'], 14); beat(34, 42, M, ['K.hhS.hsK.KhS.hs'], 14, F2); beat(43, 50, V, ['K.h.S.h.K.K.S.h.'], 12);
span(51, 58, (b, i, r) => { digi(r, i < 4 ? 'K.......C.......' : 'K...S...K...S.o.'); sidk(r, i < 4 ? 'K.......K.......' : 'K...S...K.K.S.hh', 12 + (i >> 2)); });
for (let k = 0; k < 16; k++) { if (!busy[58 * 16 + k]) put(58 * 16 + k, DG, 46 + (k >> 1), 1, 6 + (k >> 1)); put(58 * 16 + k, S3, 40, SNARE, 5 + (k >> 1)); }
beat(60, 67, C1.concat(M[0]), ['K.hhS.hsK.KhS.hs'], 14, F2); beat(68, 73, M, ['K.KhS.hsKKhhS.Ks'], 14, F2);
span(74, 78, (b, i, r) => { digi(r, ['X...............', 'K.......C.......', 'K...S...K...S...', 'K.k.S...K.k.S.o.', 'K.S.K.SsSSSS1234'][i]); sidk(r, i < 2 ? 'K.......S.......' : 'K...S...K...S...', 12); });
beat(79, 86, C1.concat(M[0]), ['K.hhS.hsK.KhS.hs'], 14, F2); beat(87, 90, V, ['K...S...K.K.S...'], 12); digi(90 * 16, 'K...S...X.......'); sidk(90 * 16, 'K...S...K.......', 13);
for (let t = 0; t < T; t++) if (t !== DG) off(rows - 3, t);
// ---- the balance (as make_ondesrx.mjs)
const sung = new Uint8Array(rows); for (let q = 0; q < rows; q++) { const i = iv[q][DG] >> 4, n = { 8: 17, 10: 19 }[i]; if (note[q][DG] && note[q][DG] !== 97 && n) for (let k = q; k < Math.min(rows, q + n) && (k === q || !note[k][DG] || note[k][DG] === 97); k++) sung[k] = 1; }
for (let q = 0; q < rows; q++) for (let t = 0; t < T; t++) {
  if (!note[q][t] || note[q][t] === 97) continue;
  const i = iv[q][t] >> 4, v = iv[q][t] & 15; let w = t < 9 ? v + (i === SHAKE ? 1 : 3) : t === DG && i < 8 ? v * 0.72 : t === S3 ? v - 2 : v;
  if (sung[q] && t !== DG) w = t < 9 ? w - 3 : t === S1 ? 5 : t === S4 ? w * 0.45 : t === S2 ? w * 0.7 : t === S3 ? w * 0.65 : w * 0.5;      // the voice is singing a line: all of them step back
  iv[q][t] = i * 16 + Math.max(1, Math.min(15, Math.round(w)));
}
// without the voice the song plays the built in kit: the same drums at their places in it
const BUILTIN = [1, 3, 5, 8, 9, 7, 14, 11];
if (!VOICE) for (let q = 0; q < rows; q++) if (note[q][DG] && note[q][DG] !== 97) iv[q][DG] = BUILTIN[iv[q][DG] >> 4] * 16 + (iv[q][DG] & 15);
// ---- the files
const uniq = [], order = [];
for (let p = 0; p < rows / ROWS; p++) {
  const n = Buffer.alloc(ROWS * T), x = Buffer.alloc(ROWS * T);
  for (let r = 0; r < ROWS; r++) for (let t = 0; t < T; t++) { n[r * T + t] = note[p * ROWS + r][t]; x[r * T + t] = iv[p * ROWS + r][t]; }
  const c = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(c)); if (k < 0) { k = uniq.length; uniq.push(c); } order.push(k);
}
const h = Buffer.alloc(32), o = Buffer.alloc(64), ib = Buffer.alloc(256), m = Buffer.alloc(16);
h.write('CYSY'); h[4] = 3; h[5] = order.length; h[6] = SPEED; h[7] = TITLE.length; h.write(TITLE, 8, 'latin1');
order.forEach((p, k) => { o[k] = p; }); INS.forEach((q, k) => q.forEach((v, f) => { ib[k * 16 + f] = v; })); m[0] = uniq.length; m[1] = T;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'ALIENHRT.CYS'), Buffer.concat([h, o, ib, m, ...uniq]));
const per = Array.from({ length: T }, (_, t) => note.reduce((a, r) => a + (r[t] && r[t] !== 97 ? 1 : 0), 0));
console.log('ALIENHRT.CYS: ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + (rows * SPEED / 50 / 60).toFixed(2) + ' minutes; synth notes kept ' + kept + ' of ' + (kept + lost) + '; notes a track ' + per.join(' '));
if (VOICE && fs.existsSync(path.join(outDir, 'EMBKIT0.BIN'))) execFileSync('node', [path.join(here, 'make_kit.mjs'), path.join(here, 'alien'), path.join(outDir, 'ALIENHRT.KIT')]);
