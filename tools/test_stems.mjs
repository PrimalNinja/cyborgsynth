// loads a stems song (long samples + tempo map), runs the engine through it, checks the song length in seconds and when each stem starts
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const Engine = require('../engine.js');
const file = process.argv[2];
const e = new Engine(); e.fromJSON(JSON.parse(fs.readFileSync(file, 'utf8')));
e.exec('song play once');
let secs = 0, starts = [], n = 0, at1483 = 0;
while (e.playing && n < 20000) {
	const r = e.stepTick();
	if (r.events.length) { starts.push([+secs.toFixed(3), r.events.length]); }
	secs += e.stepDuration(); n++; if (n === 1483) { at1483 = secs; }
}
console.log('steps', n, 'seconds at step 1483', at1483.toFixed(3), 'start events', JSON.stringify(starts), 'tempo restored', e.song.tempo);
const ok = Math.abs(at1483 - 197.36) < 0.15 && e.song.tempo === 120 && starts.length === 1 && starts[0][1] === e.song.sounds.length;
console.log(ok ? 'stems song OK' : 'stems song FAIL'); process.exit(ok ? 0 : 1);
