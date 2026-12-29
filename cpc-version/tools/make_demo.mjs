// make_demo.mjs - writes the demo tune, NEONRAIN.CYS, as a song file (build/NEONRAIN.CYS), loaded by Main at start-up.
// The tune is described here as music: chords, a lead motif and its variations, a bass, drums, arpeggios.
// usage: node tools/make_demo.mjs [out.cys]   (build.mjs runs it and puts the file on the disc)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const songCls = path.join(here, '..', 'src', 'Song.cls');

const ROWS = 32, NTRK = 12;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// note number: 1 = C-0, so A-3 = 46
function N(name) {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) throw new Error('note ' + name);
  return 12 * Number(m[3]) + PC[m[1]] + (m[2] ? 1 : 0) + 1;
}
const OFF = 97;

// tracks
const T = { L: 0, H: 1, E: 2, ARP: 3, STB: 4, KICK: 6, HAT: 7, SNR: 8, BASS: 9, PAD: 10, PLK: 11 };
// instruments (Song.Defaults)
const I = { LEAD: 0, BASS: 1, PLUCK: 2, HAT: 3, KICK: 4, TRI: 5, ARPm: 6, ARPM: 7, PAD: 8, SNARE: 9 };

// the chords: bass root, arp root, pad note (the third), stab note (the fifth), quality
const CH = {
  Am: { bass: N('A2'), arp: N('A3'), pad: N('C5'), fifth: N('E5'), ins: I.ARPm },
  F:  { bass: N('F2'), arp: N('F3'), pad: N('A4'), fifth: N('C5'), ins: I.ARPM },
  C:  { bass: N('C3'), arp: N('C4'), pad: N('E5'), fifth: N('G5'), ins: I.ARPM },
  G:  { bass: N('G2'), arp: N('G3'), pad: N('B4'), fifth: N('D5'), ins: I.ARPM },
  Dm: { bass: N('D3'), arp: N('D4'), pad: N('F4'), fifth: N('A4'), ins: I.ARPm },
  E:  { bass: N('E3'), arp: N('E4'), pad: N('G#4'), fifth: N('B4'), ins: I.ARPM },
};

// ---- the melodies, a bar (16 rows) of [note, rows] each; 'R' is a rest (note off)
const bar = (...x) => x.map(([n, r]) => [n === 'R' ? OFF : N(n), r]);
const VA = [  // verse: Am F C G
  bar(['A4', 4], ['C5', 2], ['E5', 2], ['D5', 4], ['C5', 2], ['R', 2]),
  bar(['A4', 4], ['C5', 2], ['F5', 2], ['E5', 4], ['D5', 2], ['R', 2]),
  bar(['E5', 4], ['G5', 2], ['E5', 2], ['D5', 4], ['C5', 2], ['R', 2]),
  bar(['D5', 4], ['B4', 2], ['G4', 2], ['A4', 4], ['B4', 4]),
];
const VB = [  // the verse again, higher and syncopated (the answer)
  bar(['E5', 2], ['E5', 2], ['A5', 4], ['G5', 2], ['E5', 2], ['D5', 2], ['C5', 2]),
  bar(['F5', 2], ['F5', 2], ['A5', 4], ['G5', 2], ['F5', 2], ['E5', 2], ['C5', 2]),
  bar(['G5', 2], ['G5', 2], ['C6', 4], ['B5', 2], ['G5', 2], ['E5', 2], ['D5', 2]),
  bar(['D5', 4], ['G5', 4], ['F5', 2], ['D5', 2], ['B4', 4]),
];
const CF = bar(['A5', 2], ['A5', 2], ['C6', 4], ['A5', 2], ['F5', 2], ['A5', 4]);          // the hook, on F
const CC = bar(['G5', 2], ['G5', 2], ['E6', 4], ['D6', 2], ['C6', 2], ['G5', 4]);          // on C
const CG = bar(['B5', 2], ['B5', 2], ['D6', 4], ['B5', 2], ['G5', 2], ['B5', 4]);          // on G
const CA1 = bar(['C6', 4], ['B5', 2], ['A5', 2], ['E5', 6], ['R', 2]);                     // on Am, the first time: open
const CA2 = bar(['A5', 2], ['C6', 2], ['E6', 4], ['D6', 2], ['C6', 2], ['A5', 4]);         // the second time: closed
const BRa = [bar(['F5', 8], ['A5', 8]), bar(['G#5', 8], ['B5', 8])];                       // the break, Dm E
const BRb = [bar(['F5', 4], ['A5', 4], ['D6', 8]), bar(['G#5', 4], ['B5', 4], ['E6', 8])];
const INTRO_LEAD = bar(['D5', 4], ['G5', 4], ['B5', 4], ['D6', 4]);                         // G: rises through the chord
const OUTRO = [bar(['E5', 4], ['C5', 4], ['A4', 8]), bar(['A4', 12], ['R', 4])];

