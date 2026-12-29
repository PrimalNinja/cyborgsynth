// Counts the passes of the editor's main loop while a song plays, in the 1984 emulator: builds a copy of the sources
// whose loop shows a pass counter at column 70, row 23, runs it (play_1984.py), takes a screenshot every 100 frames and
// writes them side by side to <out>.png so the counter can be read: the difference is the passes in 100 frames.
//
//   node looprate.mjs <NTC folder> <1984 binary> <out prefix>      (ROMS_1984 = the folder with the CPC ROMs, SID=1 is set)
//
// The copy's help text is cut down (the counter code would not fit under &9FF0 otherwise). The project is not changed.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const [ntc, bin1984, out] = process.argv.slice(2);
if (!out) { console.error('usage: node looprate.mjs <NTC folder> <1984 binary> <out prefix>'); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'looprate-'));
fs.cpSync(path.join(root, 'src'), path.join(tmp, 'src'), { recursive: true });
fs.cpSync(here, path.join(tmp, 'tools'), { recursive: true });
const ui = path.join(tmp, 'src', 'Ui.cls');
let s = fs.readFileSync(ui, 'utf8');
s = s.replace('        Pace\n', '        Pace\n        dbgn = dbgn + 1\n        Screen.Text 70, 23, Str$(dbgn), 0\n');
s = s.replace('Option Explicit', 'Option Explicit\nDim dbgn As Integer');
const a = s.indexOf('Private Sub DrawHelp()'), b = s.indexOf('End Sub', a);
s = s.slice(0, a) + 'Private Sub DrawHelp()\n    Screen.Text 2, 2, "help", 0\n' + s.slice(b);
fs.writeFileSync(ui, s);
let r = spawnSync('node', [path.join(tmp, 'tools', 'build.mjs'), ntc], { cwd: tmp, encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1); }
const env = { ...process.env, SID: '1' };
r = spawnSync('python3', ['-I', path.join(here, 'play_1984.py'), bin1984, path.join(tmp, 'build', 'CYBSYNTH.DSK'), path.join(tmp, 'run'),
  'W1300', 'F1', 'W100', 'S', 'W100', 'S', 'W100', 'S'], { env, encoding: 'utf8' });
const py = `
from PIL import Image
ims = [Image.open('${tmp}/run_%d.ppm' % i).crop((600, 222, 700, 240)).resize((300, 54)) for i in (1, 2, 3)]
W = Image.new('RGB', (300, 162))
for i, im in enumerate(ims): W.paste(im, (0, i * 54))
W.save('${out}.png')
`;
spawnSync('python3', ['-I', '-c', py]);
console.log('wrote ' + out + '.png (three counters, 100 frames apart); the build is in ' + tmp);
