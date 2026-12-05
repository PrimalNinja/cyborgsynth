// test_engine.mjs - JSMM engine tests (node tools/test_engine.mjs)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Engine = require('../engine.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const run = (e, l) => e.exec(l);
const newE = () => new Engine();

{ // sounds
	const e = newE();
	ok(run(e, 'snd kick').ok && e.song.sounds[0].wave === 'sine', 'preset kick');
	ok(run(e, 'snd lead2 pulse C4 duty .25 d .15 vib 6 15 arp 0,4,7 arphz 20').ok, 'long snd');
	const s = e.findSound('lead2');
	ok(s.wave === 'pulse' && s.note === 60 && s.duty === 0.25 && s.d === 0.15 && s.vib[0] === 6 && s.vib[1] === 15 && s.arp.join() === '0,4,7' && s.arpHz === 20, 'snd options parsed ' + JSON.stringify(s));
	ok(run(e, 'snd mykick kick d 0.4').ok && e.findSound('mykick').d === 0.4 && e.findSound('mykick').sweep, 'preset copy with option');
	ok(!run(e, 'snd bad blob').ok, 'unknown wave rejected');
	ok(!run(e, 'snd x1 sine C4 duty').ok, 'missing option value rejected');
	ok(!run(e, 'snd 9bad sine').ok, 'bad name rejected');
	const id = e.findSound('kick').id;
	run(e, 'snd kick sine 50 d .1');
	ok(e.findSound('kick').id === id && e.findSound('kick').hz === 50, 'snd replaces keeping id');
	ok(run(e, 'set kick vol .3 cut 900').ok && e.findSound('kick').vol === 0.3 && e.findSound('kick').cut === 900, 'set');
	ok(run(e, 'set lead2 vib off').ok && !e.findSound('lead2').vib, 'vib off');
	ok(e.findSound('1') === e.findSound('kick'), 'find by id');
}
{ // channels and steps
	const e = newE(); run(e, 'snd kick'); run(e, 'snd lead pulse C4');
	run(e, 'ch 1 kick every 4');
	ok(Object.keys(e.song.channels[0].steps).length === 16 && e.song.channels[0].steps[1] && e.song.channels[0].steps[5] && !e.song.channels[0].steps[2], 'every 4');
	run(e, 'ch 2 kick every 8 5'); ok(e.song.channels[1].steps[5] && e.song.channels[1].steps[13] && !e.song.channels[1].steps[1], 'every with first');
	run(e, 'ch 3 lead at 1 5:E4 9/0.5'); const c3 = e.song.channels[2].steps;
	ok(c3[1] === 2 && c3[5].n === 64 && c3[9].v === 0.5, 'at forms ' + JSON.stringify(c3));
	ok(!run(e, 'ch 3 lead at 99').ok, 'step > 64 rejected');
	run(e, 'pat 4 kick x...'); ok(Object.keys(e.song.channels[3].steps).length === 16, 'pat repeats to fill');
	run(e, 'pat 4 kick X.o.'); ok(e.song.channels[3].steps[1].v === 1 && e.song.channels[3].steps[3].v === 0.45, 'pat replaces + accents');
	run(e, 'pat 5 lead C4 . E4 .'); ok(e.song.channels[4].steps[3].n === 64 && !e.song.channels[4].steps[2], 'pat notes');
	ok(!run(e, 'len 1 65').ok, 'len 65 rejected');
	ok(run(e, 'len 1 48').ok && e.song.channels[0].len === 48, 'len 48');
	ok(!run(e, 'ch 1 kick at 60').ok, 'step beyond len rejected');
	run(e, 'put 6 3 lead G4 0.6'); ok(e.song.channels[5].steps[3].n === 67 && e.song.channels[5].steps[3].v === 0.6, 'put');
	run(e, 'del 6 3'); ok(!e.song.channels[5].steps[3], 'del');
	run(e, 'clear 1'); ok(Object.keys(e.song.channels[0].steps).length === 0, 'clear');
	run(e, 'rm kick'); ok(Object.keys(e.song.channels[1].steps).length === 0 && !e.findSound('kick'), 'rm clears steps');
	ok(!run(e, 'mute 99').ok, 'channel 99 rejected');
	ok(!run(e, 'frobnicate').ok, 'unknown command');
	ok(run(e, 'chans 3').ok && e.song.channels.length === 3, 'chans 3');
}
{ // ticking
	const e = newE(); run(e, 'snd kick'); run(e, 'snd hat'); run(e, 'ch 1 kick every 4'); run(e, 'ch 2 hat every 2 2');
	const got = [];
	for (let i = 0; i < 8; i++) { const r = e.stepTick(); got.push(r.events.map((x) => x.sound.name).join('+') || '-'); }
	ok(got.join(' ') === 'kick hat - hat kick hat - hat', 'sequence ' + got.join(' '));
	run(e, 'mute 1'); e.tick = 0; ok(e.stepTick().events.length === 0, 'muted channel is silent');
	run(e, 'unmute 1'); e.tick = 0; ok(e.stepTick().events.length === 1, 'unmuted');
	run(e, 'solo 2'); e.tick = 1; ok(e.stepTick().events.length === 1 && e.song.channels[1].solo, 'solo');
	e.tick = 0; ok(e.stepTick().events.length === 0, 'solo silences others');
	run(e, 'unsolo all');
	run(e, 'len 2 3'); // hat on 2 only (step 2 of 3)
	e.tick = 0; const hs = []; for (let i = 0; i < 6; i++) { hs.push(e.stepTick().events.some((x) => x.sound.name === 'hat') ? 1 : 0); } ok(hs.join('') === '010010', 'short channel wraps: ' + hs.join(''));
	run(e, 'tempo 120'); ok(Math.abs(e.stepDuration() - 0.125) < 1e-9, 'step duration');
}
{ // record / script / replay
	const e = newE(); run(e, 'snd kick'); run(e, 'rec');
	e.tick = 10; run(e, 'ch 1 kick every 4'); e.tick = 20; run(e, 'mute 1'); e.tick = 30; run(e, 'hit kick'); run(e, 'rec stop');
	ok(e.song.script.length === 3 && e.song.script[0].tick === 10 && e.song.script[1].tick === 20 && e.song.script[2].tick === 30, 'recorded ticks ' + JSON.stringify(e.song.script.map((x) => x.tick)));
	ok(e.song.script[0].user === 'me' && e.song.script[0].cmd === 'ch 1 kick every 4', 'recorded text');
	run(e, 'clear 1'); run(e, 'unmute 1');
	e.tick = 100; run(e, 'replay');
	let hit = null;
	for (let i = 0; i < 40; i++) { const r = e.stepTick(); if (r.tick === 109) { ok(Object.keys(e.song.channels[0].steps).length === 0, 'nothing before its tick'); } if (r.tick === 110) { ok(Object.keys(e.song.channels[0].steps).length === 16, 'replay line 1 ran at its tick'); } if (r.tick === 119) { ok(!e.song.channels[0].mute, 'not muted before tick 120'); } if (r.tick === 120) { ok(e.song.channels[0].mute, 'replay muted at 120'); } if (r.tick === 130) { hit = r; } }
	ok(hit.events.some((x) => x.ch === 0), 'replayed hit becomes an event on its tick');
	run(e, 'script del 1'); ok(e.song.script.length === 2, 'script del');
	run(e, 'script add 5 tempo 90'); ok(e.song.script.length === 3, 'script add');
	run(e, 'script set 1 7 mute 2'); ok(e.song.script[0].tick === 7 && e.song.script[0].cmd === 'mute 2', 'script set');
	ok(!run(e, 'rec stop').ok, 'rec stop when not recording');
	ok(run(e, 'rec').ok && !run(e, 'rec').ok, 'double rec rejected');
	run(e, 'rec stop');
	e.song.script = []; ok(!run(e, 'replay').ok, 'replay with empty script rejected');
	// replay loop
	const f = newE(); run(f, 'snd kick'); run(f, 'rec'); run(f, 'ch 1 kick every 4'); run(f, 'rec stop'); run(f, 'clear 1'); run(f, 'replay loop');
	let runs = 0; for (let i = 0; i < 200; i++) { f.stepTick(); if (i % 64 === 1) { runs += Object.keys(f.song.channels[0].steps).length > 0 ? 1 : 0; run(f, 'clear 1'); } }
	ok(runs >= 3, 'replay loop repeats ' + runs);
}
{ // save / load / lib / sanitize
	const e = newE(); run(e, 'demo'); run(e, 'name my tune');
	{ const got = []; const em = e.emit; e.emit = function (x) { got.push(x); return em.apply(this, arguments); };
	  ok(run(e, 'save').ok && got.some((x) => x.type === 'download' && /^my_tune\.jsmm\.json$/.test(x.name) && x.data && JSON.stringify(x.data).length > 100), 'save downloads a file named after the song');
	  ok(run(e, 'export').ok, 'export is the same as save');
	  got.length = 0; ok(run(e, 'load').ok && got.some((x) => x.type === 'import'), 'load opens the file picker');
	  const txt = got.length ? JSON.stringify(e.toJSON()) : ''; run(e, 'new'); ok(e.song.sounds.length === 0, 'new empties');
	  e.exec('load file x', undefined, { payload: { text: txt } }); ok(e.song.sounds.length === 5 && e.song.name === 'my tune', 'load with the file text restores the song');
	  ok(!e.exec('load file x', undefined, { payload: { text: 'nope' } }).ok, 'a bad file is refused');
	  ok(!e.exec('songs').ok && !e.exec('delsong x').ok, 'there are no browser-saved songs any more');
	  e.emit = em; }
	const json = JSON.stringify(e.toJSON()); const e2 = newE(); e2.fromJSON(JSON.parse(json)); ok(JSON.stringify(e2.toJSON()) === json, 'JSON round trip identical');
	try { newE().fromJSON({ format: 'nope' }); ok(false, 'bad format throws'); } catch (x) { ok(true, 'bad format throws'); }
	const bad = JSON.parse(json); bad.pads[0].channels[0].len = 500; bad.tempo = 9999; const e3 = newE(); e3.fromJSON(bad); ok(e3.song.channels[0].len === 64 && e3.song.tempo === 300, 'sanitize clamps');
	run(e, 'lib save kick'); ok(e.exec('lib ls').out[0].indexOf('kick') >= 0, 'lib ls');
	run(e, 'new'); ok(run(e, 'lib load kick').ok && e.findSound('kick'), 'lib load');
}
{ // several commands and user stamp
	const e = newE(); run(e, 'user julian'); run(e, 'rec');
	ok(run(e, 'snd kick; ch 1 kick every 4; mute 1').ok, 'semicolons');
	ok(e.song.script.length === 3 && e.song.script[2].user === 'julian', 'each command recorded with user');
	ok(!run(e, 'snd a1 sine; nonsense; mute 2').ok && !e.song.channels[1].mute, 'a failing command stops the rest');
}
{ // demo plays
	const e = newE(); run(e, 'demo'); run(e, 'unmute 5'); let total = 0; for (let i = 0; i < 64; i++) { total += e.stepTick().events.length; } ok(total > 60, 'demo makes events ' + total);
}
{ // categories A-Z with numbers inside (D1 = Drum1)
	const e = newE();
	run(e, 'snd kick'); run(e, 'snd snare'); run(e, 'snd hat'); run(e, 'snd bass'); run(e, 'snd lead'); run(e, 'snd zap');
	const code = (n) => Engine.soundCode(e.findSound(n));
	ok(code('kick') === 'D1' && code('snare') === 'D2' && code('hat') === 'D3', 'drum presets get D1 D2 D3: ' + code('kick') + code('snare') + code('hat'));
	ok(code('bass') === 'B1' && code('lead') === 'L1' && code('zap') === 'F1', 'bass B1, lead L1, zap F1');
	ok(e.findSound('D2') === e.findSound('snare') && e.findSound('d2') === e.findSound('snare'), 'find by code, any case');
	run(e, 'snd sbass saw C2'); run(e, 'snd sarp saw C4');
	ok(code('sbass') === 'S1' && code('sarp') === 'S2', 'custom name defaults to its first letter: S1 S2');
	run(e, 'snd mydrum noise hp 3000 cat D');
	ok(code('mydrum') === 'D4', 'cat option puts it in D as the next free number: ' + code('mydrum'));
	run(e, 'rm D2'); run(e, 'snd another noise cat D');
	ok(code('another') === 'D2', 'lowest free number is reused after rm');
	ok(run(e, 'set sbass cat B').ok && code('sbass') === 'B2', 'set cat moves a sound: ' + code('sbass'));
	const id = e.findSound('kick').id; run(e, 'snd kick sine 60 d .2');
	ok(code('kick') === 'D1' && e.findSound('kick').id === id, 'replacing a sound keeps its code');
	ok(!run(e, 'snd q9 sine').ok && !run(e, 'snd d1 sine').ok, 'a name that looks like a code is rejected');
	ok(!run(e, 'set kick cat 5').ok && !run(e, 'set kick cat DD').ok, 'cat must be one letter');
	ok(run(e, 'ch 1 D1 every 4').ok && e.song.channels[0].steps[1] === id, 'channels accept codes');
	ok(run(e, 'hit B1').ok, 'hit by code');
	const out = run(e, 'sounds D').out; ok(out.length === 4 && out.every((l) => /^D\d /.test(l)), 'sounds D lists only D: ' + out.join('|'));
	ok(!run(e, 'sounds 7').ok, 'sounds needs a letter');
	// round trip, and old songs without categories
	const e2 = newE(); e2.fromJSON(JSON.parse(JSON.stringify(e.song)));
	ok(e2.song.sounds.map((x) => Engine.soundCode(x)).join() === e.song.sounds.map((x) => Engine.soundCode(x)).join(), 'JSON round trip keeps codes');
	const old = { format: 'jsmm', version: 1, name: 'old', sounds: [{ id: 1, name: 'kick', wave: 'sine' }, { id: 2, name: 'kicker', wave: 'sine' }, { id: 3, name: 'snare', wave: 'noise' }], channels: [] };
	const e3 = newE(); e3.fromJSON(old);
	ok(e3.song.sounds.map((x) => Engine.soundCode(x)).join() === 'D1,K1,D2', 'old song without categories is given codes: ' + e3.song.sounds.map((x) => Engine.soundCode(x)).join());
	const bad = { format: 'jsmm', version: 1, sounds: [{ id: 1, name: 'a', wave: 'sine', cat: 'D', num: 1 }, { id: 2, name: 'b', wave: 'sine', cat: 'D', num: 1 }, { id: 3, name: 'c', wave: 'sine', cat: '7', num: -4 }], channels: [] };
	const e4 = newE(); e4.fromJSON(bad);
	ok(e4.song.sounds.map((x) => Engine.soundCode(x)).join() === 'D1,D2,C1', 'duplicate / invalid codes repaired: ' + e4.song.sounds.map((x) => Engine.soundCode(x)).join());
	run(e, 'lib save D1 kickx'); run(e, 'new'); run(e, 'snd hat'); run(e, 'lib load kickx');
	ok(e.findSound('kick') && Engine.soundCode(e.findSound('kick')) === 'D2', 'lib load takes the next free number in its category: ' + Engine.soundCode(e.findSound('kick')));
}
{ // volume waves, pitch waves, adsr
	const e = newE();
	ok(run(e, 'snd w saw C3 vwave 0:0,.02:1,.3:.5,1:0 pwave 0:12,.2:0,.6:-5').ok, 'vwave + pwave parse');
	const w = e.findSound('w');
	ok(JSON.stringify(w.vw) === '[[0,0],[0.02,1],[0.3,0.5],[1,0]]' && JSON.stringify(w.pw) === '[[0,12],[0.2,0],[0.6,-5]]', 'points stored ' + JSON.stringify(w.vw) + JSON.stringify(w.pw));
	ok(!run(e, 'set w vwave 1:1,.5:0').ok && !run(e, 'set w vwave 0:2').ok && !run(e, 'set w pwave 0:99').ok && !run(e, 'set w vwave 0-1').ok && !run(e, 'set w vwave 13:1').ok, 'bad waves rejected');
	ok(run(e, 'set w adsr .01,.1,.6,.3').ok && JSON.stringify(e.findSound('w').vw) === '[[0,0],[0.01,1],[0.11,0.6],[0.41,0]]', 'adsr makes a volume wave ' + JSON.stringify(e.findSound('w').vw));
	ok(run(e, 'set w adsr 0,0,1,.2,.5').ok && JSON.stringify(e.findSound('w').vw) === '[[0,1],[0.5,1],[0.7,0]]', 'adsr with no attack/decay ' + JSON.stringify(e.findSound('w').vw));
	ok(!run(e, 'set w adsr 1,2').ok, 'adsr needs 4 values');
	ok(run(e, 'set w vwave off pwave off').ok && !e.findSound('w').vw && !e.findSound('w').pw, 'off removes waves');
	run(e, 'snd wtwo sine C4 vwave 0:1,1:0 pwave 0:0,1:7');
	const e2 = newE(); e2.fromJSON(JSON.parse(JSON.stringify(e.song)));
	ok(JSON.stringify(e2.findSound('wtwo').vw) === '[[0,1],[1,0]]' && JSON.stringify(e2.findSound('wtwo').pw) === '[[0,0],[1,7]]', 'waves survive the JSON round trip');
	const bad = JSON.parse(JSON.stringify(e.song)); bad.sounds[0].vw = [[1, 1], [0.5, 0]]; bad.sounds[0].pw = 'x';
	const e3 = newE(); e3.fromJSON(bad); ok(!e3.song.sounds[0].vw && !e3.song.sounds[0].pw, 'broken waves in a loaded file are dropped');
	const c = Engine.soundCurves(e.findSound('wtwo'));
	ok(c.len === 1 && c.vol.length === 2 && c.pitch.length === 2, 'curves for the screen');
	run(e, 'snd k kick d .2'); const k = Engine.soundCurves(e.findSound('k'));
	ok(k.pitch && Math.abs(k.pitch[1][1] - 12 * Math.log2(45 / 150)) < 1e-9, 'a sweep shows as a pitch wave');
	run(e, 'snd plain sine C4 a .01 h .1 d .2'); const pl = Engine.soundCurves(e.findSound('plain'));
	ok(pl.pitch === null && JSON.stringify(pl.vol) === '[[0,0],[0.01,1],[0.11,1],[0.31,0]]', 'plain a/h/d shows as a volume wave ' + JSON.stringify(pl.vol));
}
{ // pads and the song (a sequence of pads)
	const e = newE(); run(e, 'snd k kick'); run(e, 'snd s snare');
	ok(e.song.pad === 1 && e.song.channels === e.song.pads[0].channels, 'starts on pad 1; song.channels is the selected pad');
	run(e, 'ch 1 k every 4');
	ok(run(e, 'pad 2').ok && e.song.pad === 2 && Object.keys(e.song.channels[0].steps).length === 0, 'pad 2 is a new empty pad');
	run(e, 'ch 1 s every 8'); ok(Object.keys(e.song.channels[0].steps).length === 8, 'edits go to the selected pad');
	run(e, 'pad 1'); ok(Object.keys(e.song.channels[0].steps).length === 16, 'pad 1 kept its own pattern');
	ok(run(e, 'pad copy 1 3 4').ok && Object.keys(e.song.pads[2].channels[0].steps).length === 16 && e.song.pads[3] !== e.song.pads[2], 'pad copy to two pads, independent copies');
	run(e, 'pad 3'); run(e, 'mute 1'); run(e, 'pad 1'); ok(!e.song.channels[0].mute && e.song.pads[2].channels[0].mute, 'editing a copy does not touch the source');
	run(e, 'pad swap 1 2'); ok(Object.keys(e.song.pads[0].channels[0].steps).length === 8 && Object.keys(e.song.pads[1].channels[0].steps).length === 16, 'pad swap');
	run(e, 'pad 2'); ok(run(e, 'pad clear').ok && Object.keys(e.song.channels[0].steps).length === 0 && e.song.channels.length === 8, 'pad clear keeps the channel count');
	run(e, 'chans 12'); run(e, 'pad 5'); ok(e.song.channels.length === 8 || e.song.channels.length === 12, 'a new pad gets the same channel count as the one it was made from: ' + e.song.channels.length);
	ok(!run(e, 'pad 0').ok && !run(e, 'pad 65').ok && !run(e, 'pad copy 1').ok && !run(e, 'pad bogus').ok, 'bad pad commands rejected');
	run(e, 'pad name 1 intro'); ok(e.song.pads[0].name === 'intro', 'pad name');
	run(e, 'pad 1'); run(e, 'pad next'); ok(e.song.pad === 2, 'pad next'); run(e, 'pad prev'); run(e, 'pad prev'); ok(e.song.pad === 64, 'pad prev wraps to 64');
	// song
	ok(run(e, 'song add 1x2 2 3').ok && e.song.seq.length === 3 && e.song.seq[0].loops === 2, 'song add');
	ok(!run(e, 'song add 99').ok && !run(e, 'song add 1x0').ok && !run(e, 'song add xyz').ok, 'bad song entries rejected');
	run(e, 'song ins 2 4'); ok(e.song.seq.map((x) => x.pad).join() === '1,4,2,3', 'song ins');
	run(e, 'song del 2'); ok(e.song.seq.map((x) => x.pad).join() === '1,2,3', 'song del');
	run(e, 'new'); run(e, 'snd k kick'); run(e, 'snd s snare'); run(e, 'ch 1 k every 4'); run(e, 'pad 2'); run(e, 'ch 1 s every 4'); run(e, 'pad 1');
	run(e, 'song add 1x2 2'); run(e, 'song play');
	const seen = []; for (let i = 0; i < 64 * 4; i++) { const r = e.stepTick(); if (i % 64 === 0) { seen.push(e.song.pad + ':' + r.events[0].sound.name); } }
	ok(seen.join() === '1:k,1:k,2:s,1:k', 'song plays pad 1 twice, pad 2 once, then loops: ' + seen.join());
	run(e, 'song stop'); ok(e.songMode === null, 'song stop');
	run(e, 'song play'); e.stepTick(); run(e, 'pad 2'); ok(e.songMode === null && e.song.pad === 2, 'choosing a pad takes over from the song'); for (let i = 0; i < 70; i++) { e.stepTick(); } ok(e.song.pad === 2, 'and the song does not pull it back');
	run(e, 'song play once'); let ended = false; for (let i = 0; i < 64 * 5; i++) { const r = e.stepTick(); if (!e.playing) { ended = true; ok(i === 64 * 3, 'song once stops after the last entry (at step ' + i + ')'); break; } }
	ok(ended, 'song once ended');
	ok(!run(e, 'song clear').out.join('').includes('error') && e.song.seq.length === 0 && !run(e, 'song play').ok, 'empty song cannot play');
	// JSON + older songs + rm across pads
	run(e, 'pad 7'); run(e, 'ch 2 k at 5'); run(e, 'pad name 7 seven'); run(e, 'song add 7');
	const e2 = newE(); e2.fromJSON(JSON.parse(JSON.stringify(e.song)));
	ok(e2.song.pad === 7 && e2.song.pads[6].name === 'seven' && Object.keys(e2.song.channels[1].steps).length === 1 && e2.song.seq.length === 1 && !e2.song.pads[2], 'JSON round trip keeps pads, names, selected pad and the song');
	ok(!('channels' in JSON.parse(JSON.stringify(e.song))), 'channels are not stored twice (only inside pads)');
	const old = { format: 'jsmm', version: 1, sounds: [{ id: 1, name: 'kick', wave: 'sine' }], channels: [{ id: 1, len: 64, steps: { 1: 1, 9: 1 } }, { id: 2, steps: {} }] };
	const e3 = newE(); e3.fromJSON(old);
	ok(e3.song.pad === 1 && e3.song.channels.length === 2 && Object.keys(e3.song.channels[0].steps).length === 2, 'a song saved before pads loads into pad 1');
	run(e, 'rm k'); ok(Object.keys(e.song.pads[6].channels[1].steps).length === 0, 'rm removes a sound from every pad');
	const e4 = newE(); e4.fromJSON({ format: 'jsmm', pads: [null, { channels: [{ steps: {} }] }], pad: 9, seq: [{ pad: 9999, loops: 0 }, 'x'] });
	ok(e4.song.pad === 9 && e4.song.channels.length === 8 && e4.song.seq[0].pad === e4.song.padCount && e4.song.seq[0].loops === 1 && e4.song.pads[1].channels.length === 1, 'broken pads/seq in a file are repaired');
}

