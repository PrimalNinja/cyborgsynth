// Makes the reference screens (screenshots/*.png) by running the program in the emulator with scripted keys.
//
//   node screens.mjs [path to NTC folder]      (needs python3 with PIL, sjasmplus, node; uses chiprun.py)
//
// Keys are in chiprun's script format: ~ = wait, {n} = a key by number. Output: ../screenshots/
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const ntc = process.argv[2] || process.env.NTC_DIR || path.join(root, '..', 'ntc', 'ntc');
const shots = path.join(root, 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const work = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'cysy-'));
const src = path.join(root, 'src');
for (const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(work, f));
const classes = ['Main.bas', 'Song.cls', 'Chips.cls', 'Tables.cls', 'Player.cls', 'Screen.cls', 'Kbd.cls', 'Ui.cls'];
const views = [
  ['1_pattern_playing', 9, '~~~~~{10}'],
  ['2_instrument', 6, '~~~~~{20}~~~{2}~~~{2}~~~~'],
  ['3_song_order', 6, '~~~~~{12}~~~~~'],
  ['4_help', 6, '~~~~~{15}~~~~~'],
];
for (const [name, secs, keys] of views) {
  const r = spawnSync('python3', ['-I', path.join(here, 'chiprun.py'), ...classes, '--platform=cpcmin', '--chips=playcity,sid',
    '--secs=' + secs, '--keys=' + keys, '--png=' + path.join(shots, name + '.png')],
    { cwd: work, encoding: 'utf8', env: { ...process.env, NTC_DIR: ntc, SJASMPLUS: process.env.SJASMPLUS || 'sjasmplus' }, maxBuffer: 1 << 28 });
  if (r.status !== 0 || !fs.existsSync(path.join(shots, name + '.png'))) { console.error('failed: ' + name + '\n' + r.stdout + r.stderr); process.exit(1); }
  console.log('made screenshots/' + name + '.png');
}
fs.rmSync(work, { recursive: true, force: true });
