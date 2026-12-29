// Builds CYBORG SYNTHESIZER for the CPC: compiles src/*.bas|cls with NTC (--platform=cpcfw) and
// assembles with sjasmplus. Output in build/: CYBSYNTH.BIN (AMSDOS file, load/run at its start address),
// CYBSYNTH.DSK (a disc image holding it: tools/mkdsk.mjs), CYBSYNTH.asm and CYBSYNTH.sym.
//
//   node build.mjs [path to NTC folder]      (or set NTC_DIR; sjasmplus must be on the PATH or SJASMPLUS)
//
// On the CPC:  RUN"CYBSYNTH.BIN"   (the AMSDOS header holds the start address)
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const src = path.join(root, 'src');
const out = path.join(root, 'build');
const ntc = process.argv[2] || process.env.NTC_DIR || path.join(root, '..', 'ntc', 'ntc');
const sj = process.env.SJASMPLUS || 'sjasmplus';
const NAME = 'CYBSYNTH';

if (!fs.existsSync(path.join(ntc, 'test', 'cli.js'))) { console.error('NTC not found at ' + ntc + ' (give its folder, or set NTC_DIR)'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

// Main.bas first, then the classes
const names = fs.readdirSync(src).filter(f => /\.(bas|cls)$/i.test(f)).sort((a, b) => (/\.bas$/i.test(b) ? 1 : 0) - (/\.bas$/i.test(a) ? 1 : 0));
const files = names.map(f => path.join(src, f));
const c = spawnSync('node', [path.join(ntc, 'test', 'cli.js'), ...files, '--platform=cpcfw', '--amsdos=' + NAME], { encoding: 'utf8', maxBuffer: 1 << 28 });
if (c.stderr) process.stderr.write(c.stderr);
if (c.status !== 0 || /^ERR /m.test(c.stderr || '')) { console.error('compile failed'); process.exit(1); }
const asm = path.join(out, NAME + '.asm');
fs.writeFileSync(asm, c.stdout);

const a = spawnSync(sj, ['--nologo', '--sym=' + NAME + '.sym', NAME + '.asm'], { cwd: out, encoding: 'utf8' });
if (a.status !== 0) { console.error(a.stdout + a.stderr); console.error('assemble failed'); process.exit(1); }
const bin = path.join(out, NAME + '.BIN');
if (!fs.existsSync(bin)) { console.error('no ' + NAME + '.BIN made'); process.exit(1); }
const dsk = path.join(out, NAME + '.DSK');
const cys = path.join(out, 'NEONRAIN.CYS');
const g = spawnSync('node', [path.join(here, 'make_demo.mjs'), cys], { encoding: 'utf8' });
if (g.status !== 0) { console.error(g.stdout + g.stderr); console.error('demo song failed'); process.exit(1); }
const g2 = spawnSync('node', [path.join(here, 'make_songs.mjs'), out], { encoding: 'utf8' });
if (g2.status !== 0) { console.error(g2.stdout + g2.stderr); console.error('songs failed'); process.exit(1); }
const g3 = spawnSync('node', [path.join(here, 'make_ondes.mjs'), out], { encoding: 'utf8' });
if (g3.status !== 0) { console.error(g3.stdout + g3.stderr); console.error('ondes song failed'); process.exit(1); }
const g4 = spawnSync('node', [path.join(here, 'make_yaa.mjs'), out], { encoding: 'utf8' });
if (g4.status !== 0) { console.error(g4.stdout + g4.stderr); console.error('Yaa Dum Dee failed'); process.exit(1); }
fs.rmSync(path.join(out, 'YAADUMD6.CYS'));      // (the 15 track one is for the Next's ZXN+ version)
// what the code counts on: the bank switch (Song.so_bank) runs below #4000, its buffer (Song.Hdr) is above #8000, Cx follows Cn
const sym = {}; for (const l of fs.readFileSync(path.join(out, NAME + '.sym'), 'utf8').split('\n')) { const m = /^(\w+): EQU 0x([0-9A-F]+)/.exec(l); if (m) sym[m[1]] = parseInt(m[2], 16); }
if (!(sym.so_bx < 0x4000 && sym.so_rm < 0x4000 && sym.arr_song_hdr >= 0x8000 && sym.arr_song_cx === sym.arr_song_cn + 6144)) { console.error('memory: the bank switch, its buffer or the pattern arrays are not where Song.cls needs them'); process.exit(1); }
const songs = ['YAADUMDE', 'ONDESSIN', 'IRONHRZN', 'PULSENGN', 'CRIMSRAD', 'ORBITDEB'].map((n) => path.join(out, n + '.CYS'));
const d = spawnSync('node', [path.join(here, 'mkdsk.mjs'), dsk, bin, cys, ...songs], { encoding: 'utf8' });
if (d.status !== 0) { console.error(d.stdout + d.stderr); console.error('disc image failed'); process.exit(1); }
// the 3 AY song does not fit on the program's disc: a second one with both
const d2 = spawnSync('node', [path.join(here, 'mkdsk.mjs'), path.join(out, 'YAADUMDE.DSK'), path.join(out, 'YAADUMDE.CYS'), path.join(out, 'YAADUMAY.CYS')], { encoding: 'utf8' });
if (d2.status !== 0) { console.error(d2.stdout + d2.stderr); console.error('second disc image failed'); process.exit(1); }
console.log('built ' + bin + ' (' + fs.statSync(bin).size + ' bytes)');