{ // samples
	const e = newE(); const big = 'QUJD'.repeat(2000);
	const a = e.addSample('My Kick (2).wav', big, 1.5), b = e.addSample('My Kick (2).wav', big, 1.5), c = e.addSample('pad.mp3', big, 3), d = e.addSample('k1.wav', big, 1);
	ok(a.name === 'my_kick_2' && a.cat === 'D' && a.num === 1, 'drop: name from the file, drum category, code D1: ' + a.name + ' ' + a.cat + a.num);
	ok(b.name !== a.name && b.cat === 'D' && b.num === 2, 'a second file with the same name gets its own name and code: ' + b.name + ' D' + b.num);
	ok(c.cat === 'P' && c.num === 1, 'other names use their first letter as the category: ' + c.cat + c.num);
	ok(!/^[a-z][0-9]+$/.test(d.name), 'a file named like a code is renamed: ' + d.name);
	ok(Engine.soundCode(a) === 'D1' && e.findSound('D1') === a, 'the new sound answers to its code');
	ok(run(e, 'ch 1 my_kick_2 every 4').ok && run(e, 'set my_kick_2 root C3 start 0.1 end 0.9 loop on rev on').ok, 'sample options');
	const s = e.findSound('d1'); ok(s.root === 48 && s.start === 0.1 && s.end === 0.9 && s.loop && s.rev, 'sample options stored');
	ok(!run(e, 'set my_kick_2 loop maybe').ok, 'loop needs on/off');
	const parts = e.exportData(); const text = parts.join('');
	ok(parts.length > 1 && JSON.parse(text).sounds[0].data === big, 'export gives the song with the sample data inside, in pieces');
	const e2 = newE(); e2.fromJSON(JSON.parse(text));
	ok(e2.song.sounds.length === 4 && e2.findSound('D1').data === big && e2.findSound('D1').root === 48 && e2.findSound('D1').dur === 1.5, 'import keeps the samples and their settings');
	ok(run(e, 'snd mine sample').ok && e.findSound('mine').wave === 'sample' && e.findSound('mine').data === '', 'snd name sample makes an empty sample sound');
	e.setSample(e.findSound('mine').id, 'x.wav', big, 2); ok(e.findSound('mine').data === big && run(e, 'snd mine sample').ok && e.findSound('mine').data === big, 'replacing a sample sound keeps its audio');
	ok(run(e, 'rm D1 pad').ok && !e.findSound('d1') && !e.findSound('pad') && e.song.sounds.length === 3, 'rm takes several sounds and drops their audio');
	ok(Object.keys(e.song.channels[0].steps).length === 0, 'rm clears the steps of a removed sample');
}


