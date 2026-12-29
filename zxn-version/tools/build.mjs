// build.mjs - builds CYBORG SYNTHESIZER for the ZX Spectrum Next: compiles src/*.bas|cls with NTC (--platform=zxn), assembles with
// sjasmplus (which writes the NEX), makes the songs. Output in build/: CYBSYNTH.NEX, CYBSYNTH.asm, CYBSYNTH.sym, the songs (.CYS).
//
//   node build.mjs [path to NTC folder]      (or set NTC_DIR; sjasmplus must be on the PATH or SJASMPLUS)
//
// On the Next: put CYBSYNTH.NEX and the .CYS songs in one folder of the SD card and run the NEX from the browser (the songs load from there).
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const test = process.argv.includes('--test');   // --test: a build for the test host (tools/zxsynth_run.py), which has no SD card: no song file is loaded; it goes to build/test/
if (test) process.argv.splice(process.argv.indexOf('--test'), 1);
const plus = process.argv.includes('--plus');         // the ZXN+ version: 16 tracks, 6 SID voices and the digidrum (#If PLUS in src)
if (plus) process.argv.splice(process.argv.indexOf('--plus'), 1);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const src = path.join(root, 'src');
const out = path.join(root, 'build', test ? 'test' : '');
const ntc = process.argv[2] || process.env.NTC_DIR || path.join(root, '..', 'ntc2');
const sj = process.env.SJASMPLUS || 'sjasmplus';
const NAME = plus ? 'CYBSYNTHPLUS' : 'CYBSYNTH';
const gen = plus ? path.join(out, 'plus') : src;        // where Sid.cls and Embed.cls are made

if (!fs.existsSync(path.join(ntc, 'test', 'cli.js'))) { console.error('NTC not found at ' + ntc + ' (give its folder, or set NTC_DIR)'); process.exit(1); }
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(gen, { recursive: true });
if (plus) process.env.NX_PLUS = '1'; else delete process.env.NX_PLUS;
const run = (cmd, args, opt) => { const r = spawnSync(cmd, args, Object.assign({ encoding: 'utf8', maxBuffer: 1 << 28 }, opt || {})); if (r.status !== 0) { console.error(r.stdout + r.stderr); console.error(cmd + ' failed'); process.exit(1); } return r; };

// the machine code that is made: the tables and the soft SID
run('node', [path.join(here, 'gen_tables.mjs'), path.join(src, 'Tables.cls')]);
run('node', [path.join(here, 'make_demo.mjs'), path.join(out, 'NEONRAIN.CYS')]);
run('node', [path.join(here, 'make_yaa.mjs'), out]);
run('node', [path.join(here, 'make_remix.mjs'), out]);
run('node', [path.join(here, 'make_ondes15.mjs'), out]);
run('node', [path.join(here, 'make_ondesrx.mjs'), out]);
run('node', [path.join(here, 'make_ondesrx.mjs'), out, '--sweep']);
run('node', [path.join(here, 'make_rubber.mjs'), out]);
if (plus) run('node', [path.join(here, 'gen_acid.mjs'), path.join(out, 'EMBACID.BIN')]);
if (plus) run('node', [path.join(here, 'make_kit.mjs'), path.join(here, 'kit'), out]);
if (plus) run('node', [path.join(here, 'make_alien.mjs'), out]);          // (its own kit uses the built in one's table)
run('node', [path.join(here, 'gen_embed.mjs'), path.join(gen, 'Embed.cls'), path.join(out, plus ? 'YAADUMD6.CYS' : 'NEONRAIN.CYS'), path.join(out, 'EMBSONG.BIN')].concat([plus ? '16' : '12']));
run('node', [path.join(here, 'gen_sid_cls.mjs'), path.join(gen, 'Sid.cls')]);

// Main.bas first, then the classes
const names = fs.readdirSync(src).filter(f => /\.(bas|cls)$/i.test(f)).sort((a, b) => (/\.bas$/i.test(b) ? 1 : 0) - (/\.bas$/i.test(a) ? 1 : 0));
const files = names.map(f => path.join(plus && /^(Sid|Embed)\.cls$/.test(f) ? gen : src, f));
const c = run('node', [path.join(ntc, 'test', 'cli.js'), ...files, '--platform=zxn'].concat(test ? ['--const=NOFILES=1'] : [], plus ? ['--const=PLUS=1'] : []));
if (/^ERR /m.test(c.stderr || '')) { console.error(c.stderr); console.error('compile failed'); process.exit(1); }
if (c.stderr) process.stderr.write(c.stderr);
const asm = path.join(out, NAME + '.asm');
fs.writeFileSync(asm, c.stdout.replace('SAVENEX OPEN "NTC.NEX"', 'SAVENEX OPEN "' + NAME + '.NEX"'));
const a = spawnSync(sj, ['--nologo', '--sym=' + NAME + '.sym', NAME + '.asm'], { cwd: out, encoding: 'utf8' });
if (a.status !== 0) { console.error(a.stdout + a.stderr); console.error('assemble failed'); process.exit(1); }
if (!fs.existsSync(path.join(out, NAME + '.NEX'))) { console.error('no ' + NAME + '.NEX made'); process.exit(1); }
// Embed.Load copies a song file's start over Song.Hdr, Ord, Ins as one block: they must follow each other in memory
{ const sym = {}; for (const l of fs.readFileSync(path.join(out, NAME + '.sym'), 'utf8').split('\n')) { const m = /^(\w+):?\s+EQU\s+0x([0-9A-Fa-f]+)/.exec(l); if (m) sym[m[1]] = parseInt(m[2], 16); }
  const seq = [['arr_song_hdr', 32], ['arr_song_ord', 64], ['arr_song_ins', 256]];
  for (let i = 1; i < seq.length; i++) if (sym[seq[i][0]] !== sym[seq[i - 1][0]] + seq[i - 1][1]) { console.error('Song arrays do not follow each other: ' + seq[i][0]); process.exit(1); } }
const mem = /NTC memory: program (\S+) arrays (\S+)/.exec(a.stdout + a.stderr);

// the songs
run('node', [path.join(here, 'make_songs.mjs'), out]);
run('node', [path.join(here, 'make_ondes.mjs'), out]);
run('node', [path.join(here, 'make_16.mjs'), out]);                      // the 16 track remixes, made from the song files above
console.log('built ' + path.join(out, NAME + '.NEX') + ' (' + fs.statSync(path.join(out, NAME + '.NEX')).size + ' bytes)' + (mem ? ', program ' + mem[1] + ', arrays ' + mem[2] : ''));
