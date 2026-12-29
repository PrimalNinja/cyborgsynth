// gen_embed.mjs - writes src/Embed.cls and the data file EMBSONG.BIN for the first song (NEONRAIN.CYS).
// Embed.Load copies the 352 bytes over the Song arrays Hdr, Ord, Ins as one block (they follow each other in that order in memory; build.mjs
// checks the addresses) from Next bank 22 (Main.bas: Option SaveNex): it shows the bank's page in slot 6 (#C000, not in use yet then; NextReg
// #56) with interrupts off, copies it, and puts slot 6 back.
// Run:  node gen_embed.mjs ../src/Embed.cls ../build/NEONRAIN.CYS ../build/EMBSONG.BIN
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'fs';
const outPath = process.argv[2] || '../src/Embed.cls';
const cys = fs.readFileSync(process.argv[3] || '../build/NEONRAIN.CYS');
const binPath = process.argv[4] || '../build/EMBSONG.BIN';
// The song's first 352 bytes (header, order, instruments) go in bank 22, its patterns in EMBPAT0.BIN .. (Next banks 23 ..) exactly as Song keeps
// them in the extra memory: 8 to an 8K page, the notes then the instruments / volumes. A version 1 file has 16 patterns of 12 tracks, all the
// notes first; a version 2 file says how many. The fourth argument: how many tracks the program has (12, or 16 for ZXN+)
const NT = +(process.argv[5] || 12), HALF = 32 * NT;
if (cys.toString('latin1', 0, 4) !== 'CYSY') throw new Error('not a song file');
const npats = cys[4] === 1 ? 16 : cys[352];
const FT = cys[4] === 1 ? 12 : cys[353], FH = 32 * FT;          // the file's tracks: the ones it does not have are empty
if (FT > NT) throw new Error('the song has more than ' + NT + ' tracks');
const half = (p, k) => { const at = cys[4] === 1 ? 352 + k * 6144 + p * FH : 368 + (p * 2 + k) * FH, o = Buffer.alloc(HALF, k ? 15 : 0); for (let r = 0; r < 32; r++) cys.copy(o, r * NT, at + r * FT, at + (r + 1) * FT); return o; };
for (let b = 0; b < (NT === 12 ? 1 : 4); b++) {
  const bk = Buffer.alloc(16384);
  for (let p = b * 16; p < Math.min(npats, b * 16 + 16); p++) for (let k = 0; k < 2; k++) half(p, k).copy(bk, ((p >> 3) & 1) * 8192 + ((p & 7) * 2 + k) * HALF);
  fs.writeFileSync(binPath.replace(/[^\/\\]*$/, 'EMBPAT' + b + '.BIN'), bk);
}
const total = 352;
const BANK = 22;
const bin = Buffer.alloc(16384); cys.copy(bin, 0, 0, total);
fs.writeFileSync(binPath, bin);
const tab = [];
for (let off = 0; off < total; off += 8192) tab.push([BANK * 2 + off / 8192, Math.min(8192, total - off)]);
const L = [];
L.push("' Embed - copies the first song from the NEX file's Next bank " + BANK + " (Option SaveNex \"EMBSONG.BIN\", " + BANK + ") into the Song arrays. Made by tools/gen_embed.mjs: do not edit by hand.");
L.push("' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd");
L.push('Option Explicit');
L.push('Public Const NPATS = ' + npats + '      \' the patterns that are in the NEX file');
L.push('');
L.push('Public Sub Load()');
L.push('#asm');
L.push('            di');
L.push('            ld hl, em_tab');
L.push('            ld de, {Song.Hdr}');
L.push('em_l:       ld bc, #243B');
L.push('            ld a, #56               ; slot 6 (#C000) shows an 8K page of the bank');
L.push('            out (c), a');
L.push('            inc b');
L.push('            ld a, (hl)              ; the page, 255 = end');
L.push('            inc hl');
L.push('            cp 255');
L.push('            jr z, em_d');
L.push('            out (c), a');
L.push('            ld c, (hl)');
L.push('            inc hl');
L.push('            ld b, (hl)');
L.push('            inc hl');
L.push('            push hl');
L.push('            ld hl, #C000');
L.push('            ldir');
L.push('            pop hl');
L.push('            jr em_l');
L.push('em_d:       ld a, 10                ; slot 6 back to page 10 (bank 5\'s first half)');
L.push('            out (c), a');
// (no ei: SP is the thread in this block, and NTC lets the interrupts in itself at its next safe point)
L.push('            jr em_e');
L.push('em_tab:');
for (const [pg, n] of tab) L.push('            db ' + pg + '\n            dw ' + n);
L.push('            db 255');
L.push('em_e:');
L.push('#endasm');
L.push('End Sub');
fs.writeFileSync(outPath, L.join('\n') + '\n');
console.log('Embed.cls and ' + binPath + ' written');