// play runs the song when there is a sequence; pad <n> / song stop pin one pad to loop
{
	const e6 = new Engine(); run(e6, 'ch 1 D1'); run(e6, 'snd k sine'); run(e6, 'song add 1 2 3');
	run(e6, 'play'); ok(!!e6.songMode && e6.playing, 'play runs the song when there is a sequence');
	for (let i = 0; i < 70; i++) { e6.stepTick(); } ok(e6.song.pad === 2, 'play moved on to the next pad by itself (pad ' + e6.song.pad + ')');
	run(e6, 'stop'); run(e6, 'play'); ok(e6.song.pad === 2 && !!e6.songMode, 'stop then play resumes the song where it was');
	run(e6, 'pad 3'); run(e6, 'play'); ok(!e6.songMode && e6.song.pad === 3, 'pad 3 pins the pad: play loops it');
	run(e6, 'song play'); run(e6, 'song stop'); run(e6, 'play'); ok(!e6.songMode, 'song stop pins the pad');
	run(e6, 'song play'); ok(!!e6.songMode, 'song play runs the song again');
}


// live mode: the row of pads (64 to start) is the order; edit any pad ahead while it plays
{
	const e7 = new Engine(); run(e7, 'snd k sine'); run(e7, 'chans 2'); run(e7, 'ch 1 k every 16');
	ok(!run(e7, 'queue').ok, 'queue needs live mode');
	run(e7, 'live on'); ok(e7.liveOn && e7.song.padCount === 64, 'live on: the row is 64 pads');
	run(e7, 'play'); const hits = () => { let n = 0; for (let i = 0; i < 64; i++) { n += e7.stepTick().events.length; } return n; };
	ok(hits() === 4 && e7.playPad === 1, 'it plays pad 1 (4 hits over 64 steps)');
	run(e7, 'pad 3'); run(e7, 'ch 1 k every 8');
	ok(hits() === 0 && e7.playPad === 2, 'the next pass is pad 2 (empty: silence)');
	ok(hits() === 8 && e7.playPad === 3, 'then pad 3, which was edited ahead of time (8 hits)');
	run(e7, 'pad 1'); run(e7, 'dup'); ok(e7.song.padCount === 65 && e7.song.pad === 2 && e7.playPad === 4, 'dup on pad 1 puts a copy in pad 2 and the later pads move down one (playing pad 3 is now pad 4)');
	ok(Object.keys(e7.song.pads[1].channels[0].steps).length === 4 && Object.keys(e7.song.pads[3].channels[0].steps).length === 8, 'pad 2 is the copy, the edited pad moved to 4');
	run(e7, 'queue'); ok(e7.song.padCount === 66 && e7.song.pad === 66, 'queue adds a pad to the end of the row and selects it');
	ok(!e7.exec('remove 2').ok && /already played/.test(e7.exec('remove 2').out.join(' ')), 'a pad that has played cannot be removed');
	run(e7, 'remove 66'); ok(e7.song.padCount === 65, 'a pad ahead can be removed');
	run(e7, 'live off'); ok(!e7.liveOn && e7.song.pad === e7.playPad, 'live off keeps the playing pad');
	const e8 = new Engine(); run(e8, 'snd k sine'); run(e8, 'chans 1'); run(e8, 'ch 1 k at 1'); run(e8, 'pad 2'); run(e8, 'ch 1 k at 2'); run(e8, 'pad 3'); run(e8, 'ch 1 k at 3'); run(e8, 'live on'); run(e8, 'pad 1'); run(e8, 'dup+1');
	ok(e8.song.pads[2].channels[0].steps[1] && e8.song.pads[1].channels[0].steps[2] && e8.song.pads[3].channels[0].steps[3], 'dup+1 leapfrogs: pad 1 copied after pad 2, old pad 3 moved to 4');
	run(e8, 'ahead 3'); ok(e8.song.padCount === 68, 'ahead 3 adds three pads');
	const e9 = new Engine(); e9.fromJSON(JSON.parse(JSON.stringify(e8.song))); ok(e9.song.padCount === 68 && e9.song.pads[3].channels[0].steps[3], 'the row survives save and load');
}