// ---- the pattern model: cells[p][row][track] = [note, ins, vol]
const cells = [];
function pat(p) { if (!cells[p]) cells[p] = Array.from({ length: ROWS }, () => Array(NTRK).fill(null)); return cells[p]; }
function put(p, r, t, n, i, v) { if (r >= 0 && r < ROWS) pat(p)[r][t] = [n, i, v]; }
function wipe(p, t) { for (let r = 0; r < ROWS; r++) pat(p)[r][t] = null; }
function copy(dst, src) { cells[dst] = cells[src].map(row => row.map(c => (c ? c.slice() : null))); }

function lead(p, bars, v, t = T.L, i = I.LEAD) {      // bars: two bars of [note, rows]
  bars.forEach((b, k) => { let r = k * 16; for (const [n, len] of b) { put(p, r, t, n, i, v); r += len; } });
}
const SCALE = [0, 2, 4, 5, 7, 9, 11];                 // C major / A minor, as pitch classes
function third_below(n) {                              // two scale steps down
  const pc = (n - 1) % 12, oct = Math.floor((n - 1) / 12);
  const k = SCALE.indexOf(pc);
  if (k < 0) return n - 3;
  const k2 = k - 2;
  return k2 >= 0 ? 12 * oct + SCALE[k2] + 1 : 12 * (oct - 1) + SCALE[k2 + 7] + 1;
}
function harmony(p, v) {
  for (let r = 0; r < ROWS; r++) { const c = pat(p)[r][T.L]; if (c) put(p, r, T.H, c[0] === OFF ? OFF : third_below(c[0]), I.LEAD, v); }
}
function echo(p, delay, v) {                           // fake reverb: the lead again, later and quieter
  for (let r = 0; r < ROWS - delay; r++) { const c = pat(p)[r][T.L]; if (c) put(p, r + delay, T.E, c[0], I.LEAD, v); }
}
function arps(p, chords, rows, v) {
  chords.forEach((c, k) => { for (const r of rows) put(p, k * 16 + r, T.ARP, CH[c].arp, CH[c].ins, v); });
}
function pad(p, chords, v) { chords.forEach((c, k) => put(p, k * 16, T.PAD, CH[c].pad, I.PAD, v)); }
function stabs(p, chords, rows, v, t, i) { chords.forEach((c, k) => { for (const r of rows) put(p, k * 16 + r, t, CH[c].fifth, i, v); }); }
function bass(p, chords, offs, v) {                    // offs: {row: semitones above the root}
  chords.forEach((c, k) => { for (const [r, o] of Object.entries(offs)) put(p, k * 16 + Number(r), T.BASS, CH[c].bass + o, I.BASS, v); });
}
function bassHold(p, chords, v) { chords.forEach((c, k) => put(p, k * 16, T.BASS, CH[c].bass, I.BASS, v)); }
const rowsEvery = (step, from = 0, to = ROWS) => { const a = []; for (let r = from; r < to; r += step) a.push(r); return a; };
function drum(p, t, ins, rows, v) { for (const r of rows) put(p, r, t, 37, ins, v); }

