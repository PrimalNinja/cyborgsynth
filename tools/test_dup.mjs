// dup on a clicked pad that is not in the song yet
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const Engine = require('../engine.js'); let bad = 0;
function ok(c, m) { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
const e = new Engine(); e.exec('snd kick'); e.exec('ch 1 1 at 1');
let r = e.exec('pad 1'); r = e.exec('dup'); ok(r.ok && e.song.seq.length === 2, 'dup on a pad outside the song adds it, then copies it: ' + r.out.join(' '));
ok(e.song.seq[0].pad !== e.song.seq[1].pad, 'the copy is a separate pad');
r = e.exec('dup+1'); ok(r.ok, 'dup+1 works afterwards');
const f = new Engine(); r = f.exec('dup'); ok(!r.ok && /empty/.test(r.out.join(' ')), 'dup on an empty pad says the pad is empty: ' + r.out.join(' '));
process.exit(bad ? 1 : 0);