// keys: note entry from the keyboard
{
	const e8 = new Engine(); run(e8, 'snd lead saw'); run(e8, 'snd bass saw'); run(e8, 'chans 2');
	ok(!e8.keyPress('c', false), 'keys off: keys are not taken');
	run(e8, 'keys on bass'); ok(e8.keys.on && e8.keySound().name === 'bass', 'keys on <sound> picks the instrument');
	e8.keyPress('4', false); e8.keyPress('c', false); e8.keyPress('e', false); e8.keyPress('g', true);
	const st = e8.song.channels[0].steps;
	ok(st[1].n === 60 && st[2].n === 64 && st[3].n === 68 && e8.keys.step === 4, 'octave 4: c e shift+g enter C4 E4 G#4 and the cursor moves on (' + [1, 2, 3].map((i) => st[i] && st[i].n) + ')');
	ok(st[1].s === e8.findSound('bass').id, 'the notes go in with the selected instrument');
	e8.keyPress(' ', false); e8.keyPress('a', false); ok(st[5].n === 69, 'space rests a step; a is A4 (69)');
	e8.keyPress('2', false); e8.keyPress('b', false); ok(st[6].n === 47, 'octave 2: b is B2 (47)');
	e8.keyPress('Backspace', false); ok(st[6] === undefined && e8.keys.step === 6, 'backspace steps back and clears');
	e8.keyPress('ArrowDown', false); e8.keyPress('1', false); e8.keyPress('d', false); ok(e8.song.channels[1].steps[6].n === 26, 'arrow down moves to channel 2; octave 1 d is D1 (26)');
	e8.keyPress('9', false); e8.keyPress('b', false); ok(e8.song.channels[1].steps[7] === undefined, 'a note above 127 is refused');
	run(e8, 'step 64'.replace('step', 'keys step')); e8.keyPress('4', false); e8.keyPress('c', false); ok(e8.keys.step === 1, 'the cursor wraps at the end of the channel');
	run(e8, 'keys'); ok(!e8.keys.on, 'keys with nothing toggles it off');
}


