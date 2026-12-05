// test_gui.mjs - everything the screen does is a command line: clicks, keys, file picks and drops all show in the console as commands
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url'; import fs from 'fs';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const type = async (t) => { await page.click('#synth1 input.geIn'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(120); };
const log = () => page.evaluate(() => document.querySelector('#synth1 .geLog').innerText);
const E = (f) => page.evaluate(f);
// a copy of every line the engine runs, so we can prove each state change came through exec
await page.evaluate(() => { window.__lines = []; const ex = JSMM.engine.exec; JSMM.engine.exec = function (l, u, o) { window.__lines.push(l); return ex.call(this, l, u, o); }; });
const lines = () => E(() => window.__lines.slice());
await type('new'); await type('chans 3'); await type('snd lead saw'); await type('snd bass tri');
// header: tempo and play
const t0 = await E(() => JSMM.engine.song.tempo);
await page.click('#synth1 .geTop .gsTb[data-cmd^="tempo"] >> nth=1'); await page.waitForTimeout(150);
ok(await E(() => JSMM.engine.song.tempo) === t0 + 5 && /tempo \d+/.test(await log()), 'the header + sends a tempo command (' + t0 + ' -> ' + await E(() => JSMM.engine.song.tempo) + ')');
const was = await E(() => JSMM.engine.playing);
await page.click('#synth1 .geTop .gsTb[data-cmd="' + (was ? 'stop' : 'play') + '"]'); await page.waitForTimeout(150);
ok(await E(() => JSMM.engine.playing) === !was, 'the header play/stop button sends ' + (was ? 'stop' : 'play'));
await page.click('#synth1 .geTop .gsTb[data-cmd="' + (was ? 'play' : 'stop') + '"]'); await page.waitForTimeout(150);
ok(await E(() => JSMM.engine.playing) === was, 'and the other way');
// commands panel
await page.click('#synth1 .geCmds .gsCb[data-cmd="rewind"]'); await page.waitForTimeout(100);
ok((await lines()).includes('rewind'), 'a quick button runs its command');
await page.click('#synth1 .geCmds .gsCb.gsArg[data-ins="tempo"]'); await page.waitForTimeout(100);
ok(await E(() => document.querySelector('#synth1 input.geIn').value === 'tempo '), 'a command that needs a value goes into the command line');
await page.fill('#synth1 input.geIn', ''); 
await page.click('#synth1 .geCmds .gsCb[data-cmd="mic monitor 3"]'); await page.waitForTimeout(100);
ok(await E(() => JSMM.engine.mic.monitor === 3), 'the monitor 3 button sets the monitor level');
// grouped buttons
const groups = await E(() => Array.from(document.querySelectorAll('#synth1 .geCmds .gsGrp')).map((x) => x.textContent));
ok(['playback', 'editing', 'live editing', 'microphone', 'effects', 'envelopes'].every((w) => groups.some((x) => x.indexOf(w) === 0)), 'the buttons are in groups: ' + groups.join(' | '));
await page.click('#synth1 .geCmds .gsCb[data-cmd="mic test"]'); await page.waitForTimeout(200);
ok((await lines()).includes('mic test'), 'the microphone group has a test button');
await page.click('#synth1 .geCmds .gsCb[data-cmd="mic test"]'); await page.waitForTimeout(200);
await page.click('#synth1 .geSnds li:nth-child(1)'); await page.waitForTimeout(100);
await page.click('#synth1 .geCmds .gsCb[data-cmd="set {s} pan 1"]'); await page.waitForTimeout(100);
ok((await lines()).some((l) => /^set \w+ pan 1$/.test(l)) && await E(() => JSMM.engine.keySound().pan === 1), 'an envelopes button changes the selected sound through a set command');
await page.click('#synth1 .geCmds .gsCb[data-cmd="set {s} cut 1200"]'); await page.waitForTimeout(100);
ok(await E(() => JSMM.engine.keySound().cut === 1200), 'an effects button sets low-pass on the selected sound');
await page.click('#synth1 .geCmds .gsCb[data-cmd="dup"] >> nth=0'); await page.waitForTimeout(100);
// sounds: click = keys sound + hit
await page.click('#synth1 .geSnds li:nth-child(2)'); await page.waitForTimeout(100);
ok((await lines()).some((l) => /^keys sound \d+; hit \d+$/.test(l)), 'clicking a sound sends keys sound + hit');
// lanes: M, click, dbl click
const lb = await E(() => { const r = document.querySelector('#synth1 .geLanes').getBoundingClientRect(); return { x: r.left, y: r.top }; });
await page.mouse.click(lb.x + 32, lb.y + 27); await page.waitForTimeout(100);
ok(await E(() => JSMM.engine.song.channels[0].mute) && (await lines()).includes('mute 1'), 'clicking M on a channel sends mute 1');
await page.mouse.click(lb.x + 32, lb.y + 27); await page.waitForTimeout(100);
ok(await E(() => !JSMM.engine.song.channels[0].mute) && (await lines()).includes('unmute 1'), 'clicking M again sends unmute 1');
await page.mouse.dblclick(lb.x + 300, lb.y + 8 + 44 + 10); await page.waitForTimeout(150);
ok(await E(() => Object.keys(JSMM.engine.song.channels[1].steps).length === 1) && (await lines()).some((l) => /^ch 2 \w+ at \d+$/.test(l)), 'double-clicking a step places the keys sound there with a ch command');
await page.mouse.dblclick(lb.x + 300, lb.y + 8 + 44 + 10); await page.waitForTimeout(150);
ok(await E(() => Object.keys(JSMM.engine.song.channels[1].steps).length === 0) && (await lines()).some((l) => /^del 2 \d+$/.test(l)), 'double-clicking it again clears it with del');
// keys: each key is a command in the console
if (!await E(() => JSMM.engine.keys.on)) { await page.click('#synth1 .geBtnKeys'); }
await page.keyboard.press('4'); await page.keyboard.press('c'); await page.keyboard.press('e'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
const L1 = await lines(), lg = await log();
ok(L1.includes('keys oct 4') && L1.includes('keys note 60') && L1.includes('keys note 64') && L1.some((l) => /^keys step \d+$/.test(l)) && L1.includes('keys back'), 'octave, notes, arrows and backspace all went through exec as keys commands');
ok(/keys (note|back|step)/.test(lg), 'and they show in the console');
await page.keyboard.press('Escape'); await page.waitForTimeout(100); ok((await lines()).includes('keys off'), 'esc sends keys off');
// a file pick: build a wav
const sr = 8000, n = 8000, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.sin(i / 8) * 12000), 44 + i * 2); }
const before = await E(() => JSMM.engine.song.sounds.length);
await page.setInputFiles('#synth1 input.geSfile', { name: 'my voice.wav', mimeType: 'audio/wav', buffer: buf }); await page.waitForTimeout(800);
ok(await E(() => JSMM.engine.song.sounds.length) === before + 1 && (await lines()).some((l) => /^sample add my_voice\.wav 1\.000$/.test(l)), 'a picked audio file is a  sample add  command (' + (await lines()).filter((l) => /^sample/.test(l)) + ')');
ok(/sample add/.test(await log()), 'it shows in the console');
// import
const songJson = JSON.stringify(await E(() => JSON.parse(JSON.stringify(JSMM.engine.song, (k, v) => (k === 'data' ? undefined : v)))));
const small = JSON.stringify({ format: 'jsmm', version: 1, name: 'imported', tempo: 99, sounds: [], pads: [], seq: [], script: [], tempoMap: [] });
await page.setInputFiles('#synth1 input.geFile', { name: 'x y.json', mimeType: 'application/json', buffer: Buffer.from(small) }); await page.waitForTimeout(300);
ok(await E(() => JSMM.engine.song.name === 'imported' && JSMM.engine.song.tempo === 99) && (await lines()).includes('import file x_y.json'), 'a picked song file is an  import file  command');
// typing a payload command by hand is refused
await type('sample add a.wav 1'); ok(/needs a file/.test(await log()), 'sample add typed by hand says it needs a file');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
