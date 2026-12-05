// placing a note: heard once when not live, silent in live mode
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const Engine = require('../engine.js'); let bad = 0;
function ok(c, m) { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
const e = new Engine(); let hits = 0; e.onEmit = null;
const orig = e.emit; e.emit = function (a) { if (a.type === 'hit') { hits++; } return orig.apply(this, arguments); };
e.exec('snd kick'); e.exec('keys on kick');
e.exec('keys note C4'); ok(hits === 1, 'a placed note plays once when not live');
e.exec('live on'); hits = 0; e.exec('keys note D4'); ok(hits === 0, 'a placed note is silent in live mode');
e.exec('live off'); e.exec('keys note E4'); ok(hits === 1, 'live off brings the preview back');
process.exit(bad ? 1 : 0);