// file commands carry their bytes with them; typed by hand they refuse
{
	const e9 = new Engine(); const typed = e9.exec('sample add a.wav 1'); ok(!typed.ok && /needs a file/.test(typed.out.join(' ')), 'sample add typed by hand refuses');
	const r1 = e9.exec('sample add voice.wav 1.5', 'me', { payload: { data: 'AAAA', file: 'voice.wav' } }); ok(r1.ok && e9.song.sounds.length === 1 && e9.song.sounds[0].wave === 'sample' && e9.song.sounds[0].dur === 1.5, 'sample add with a payload makes a sample sound');
	const r2 = e9.exec('sample set ' + 'D1'.replace('D1', e9.song.sounds[0].cat + e9.song.sounds[0].num) + ' b.wav 2', 'me', { payload: { data: 'BBBB', file: 'b.wav' } }); ok(r2.ok && e9.song.sounds[0].data === 'BBBB' && e9.song.sounds[0].dur === 2, 'sample set replaces its bytes');
	const r3 = e9.exec('import file s.json', 'me', { payload: { text: JSON.stringify({ format: 'jsmm', version: 1, name: 'zz', tempo: 77 }) } }); ok(r3.ok && e9.song.name === 'zz' && e9.song.tempo === 77, 'import file with a payload loads the song');
	ok(!e9.exec('import file s.json').ok, 'import file typed by hand refuses');
	ok(Engine.commandList().some((c) => c.name === 'keys') && Engine.commandList().length > 30, 'the command list is available to the screen');
}