const VERSE_BASS = { 0: 0, 2: 0, 4: 12, 6: 0, 8: 0, 10: 0, 12: 7, 14: 12 };
const PUMP_BASS = { 0: 0, 2: 12, 4: 0, 6: 12, 8: 0, 10: 12, 12: 0, 14: 7 };
const VERSE_KICK = [0, 8, 10, 16, 24, 26];
const VERSE_SNR = [4, 12, 20, 28];
const CHORUS_KICK = [0, 4, 8, 12, 16, 20, 24, 28];

// P0 intro: arps and hats, the pad
arps(0, ['Am', 'F'], [0, 8], 10); pad(0, ['Am', 'F'], 7); drum(0, T.HAT, I.HAT, rowsEvery(2), 6);
// P1 intro: kick, the bass comes in, the lead shows the rise
arps(1, ['C', 'G'], [0, 8], 11); pad(1, ['C', 'G'], 8); drum(1, T.HAT, I.HAT, rowsEvery(2), 6);
drum(1, T.KICK, I.KICK, [0, 8, 16, 24], 14); drum(1, T.SNR, I.SNARE, [28, 30, 31], 11);
bassHold(1, ['C', 'G'], 14); put(1, 8, T.BASS, CH.C.bass, I.BASS, 14); put(1, 24, T.BASS, CH.G.bass, I.BASS, 14);
{ let r = 16; for (const [n, len] of INTRO_LEAD) { put(1, r, T.L, n, I.LEAD, 11); r += len; } }
// P2/P3 verse one: the lead alone over the band
function verse(p, chords, melody, bars2) {
  arps(p, chords, [0, 8], 12); pad(p, chords, 8); bass(p, chords, VERSE_BASS, 15);
  drum(p, T.KICK, I.KICK, VERSE_KICK, 15); drum(p, T.SNR, I.SNARE, VERSE_SNR, 13); drum(p, T.HAT, I.HAT, rowsEvery(2), 7);
  lead(p, melody, 13);
}
verse(2, ['Am', 'F'], [VA[0], VA[1]]); verse(3, ['C', 'G'], [VA[2], VA[3]]);
// P4/P5 verse two: the answer, with an echo and stabs
copy(4, 2); wipe(4, T.L); lead(4, [VB[0], VB[1]], 13); echo(4, 3, 5); stabs(4, ['Am', 'F'], [3, 6, 11, 14], 9, T.PLK, I.PLUCK);
copy(5, 3); wipe(5, T.L); lead(5, [VB[2], VB[3]], 13); echo(5, 3, 5); stabs(5, ['C', 'G'], [3, 6, 11, 14], 9, T.PLK, I.PLUCK);
wipe(5, T.SNR); drum(5, T.SNR, I.SNARE, [4, 12, 20, 24, 26, 28, 29, 30, 31], 13);   // a fill into the chorus
// P6/P7/P8 chorus: F C | G Am (open) | G Am (closed)
function chorus(p, chords, bars2) {
  arps(p, chords, [0, 4, 8, 12], 12); pad(p, chords, 9); bass(p, chords, PUMP_BASS, 15);
  drum(p, T.KICK, I.KICK, CHORUS_KICK, 15); drum(p, T.SNR, I.SNARE, VERSE_SNR, 14); drum(p, T.HAT, I.HAT, rowsEvery(1), 6);
  stabs(p, chords, [0, 3, 6, 8, 11, 14], 8, T.STB, I.ARPM);
  stabs(p, chords, [3, 6, 11, 14], 9, T.PLK, I.PLUCK);
  lead(p, bars2, 14); harmony(p, 9); echo(p, 3, 5);
}
chorus(6, ['F', 'C'], [CF, CC]);
chorus(7, ['G', 'Am'], [CG, CA1]);
copy(8, 7); wipe(8, T.L); wipe(8, T.H); wipe(8, T.E); lead(8, [CG, CA2], 14); harmony(8, 9); echo(8, 3, 5);
// P9/P10 break: Dm E, then the build
function brk(p, melody, roll) {
  const ch = ['Dm', 'E'];
  arps(p, ch, roll ? [0, 4, 8, 12] : [0, 8], roll ? 12 : 10); pad(p, ch, 10); bassHold(p, ch, 14);
  drum(p, T.KICK, I.KICK, roll ? [0, 8, 16, 24] : [0, 16], 14); lead(p, melody, 13); echo(p, 3, 5);
  drum(p, T.HAT, I.HAT, rowsEvery(roll ? 2 : 4), 6);
  if (roll) drum(p, T.SNR, I.SNARE, [0, 8, 16, 20, 24, 26, 28, 29, 30, 31], 13);
}
brk(9, BRa, false); brk(10, BRb, true);
// P11 outro
{
  const ch = ['Am', 'Am'];
  arps(11, ch, [0], 10); put(11, 16, T.ARP, OFF, I.ARPm, 0); pad(11, ch, 7); bassHold(11, ch, 14); put(11, 24, T.BASS, OFF, I.BASS, 0);
  drum(11, T.KICK, I.KICK, [0, 16], 14); drum(11, T.HAT, I.HAT, [0, 8], 6); lead(11, OUTRO, 11); echo(11, 3, 4);
  put(11, 31, T.L, OFF, I.LEAD, 0);
}
const ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 6, 8, 9, 10, 6, 7, 6, 8, 11];

