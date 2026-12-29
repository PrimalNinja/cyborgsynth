// make_yaa.mjs - writes the three "Yaa Dum Dee" songs, from the C64 arrangements' song data (tools/yaa_song):
//   YAADUMDE.CYS  3 SID: the one-SID arrangement (song3.asm) on SID 1-3, nothing on the AYs       12 tracks: the CPC and the Next
//   YAADUMAY.CYS  3 AY: the same arrangement on AY1 A, B, C, nothing on the SID                   12 tracks: the CPC and the Next
//   YAADUMD6.CYS  6 SID: the two-SID arrangement (song6.asm) on SID 1-6                           15 tracks: ZXN+
// 107 bars of 16 rows, two to a pattern: 54 patterns, nothing left out and nothing replaced (version 2 song files, 3 for 15 tracks).
//   node tools/make_yaa.mjs [folder]      (default build)
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.argv[2] || path.join(here, '..', 'build');
const ROWS = 32, SPEED = 7;                                  // 7 frames a row: 107 bpm (the C64 player: 7.1 frames, 105)
// the instruments:   wave att dec sus rel  pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
const I = { LEAD: 1, SHORT: 2, BASS: 3, WAH: 4, MAJ: 5, MIN: 6, FIFTH: 7, FILL: 8, ECHO: 9, KICK: 10, SNARE: 11, HAT: 12, CLAP: 13, CRASH: 14 };
const INS = {
  0:         [1, 0, 8, 12, 4,   8, 8, 2, 8,   0, 0, 0,  8, 0, 0, 0],
  [I.LEAD]:  [1, 0, 9, 10, 9,   3, 14, 3, 8,  0, 0, 0,  8, 0, 0, 0],     // pulse, its width sweeping, vibrato
  [I.SHORT]: [1, 0, 9, 10, 9,   3, 14, 0, 8,  0, 0, 0,  8, 0, 0, 0],
  [I.BASS]:  [2, 0, 8, 12, 8,   8, 8, 0, 0,   0, 0, 0,  4, 15, 1, 19],   // the rubber bass: a saw that drops into its note, low pass
  [I.WAH]:   [2, 0, 8, 12, 8,   8, 8, 0, 0,   0, 0, 0,  5, 15, 1, 19],
  [I.MAJ]:   [1, 0, 5, 5, 8,    8, 8, 0, 0,   4, 7, 0,  8, 0, 0, 0],
  [I.MIN]:   [1, 0, 5, 5, 8,    8, 8, 0, 0,   3, 7, 0,  8, 0, 0, 0],
  [I.FIFTH]: [1, 0, 5, 5, 8,    8, 8, 0, 0,   7, 12, 0, 8, 0, 0, 0],
  [I.FILL]:  [2, 1, 7, 7, 9,    8, 8, 2, 8,   0, 0, 0,  8, 0, 0, 0],
  [I.ECHO]:  [1, 0, 4, 3, 9,    3, 13, 2, 8,  0, 0, 0,  8, 0, 0, 0],
  [I.KICK]:  [4, 0, 0, 15, 0,   8, 8, 0, 0,   0, 0, 16, 8, 0, 0, 31],    // triangle, falling fast
  [I.SNARE]: [8, 0, 0, 15, 0,   8, 8, 0, 0,   0, 0, 8,  8, 0, 0, 20],    // noise, from here on
  [I.HAT]:   [8, 0, 3, 0, 3,    8, 8, 0, 0,   0, 0, 1,  8, 0, 0, 0],
  [I.CLAP]:  [8, 0, 0, 15, 0,    8, 8, 0, 0,   0, 0, 14, 8, 0, 0, 0],
  [I.CRASH]: [8, 0, 0, 15, 0,    8, 8, 0, 0,   0, 0, 3,  8, 0, 0, 0],
};
// the one-SID arrangement has no fills or echo: their two places are its rim and tom, on the drums' voice
const RIM = 8, TOM = 9;
// the drums on the SID: WAVE 0 and NOISE 1-7 play the C64 player's own drums frame by frame (Player.cls, dr_t), with its SUSTAIN and RELEASE
const kit = (n, rel) => [0, 0, 0, 15, rel, 8, 8, 0, 0, 0, 0, n, 8, 0, 0, 0];
const KIT = { [I.KICK]: kit(1, 5), [I.SNARE]: kit(2, 6), [I.HAT]: kit(3, 3), [I.CLAP]: kit(4, 4), [I.CRASH]: kit(5, 7) };
const INS6 = { ...INS, ...KIT }, INS3 = { ...INS6, [RIM]: kit(6, 2), [TOM]: kit(7, 5) };
// on the AY every pitched wave is a square and the noise's pitch is the NOISE field: its drums are ordinary instruments
const INSA = { ...INS, [I.BASS]: [...INS[I.BASS].slice(0, 15), 25], [I.WAH]: [...INS[I.WAH].slice(0, 15), 25],
  [RIM]: [4, 0, 2, 0, 0,   8, 8, 0, 0,   0, 0, 0,  8, 0, 0, 0], [TOM]: [4, 0, 0, 15, 0,  8, 8, 0, 0,   0, 0, 0,  8, 0, 0, 28],
  [I.SNARE]: [9, 0, 0, 15, 0,  8, 8, 0, 0,   0, 0, 9,  8, 0, 0, 0] };