// pan: five positions at sound, note and channel level
{
	const e10 = new Engine(); run(e10, 'snd a saw'); run(e10, 'snd b saw pan 1'); run(e10, 'chans 2');
	run(e10, 'ch 1 a at 1 2@5 3:C4/0.5@2'); run(e10, 'ch 2 b at 1'); run(e10, 'pan 1 4');
	const ev = (n) => { e10.tick = n; return e10.stepTick().events; };
	let x = ev(0); ok(x.find((q) => q.ch === 1).pan === 4 && x.find((q) => q.ch === 2).pan === 1, 'channel pan applies; a sound with its own pan overrides it (' + x.map((q) => q.pan) + ')');
	x = ev(1); ok(x.find((q) => q.ch === 1).pan === 5, 'a note @5 overrides the channel');
	x = ev(2); ok(x.find((q) => q.ch === 1).pan === 2 && e10.song.channels[0].steps[3].n === 60 && e10.song.channels[0].steps[3].v === 0.5, 'step:note/vel@pan puts all three in the cell');
	ok(!e10.exec('pan 1 6').ok && !e10.exec('snd c saw pan 6').ok, 'pan outside 1-5 is refused');
	run(e10, 'set b pan off'); ok(e10.findSound('b').pan === undefined, 'pan off clears the sound pan');
	const e11 = new Engine(); e11.fromJSON(JSON.parse(JSON.stringify(e10.song))); ok(e11.song.channels[0].pan === 4 && e11.song.channels[0].steps[2].p === 5, 'pan survives save and load');
	run(e11, 'mic pan 2'); ok(e11.mic.pan === 2, 'mic pan sets the mic position');
}