// ---- print the lead's strong beats against the chords: a check of the melody
function report() {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const tones = { Am: [9, 0, 4], F: [5, 9, 0], C: [0, 4, 7], G: [7, 11, 2], Dm: [2, 5, 9], E: [4, 8, 11] };
  const chordsOf = { 2: ['Am', 'F'], 3: ['C', 'G'], 4: ['Am', 'F'], 5: ['C', 'G'], 6: ['F', 'C'], 7: ['G', 'Am'], 8: ['G', 'Am'], 9: ['Dm', 'E'], 10: ['Dm', 'E'] };
  for (const [p, ch] of Object.entries(chordsOf)) {
    let nonch = 0, total = 0;
    for (let r = 0; r < ROWS; r += 4) {
      const c = cells[p][r][T.L]; if (!c || c[0] === OFF) continue; total++;
      if (!tones[ch[r < 16 ? 0 : 1]].includes((c[0] - 1) % 12)) { nonch++; }
    }
    console.log('P' + p, 'beat notes', total, 'not chord tones', nonch);
  }
}

// ---- write the song file: the format of Song.Save (32 byte header, order, 16 instruments, notes, instrument/volume bytes)
function instruments() {                  // the instruments as Song.Defaults makes them: read from src/Song.cls
  const text = fs.readFileSync(songCls, 'utf8');
  const ins = Buffer.alloc(256);
  const rows = [...text.slice(text.indexOf('df_t:'), text.indexOf('df_e:')).matchAll(/db ([\d, ]+)/g)].map((m) => m[1].split(',').map(Number));
  if (rows.length !== 11) throw new Error('Song.Defaults: not the 10 instruments and the one for the rest');
  for (let i = 0; i < 16; i++) (rows[i < 10 ? i : 10]).forEach((v, f) => { ins[i * 16 + f] = v; });
  return ins;
}
const TITLE = 'NEON RAIN';
const hdr = Buffer.alloc(32);
hdr.write('CYSY'); hdr[4] = 1; hdr[5] = ORDER.length; hdr[6] = 6; hdr[7] = TITLE.length; hdr.write(TITLE, 8, 'latin1');
const ord = Buffer.alloc(64); ORDER.forEach((p, k) => { ord[k] = p; });
const cn = Buffer.alloc(6144), cx = Buffer.alloc(6144, 15);
for (let p = 0; p < 16; p++) for (let r = 0; r < ROWS; r++) for (let t = 0; t < NTRK; t++) {
  const c = cells[p] && cells[p][r][t]; if (!c) continue;
  const ix = (p * ROWS + r) * NTRK + t; cn[ix] = c[0]; cx[ix] = c[1] * 16 + c[2];
}
report();
const out = process.argv[2] || path.join(here, '..', 'build', 'NEONRAIN.CYS');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([hdr, ord, instruments(), cn, cx]));
console.log('wrote', out, fs.statSync(out).size, 'bytes,', ORDER.length, 'orders,', cells.length, 'patterns');
