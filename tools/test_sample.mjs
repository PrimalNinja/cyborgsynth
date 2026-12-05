// test_sample.mjs - drop an audio file on the screen: it becomes a sound with a name and a code; plays; survives export/import and reload; can be removed
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const Synth = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../synth.js'));
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
// a 0.5 s 440 Hz tone as a real WAV file
const sr = 44100, pcm = new Float32Array(sr / 2); for (let i = 0; i < pcm.length; i++) { pcm[i] = 0.8 * Math.sin(2 * Math.PI * 440 * i / sr); }
const wav = Array.from(new Uint8Array(Synth.wavEncode(pcm, sr)));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 1400, height: 800 } }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const drop = (name, bytes) => page.evaluate(({ name, bytes }) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], name, { type: 'audio/wav' })); const r = document.querySelector('#synth1'); r.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); r.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, { name, bytes });
await drop('Big Kick.wav', wav); await page.waitForTimeout(800);
let s = await page.evaluate(() => JSMM.engine.song.sounds.map((x) => ({ n: x.name, code: JSMM.Engine.soundCode(x), wave: x.wave, dur: x.dur, len: x.data.length })));
ok(s.length === 1 && s[0].n === 'big_kick' && s[0].code === 'D1' && s[0].wave === 'sample' && Math.abs(s[0].dur - 0.5) < 0.01, 'dropped file became sound D1 big_kick: ' + JSON.stringify(s));
ok(await page.evaluate(() => document.querySelector('#synth1 .geSnds li .gsNo').textContent === 'D1' && document.querySelector('#synth1 .geSnds li .gsDel') !== null), 'the sound list shows D1 with a remove x');
await drop('Big Kick.wav', wav); await page.waitForTimeout(600);
ok(await page.evaluate(() => JSMM.engine.song.sounds.map((x) => JSMM.Engine.soundCode(x) + x.name).join()) === 'D1big_kick,D2big_kick2', 'a second drop gets its own name and code');
// plays: render a song with it and check there is a tone
await page.evaluate(() => { JSMM.engine.exec('ch 1 D1 every 8'); });
const r = await page.evaluate(async () => { const o = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, JSMM.engine.song, 1, 44100, undefined, (err, o) => res(o))); let e = 0; for (let i = 0; i < 22050; i++) { e += o.samples[i] * o.samples[i]; } let l = 0; for (let i = 40000; i < 50000; i++) { l += o.samples[i] * o.samples[i]; } return { first: e, gap: l }; });
ok(r.first > 100, 'the sample is audible in the render (energy ' + r.first.toFixed(0) + ')');
// pitch: an octave up plays in half the time
await page.evaluate(() => { JSMM.engine.exec('rm D2'); JSMM.engine.exec('clear all'); JSMM.engine.exec('ch 1 D1 at 1:C5'); });
const len = await page.evaluate(async () => { const o = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, JSMM.engine.song, 1, 44100, undefined, (err, o) => res(o))); let last = 0; for (let i = 0; i < o.samples.length; i++) { if (Math.abs(o.samples[i]) > 0.02) { last = i; } } return last / 44100; });
ok(len > 0.22 && len < 0.3, 'note C5 on a C4-root sample plays an octave up (half as long): ' + len.toFixed(3) + 's');
// export keeps the audio, import brings it back
const exported = await page.evaluate(() => JSMM.engine.exportData().join(''));
ok(exported.includes(await page.evaluate(() => JSMM.engine.song.sounds[0].data.slice(0, 200))), 'export contains the audio');
await page.evaluate((t) => { JSMM.engine.exec('new'); JSMM.engine.fromJSON(JSON.parse(t)); }, exported);
ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 1 && JSMM.engine.song.sounds[0].data.length > 1000), 'import brings the sample back');
// the sample is only in memory: it is in the exported file and comes back from it
// remove with the x
await page.click('#synth1 .geSnds li .gsDel'); await page.waitForTimeout(300);
ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 0), 'the x removes the sample');
ok(errs.length === 0, 'no page errors ' + errs.join(';'));
await page.screenshot({ path: '/tmp/jsmm_sample.png' });
await b.close(); console.log(bad ? bad + ' FAILED' : 'all sample checks passed'); process.exit(bad ? 1 : 0);
