// test_browser.mjs - JSMM in headless Chrome: typed commands, real audio clock, analyser energy, offline WAV render, screenshots.
//   node tools/test_browser.mjs [out_dir]
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || '/tmp/jsmm_shots';
import fs from 'fs'; fs.mkdirSync(out, { recursive: true });
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
await page.goto('file://' + path.join(here, '..', 'index.html'));
const type = async (line) => { await page.fill('#synth1 .geIn', line); await page.press('#synth1 .geIn', 'Enter'); };
await page.waitForTimeout(300);
await page.screenshot({ path: out + '/01_start.png' });
await type('demo');
await type('unmute 5');
await page.waitForTimeout(2500);
const st = await page.evaluate(() => ({ tick: JSMM.engine.tick, started: JSMM.player.started, state: JSMM.player.ctx && JSMM.player.ctx.state, cur: JSMM.current(), sounds: JSMM.engine.song.sounds.length }));
console.log('state', JSON.stringify(st));
ok(st.started && st.state === 'running', 'audio context running');
ok(st.tick > 10, 'tick advancing on the audio clock (' + st.tick + ')');
ok(st.sounds === 5, 'demo made 5 sounds');
// analyser sees energy
const energy = await page.evaluate(async () => { let best = 0; for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 50)); const d = JSMM.player.data; let s = 0; for (let k = 0; k < d.length; k++) { s += d[k]; } if (s > best) { best = s; } } return best; });
ok(energy > 500, 'analyser has energy (' + energy + ')');
await page.screenshot({ path: out + '/02_playing.png' });
// tempo is honoured: ticks per second
const t0 = await page.evaluate(() => JSMM.engine.tick); await page.waitForTimeout(2000); const t1 = await page.evaluate(() => JSMM.engine.tick);
const perSec = (t1 - t0) / 2, want = 124 / 60 * 4;
ok(Math.abs(perSec - want) < 1.5, 'step rate ' + perSec.toFixed(2) + '/s want ' + want.toFixed(2));
// commands from the keyboard
await type('mute 1');
ok(await page.evaluate(() => JSMM.engine.song.channels[0].mute), 'mute 1 from the console');
await type('len 3 32'); await type('snd zz pulse C3 duty .125 d .2 vib 5 20 arp 0,7,12');
ok(await page.evaluate(() => JSMM.engine.song.channels[2].len === 32 && JSMM.engine.findSound('zz').arp.length === 3), 'len + snd with options');
await type('nonsense');
const logtxt = await page.evaluate(() => document.querySelector('#synth1 .geLog').innerText);
ok(/unknown command nonsense/.test(logtxt), 'error shown in console');
// console is 5 lines tall
const lines = await page.evaluate(() => document.querySelectorAll('#synth1 .geLog div').length);
ok(lines === 5, 'console shows 5 lines (' + lines + ')');
// history: Up recalls
await page.press('#synth1 .geIn', 'ArrowUp'); const recalled = await page.inputValue('#synth1 .geIn'); ok(recalled === 'nonsense', 'history up -> ' + recalled); await page.fill('#synth1 .geIn', '');
// tab completion
await page.fill('#synth1 .geIn', 'unm'); await page.press('#synth1 .geIn', 'Tab'); ok((await page.inputValue('#synth1 .geIn')) === 'unmute ', 'tab completes command');
await page.fill('#synth1 .geIn', 'hit ki'); await page.press('#synth1 .geIn', 'Tab'); ok((await page.inputValue('#synth1 .geIn')) === 'hit kick ', 'tab completes sound');
await page.fill('#synth1 .geIn', '');
// help page, closes with Esc
await type('help'); ok(await page.evaluate(() => !document.querySelector('#synth1 .gePage').hidden), 'help page open'); await page.screenshot({ path: out + '/03_help.png' });
await page.press('#synth1 .geIn', 'Escape'); ok(await page.evaluate(() => document.querySelector('#synth1 .gePage').hidden), 'Esc closes page');
// recording and replay in real time
await type('rec'); await type('snd tk tri C3 d .1'); await page.waitForTimeout(600); await type('ch 7 tk every 2'); await page.waitForTimeout(600); await type('rec stop');
const sc = await page.evaluate(() => JSMM.engine.song.script.map((s) => s.tick + ':' + s.cmd));
ok(sc.length === 2 && +sc[1].split(':')[0] > +sc[0].split(':')[0], 'recorded with ticks ' + sc.join(' | '));
await type('clear 7'); await type('replay'); await page.waitForTimeout(2500);
ok(await page.evaluate(() => Object.keys(JSMM.engine.song.channels[6].steps).length > 10), 'replay re-ran the recorded command');
// stop / play
await type('stop'); const a = await page.evaluate(() => JSMM.engine.tick); await page.waitForTimeout(500); const b = await page.evaluate(() => JSMM.engine.tick); ok(a === b, 'stop halts the tick'); await type('play'); await page.waitForTimeout(500); ok((await page.evaluate(() => JSMM.engine.tick)) > b, 'play resumes');
// save / load through the console
// save writes a file, load opens it (everything else is in memory)
{ const dl = page.waitForEvent('download'); await type('save t1'); const d = await dl; const fs = await import('fs'); const pth = '/tmp/t1.jsmm.json'; await d.saveAs(pth);
  ok(fs.statSync(pth).size > 1000, 'save downloads a song file');
  await type('new'); ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 0), 'new');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), type('load')]); await fc.setFiles(pth); await page.waitForTimeout(500);
  ok(await page.evaluate(() => JSMM.engine.song.sounds.length > 5), 'load opens the picker and the file brings the song back');
  await page.reload(); await page.waitForTimeout(500); ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 0), 'a reload starts empty: nothing is kept behind your back');
  await type('demo'); }
// offline wav render: really makes sound
const wav = await page.evaluate(async () => {
	const r = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, JSMM.engine.song, 1, undefined, undefined, (err, o) => res(o)));
	let peak = 0, sum = 0; for (let i = 0; i < r.samples.length; i++) { const v = Math.abs(r.samples[i]); if (v > peak) { peak = v; } sum += v * v; }
	const half = Math.floor(r.rate * 0.5); let first = 0; for (let i = 0; i < half; i++) { first += r.samples[i] * r.samples[i]; }
	return { n: r.samples.length, peak, rms: Math.sqrt(sum / r.samples.length), firstHalfEnergy: first, bytes: JSMM.Synth.wavEncode(r.samples, r.rate).byteLength };
});
console.log('wav', JSON.stringify(wav));
ok(wav.peak > 0.1 && wav.peak <= 1.0 && wav.rms > 0.01, 'offline render has sound and does not clip');
ok(wav.bytes === 44 + wav.n * 2, 'wav size');
await type('unmute all'); await type('mute 5'); await page.waitForTimeout(1200); await page.screenshot({ path: out + '/04_lanes.png' });
ok(errors.length === 0, 'no console errors: ' + errors.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED of ' + n : 'all ' + n + ' browser checks passed');
process.exit(fails ? 1 : 0);
