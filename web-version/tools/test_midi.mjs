// test_midi.mjs - MIDI players, held notes and pads started by keys, in headless Chrome with two pretend devices.   node tools/test_midi.mjs [screenshot.png]
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium } = require('playwright'); const here = path.dirname(fileURLToPath(import.meta.url));
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1500, height: 820 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { const ins = new Map([['a', { id: 'a', name: 'Keys' }], ['b', { id: 'b', name: 'Drum Pads' }]]); window.fakeMidi = ins; window.send = (d, ...b) => ins.get(d).onmidimessage({ data: new Uint8Array(b) }); navigator.requestMIDIAccess = () => Promise.resolve({ inputs: ins, onstatechange: null }); });
await page.goto('file://' + path.join(here, '..', 'index.html')); await page.waitForTimeout(400);
const type = async (t) => { await page.click('#synth1 input.geIn'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(60); };
const run = async (l, good = true) => { const r = await page.evaluate((x) => JSMM.engine.exec(x), l); ok(r.ok === good, l + ' -> ' + r.out.join(' ')); return r.out.join('\n'); };
const send = (...a) => page.evaluate((x) => window.send(...x), a);
const level = (ms) => page.evaluate(async (t) => { const a = JSMM.player.analyser, d = new Float32Array(a.fftSize); let m = 0; const e = performance.now() + t; while (performance.now() < e) { a.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); await new Promise((r) => setTimeout(r, 15)); } return m; }, ms);
const steps = (p, c) => page.evaluate(([a, b]) => { const e = JSMM.engine, h = e.song.pads[a - 1] && e.song.pads[a - 1].channels[b - 1], o = {}; for (const k in h ? h.steps : {}) { const x = h.steps[k], s = e.findSound(String(typeof x === 'object' ? x.s : x)); o[k] = s.wave === 'off' ? 'off' : s.name + ' ' + (x.n || ''); } return o; }, [p, c]);
await type('new'); await type('stop'); await type('chip all'); await type('snd lead chip'); await type('set lead sustain 15 release 2'); await type('snd bass saw'); await type('midi on'); await page.waitForTimeout(200);
ok(/1 Keys, 2 Drum Pads/.test(await run('midi')), 'the devices are listed'); await run('keys sound lead');
// jam
await send('a', 0x90, 69, 100); await page.waitForTimeout(900); ok((await level(200)) > 0.01, 'a held key sounds on'); await send('a', 0x80, 69, 0); await page.waitForTimeout(500); ok((await level(200)) < 0.001, 'let go: silent');
ok(!Object.keys(await steps(1, 1)).length, 'jam writes nothing');
await send('a', 0x90, 60, 90); await send('a', 0x90, 64, 90); await send('a', 0x90, 67, 90); await page.waitForTimeout(300); const three = await level(200); await send('a', 0x80, 60, 0); await send('a', 0x80, 64, 0); await page.waitForTimeout(400); const one = await level(200); await send('a', 0x90, 67, 0); await page.waitForTimeout(400);
ok(three > one * 1.3 && one > 0.005 && (await level(200)) < 0.001, 'a chord, key by key (' + three.toFixed(3) + ' ' + one.toFixed(3) + ')');
// step
await run('midi 1 sound lead'); await run('midi 1 to 10-12'); await run('midi 1 step');
for (const c of [[60, 64, 67], [62, 65, 69]]) { for (const k of c) await send('a', 0x90, k, 127); for (const k of c) await send('a', 0x80, k, 0); }
ok(JSON.stringify([await steps(1, 10), await steps(1, 11), await steps(1, 12)]) === '[{"1":"lead 60","2":"lead 62"},{"1":"lead 64","2":"lead 65"},{"1":"lead 67","2":"lead 69"}]', 'step: two chords over three channels ' + JSON.stringify([await steps(1, 10), await steps(1, 11), await steps(1, 12)]));
// rec, in time: a key pressed 20 ms after and 20 ms before a step is heard
await run('clear all'); await run('midi 1 to 10'); await run('midi 1 rec'); await run('play'); await page.waitForTimeout(400);
const r = await page.evaluate(async () => { const e = JSMM.engine, out = []; const at = async (step, off) => { for (;;) { const h = e.heard(), d = e.stepDuration(), p = h.tick % 64 + 1 + h.frac, w = step + off / d; if (p >= w && p < w + 0.6) break; await new Promise((q) => setTimeout(q, 2)); } }; const s0 = (e.heard().tick % 64) + 6; let ev = 0; const hit = JSMM.Synth; await at(s0, 0.02); window.send('a', 0x90, 60, 127); await at(s0 + 3, 0.02); window.send('a', 0x80, 60, 0); await at(s0 + 7, -0.02); window.send('a', 0x90, 72, 64); await at(s0 + 9, -0.02); window.send('a', 0x80, 72, 0); return s0; });
const got = await steps(1, 10); ok(got[r] === 'lead 60' && got[r + 3] === 'off' && got[r + 7] === 'lead 72' && got[r + 9] === 'off' && Object.keys(got).length === 4, 'rec: notes and note offs at the nearest step from ' + r + ' ' + JSON.stringify(got));
ok((await page.evaluate((s) => JSMM.engine.song.channels[9].steps[s].v, r)) === 1, 'velocity');
// live: device 2's keys start pads, device 1 writes into the selected pad, ahead of the one playing
await run('stop'); await run('clear all'); await run('mput 5 1 1 bass C3'); await run('midi 2 pads 36'); await run('midi 2 name drummer'); await run('pad 1'); await run('live on'); await page.waitForTimeout(300);
await send('b', 0x99, 40, 100); await page.waitForTimeout(80);
ok(await page.evaluate(() => JSMM.engine.playPad === 1 && JSMM.engine.song.pad === 2 && !!JSMM.engine.song.pads[1].channels[0].steps[1]), 'live: the fifth key puts a copy of pad 5 next');
await send('b', 0x99, 40, 100); await page.waitForTimeout(50); ok(await page.evaluate(() => !!JSMM.engine.song.pads[1].channels[0].steps[1] && !!JSMM.engine.song.pads[2].channels[0].steps[1]), 'the same key means the same pad, though the row has moved');
await run('pad 4'); await run('chip all'); await send('a', 0x90, 60, 127); await page.waitForTimeout(200); await send('a', 0x80, 60, 0); ok(Object.keys(await steps(4, 10)).length === 2 && !Object.keys(await steps(1, 10)).length, 'live: a recorded note goes to the selected pad ' + JSON.stringify([await steps(4, 10), await steps(1, 10)])); await run('live off');
// as commands: a table's object holds a note, and a performance is a script that plays again
await run('midi 1 jam'); await run('rec'); await run('press obj7 lead A4 0.9'); await page.waitForTimeout(500); ok((await level(150)) > 0.01, 'press holds a note'); await run('letgo obj7'); await send('b', 0x90, 100, 90); await send('b', 0x80, 100, 0); await run('rec stop');
const sc = await page.evaluate(() => JSMM.engine.song.script.map((x) => x.user + ': ' + x.cmd)); ok(sc.length === 4 && /press obj7 lead/.test(sc[0]) && /^drummer: press 2\.1\.100/.test(sc[2]) && /letgo/.test(sc[3]), 'rec keeps who played what ' + JSON.stringify(sc));
// a held note outlasts the song's end, a song starting under it, and ends with stop
await run('midi 1 clear'); await run('stop'); await page.waitForTimeout(300); await run('play'); await page.waitForTimeout(200); await run('press h lead A4 1'); await run('rewind'); await page.waitForTimeout(500); ok((await level(150)) > 0.01, 'held through a start'); await run('stop'); await page.waitForTimeout(400); ok((await level(150)) < 0.001, 'stop ends held notes');
// what goes wrong
await run('midi 1 to 70', false); await run('midi 1 fly', false); await run('midi x jam', false); await run('press a nosound', false); await run('mput 1 1 70 bass', false); await run('midi 1 clear');
await send('a', 0xC0, 0, 0); ok(await page.evaluate(() => JSMM.engine.keySound().name === JSMM.Engine.sortedSounds(JSMM.engine.song.sounds)[0].name), 'program change picks a sound');
ok(await page.evaluate(() => !/midi/i.test([].concat(JSMM.engine.exportData()).join(''))), 'nothing of it in the song file');
await run('midi step'); await run('pad 1'); if (process.argv[2]) { await page.waitForTimeout(200); await page.screenshot({ path: process.argv[2] }); }
await run('midi off'); const c0 = JSON.stringify(await steps(1, 1)); await send('a', 0x90, 60, 100); ok(JSON.stringify(await steps(1, 1)) === c0, 'midi off: not heard');
ok(!errors.length, 'page errors ' + errors.join(' | ')); await browser.close(); console.log(fails ? fails + ' of ' + n + ' MIDI checks FAILED' : 'all ' + n + ' MIDI checks passed'); process.exit(fails ? 1 : 0);