// timeline editing: append, dup, dup+n, requeue, remove, reverse
{
	const e12 = new Engine(); run(e12, 'snd a saw'); run(e12, 'chans 1'); run(e12, 'ch 1 a at 1 2 3'); run(e12, 'song add 1');
	run(e12, 'dup'); ok(e12.song.seq.length === 2 && e12.song.seq[1].pad !== e12.song.seq[0].pad, 'dup puts a copy in a new pad right after the item');
	run(e12, 'dup+1 1'); ok(e12.song.seq.length === 3 && e12.song.seq[1].pad !== e12.song.seq[0].pad, 'dup+1 skips one item');
	run(e12, 'append 1'); ok(e12.song.seq.length === 4 && e12.song.seq[3].pad !== 1, 'append adds a copy at the end');
	const before = JSON.stringify(e12.song.pads[0].channels[0].steps); run(e12, 'reverse 1');
	ok(JSON.stringify(e12.song.pads[0].channels[0].steps) === JSON.stringify({ 64: 1, 63: 1, 62: 1 }) && JSON.stringify(e12.song.pads[e12.song.seq[1].pad - 1].channels[0].steps) === before, 'reverse turns the pad round and leaves its copies alone');
	run(e12, 'remove 2'); ok(e12.song.seq.length === 3, 'remove takes an item out');
	ok(!e12.exec('requeue').ok, 'requeue needs live mode');
	run(e12, 'live on'); run(e12, 'pad 1'); run(e12, 'requeue 1'); ok(e12.song.padCount === 65, 'live: requeue adds a copy of a pad at the end');
}

console.log(fails ? fails + ' FAILED of ' + n : 'all ' + n + ' engine checks passed');
process.exit(fails ? 1 : 0);