const FROM = [0, I.LEAD, I.SHORT, I.BASS, I.WAH, -1, I.FILL, I.ECHO];    // the C64 player's instruments; 5 is the chord, by its type
const CHORD = [I.MAJ, I.MIN, I.FIFTH];
// the drums: the instrument and the note whose pitch the C64 player holds longest (kick, snare, hat, clap, crash, rim, tom)
const DRUM = [[I.KICK, 24], [I.SNARE, 61], [I.HAT, 94], [I.CLAP, 50], [I.CRASH, 93], [RIM, 69], [TOM, 44]];
const DRUMA = DRUM.map((d, k) => (k === 1 ? [I.SNARE, 47] : d));
function read(file, voices, drums) {
  const pats = {}, ords = []; let cur = null;
  for (const l of fs.readFileSync(path.join(here, 'yaa_song', file), 'utf8').split('\n')) {
    let m;
    if ((m = /^ord(\d):/.exec(l))) { cur = ords[+m[1]] = []; continue; }
    if ((m = /^p(\d+): \.byte (.*)$/.exec(l))) { pats[m[1]] = m[2].split(',').map((x) => parseInt(x.replace('$', ''), 16)); cur = null; continue; }
    if (cur && /\.word p/.test(l)) cur.push(...[...l.matchAll(/p(\d+)/g)].map((x) => x[1]));
  }
  const BARS = ords[0].length;
  const rows = Array.from({ length: BARS * 16 }, () => new Array(voices).fill(null));
  const count = { notes: 0, drums: 0, slides: 0, under: 0 };
  for (let v = 0; v < voices; v++) for (let b = 0; b < BARS; b++) {
    let r = b * 16, ins = 0, ch = 0, drum = null;
    for (const c of pats[ords[v][b]]) {
      if (c === 0xFF) break;
      if (c >= 0xC0) ch = c & 63;
      else if (c >= 0x80) ins = c & 63;
      else if (c >= 0x70) drum = c & 15;
      else if (c === 0x61) count.slides++;                     // a slide into the next note: played as a note of its own
      else {
        if (drum !== null) { rows[r][v] = [drums[drum][1] + 1, drums[drum][0]]; drum = null; count.drums++; }
        if (c === 0x60) rows[r][v] = rows[r][v] || [97, 0];
        else if (c < 0x60) { if (rows[r][v]) count.under++; const i = ins === 5 ? CHORD[ch] : FROM[ins]; if (!(i > 0)) throw new Error('instrument ' + ins + ' chord ' + ch); rows[r][v] = [c + 1, i]; count.notes++; }
        r += c >= 0x62 ? c - 0x61 : 1;
      }
    }
    if (r !== b * 16 + 16) throw new Error('voice ' + v + ' bar ' + b + ' has ' + (r - b * 16) + ' rows');
  }
  console.log(file + ': ' + count.notes + ' notes, ' + count.drums + ' drums (' + count.under + ' under a note that starts with them: the note is kept), ' + count.slides + ' slides');
  // on the AY: a drum lasts a row and stops dead, as in the C64 player (it takes the voice over for 5 to 7 frames, a row is 7); the hat and the rim die by themselves
  const dr = new Set([I.KICK, I.SNARE, I.CLAP, I.CRASH, ...(voices === 3 ? [TOM] : [])]);
  if (drums === DRUMA) for (let k = 0; k + 1 < rows.length; k++) for (let v = 0; v < voices; v++) { const c = rows[k][v]; if (c && dr.has(c[1]) && !rows[k + 1][v]) rows[k + 1][v] = [97, 0]; }
  return rows;
}
function song(file, title, rows, ins, tracks, map, vol) {
  const np = Math.ceil(rows.length / ROWS), uniq = [], order = [];
  for (let p = 0; p < np; p++) {
    const n = Buffer.alloc(ROWS * tracks), x = Buffer.alloc(ROWS * tracks, 15);
    for (let r = 0; r < ROWS; r++) for (let v = 0; v < map.length; v++) {
      const c = rows[p * 32 + r] && rows[p * 32 + r][v]; if (!c) continue;
      n[r * tracks + map[v]] = c[0]; x[r * tracks + map[v]] = c[0] === 97 ? 15 : c[1] * 16 + vol[v];
    }
    const b = Buffer.concat([n, x]); let k = uniq.findIndex((u) => u.equals(b)); if (k < 0) { k = uniq.length; uniq.push(b); } order.push(k);
  }
  const h = Buffer.alloc(32), o = Buffer.alloc(64), i = Buffer.alloc(256), m = Buffer.alloc(16);
  h.write('CYSY'); h[4] = tracks > 12 ? 3 : 2; h[5] = order.length; h[6] = SPEED; h[7] = title.length; h.write(title, 8, 'latin1');
  order.forEach((p, k) => { o[k] = p; });
  for (let k = 0; k < 16; k++) (ins[k] || ins[0]).forEach((v, f) => { i[k * 16 + f] = v; });
  m[0] = uniq.length; m[1] = tracks;
  fs.writeFileSync(path.join(outDir, file), Buffer.concat([h, o, i, m, ...uniq]));
  console.log(file + ': ' + order.length + ' positions, ' + uniq.length + ' patterns, ' + tracks + ' tracks');
}
fs.mkdirSync(outDir, { recursive: true });
song('YAADUMDE.CYS', 'YAA DUM DEE (3 SID)', read('song3.asm', 3, DRUM), INS3, 12, [9, 10, 11], [13, 15, 15]);
song('YAADUMAY.CYS', 'YAA DUM DEE (3 AY)', read('song3.asm', 3, DRUMA), INSA, 12, [0, 1, 2], [13, 13, 15]);
song('YAADUMD6.CYS', 'YAA DUM DEE (6 SID)', read('song6.asm', 6, DRUM), INS6, 15, [9, 10, 11, 12, 13, 14], [13, 15, 15, 11, 11, 11]);
