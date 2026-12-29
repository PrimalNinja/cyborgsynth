// tools/sid_1984/build.mjs - builds the 1984 emulator with the Speak&SID (a software 6581) added.
// (c) 2026 Cyborg Unicorn Pty Ltd
//   node tools/sid_1984/build.mjs <1984 source folder (the one with src/)> <work folder> [--sdl=<SDL3 prefix>]
// Copies src/ to the work folder, adds sid.c and sid.h, applies 1984_sid.patch (to the source files; Makefile.am
// is patched too, for a normal autotools build), compiles every src/*.c with gcc and links <work>/1984sid.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
if (args.length < 2) { console.error('usage: node build.mjs <1984 source folder> <work folder> [--sdl=<SDL3 prefix>]'); process.exit(1); }
const srcDir = resolve(args[0]), work = resolve(args[1]), sdl = opt.sdl || '/usr/local';
mkdirSync(work, { recursive: true });
cpSync(join(srcDir, 'src'), join(work, 'src'), { recursive: true });
if (existsSync(join(srcDir, 'Makefile.am'))) copyFileSync(join(srcDir, 'Makefile.am'), join(work, 'Makefile.am'));
copyFileSync(join(here, 'sid.c'), join(work, 'src/sid.c'));
copyFileSync(join(here, 'sid.h'), join(work, 'src/sid.h'));
execFileSync('patch', ['-p0', '-d', work, '-i', join(here, '1984_sid.patch')], { stdio: 'inherit' });
const defs = ['-DPACKAGE_VERSION="0.4.20"', '-DVERSION="0.4.20"', '-DPROG_GIT_COMMIT="sid"', '-DHAVE_LIBM=1', '-DHAVE_CAIRO=1',
  '-DFFMPEG_PATH="/usr/bin/ffmpeg"', '-DHAVE_FFMPEG=1'];
const inc = ['-Isrc', `-I${sdl}/include`, '-I/usr/include/cairo', '-I/usr/include/libpng16', '-I/usr/include/freetype2', '-I/usr/include/pixman-1'];
const objs = [];
mkdirSync(join(work, 'o'), { recursive: true });
for (const f of readdirSync(join(work, 'src')).filter(f => f.endsWith('.c'))) {
  const o = join('o', f.replace(/\.c$/, '.o')); objs.push(o);
  execFileSync('gcc', ['-O2', '-g', '-std=gnu11', ...defs, ...inc, '-c', join('src', f), '-o', o], { cwd: work, stdio: 'inherit' });
}
execFileSync('gcc', ['-o', '1984sid', ...objs, `-L${sdl}/lib`, `-Wl,-rpath,${sdl}/lib`, '-lSDL3', '-lcairo', '-lm'], { cwd: work, stdio: 'inherit' });
console.log('built ' + join(work, '1984sid'));
