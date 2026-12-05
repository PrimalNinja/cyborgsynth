// live mode: ahead / add / queue / dup / remove on the row of pads
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const Engine = require('../engine.js'); let bad = 0;
function ok(c, m) { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
const e = new Engine(); e.exec('snd kick'); e.exec('ch 1 1 at 1'); e.exec('live on');
let r = e.exec('ahead 10'); ok(r.ok && e.song.padCount === 74, 'ahead 10 adds ten pads to the end of the row (64 + 10)');
ok(e.song.pad === 65 && Object.keys(e.song.pads[64].channels[0].steps).length === 1, 'the first new pad is selected and is a copy of pad 1');
e.exec('pad 70'); e.exec('ch 1 1 at 3'); ok(e.song.pads[69].channels[0].steps[3] && !e.song.pads[70].channels[0].steps[3], 'editing pad 70 leaves pad 71 alone');
r = e.exec('add'); ok(r.ok && e.song.padCount === 75 && !Object.keys(e.song.pads[74].channels[0].steps).length, 'add puts an empty pad on the end');
e.exec('pad 70'); r = e.exec('queue'); ok(e.song.padCount === 76 && e.song.pads[75].channels[0].steps[3], 'queue copies the selected pad to the end');
e.exec('pad 70'); e.exec('dup'); ok(e.song.padCount === 77 && e.song.pads[70].channels[0].steps[3] && e.song.pads[69].channels[0].steps[3], 'dup makes pad 71 a copy of 70 and moves the rest down');
e.exec('remove 71'); ok(e.song.padCount === 76 && !e.song.pads[70].channels[0].steps[3] && e.song.pads[69].channels[0].steps[3], 'remove takes pad 71 out and moves the rest up');
const f = new Engine(); r = f.exec('ahead 3'); ok(!r.ok, 'ahead needs live mode: ' + r.out.join(' '));
const g = new Engine(); g.exec('snd kick'); g.exec('ch 1 1 at 1'); g.exec('pad 2'); g.exec('ch 1 1 at 2'); g.exec('live on'); g.exec('pad 1'); g.exec('play'); for (let i = 0; i < 64 * 3; i++) { g.stepTick(); }
const pl = g.songMode.pos + 1; g.exec('pad 2'); r = g.exec('next'); ok(r.ok && g.song.pad === pl + 1 && g.song.pads[pl].channels[0].steps[2] && g.song.padCount === 65, 'next puts a copy of the selected pad right after the playing pad (' + pl + ')');
const h = new Engine(); h.exec('stop'); h.exec('snd kick'); h.exec('ch 1 1 at 1'); ok(!h.playing, 'stopped to begin with'); h.exec('live on'); ok(h.playing && h.songMode && h.songMode.live, 'live on starts playing without pressing play');
for (let i = 0; i < 70; i++) { h.stepTick(); } ok(h.playPad >= 1, 'it plays'); h.exec('live off'); ok(!h.playing && !h.songMode, 'live off stops without pressing stop');
process.exit(bad ? 1 : 0);
