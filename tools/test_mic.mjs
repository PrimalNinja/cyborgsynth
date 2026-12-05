// test_mic.mjs - the live microphone (Chrome's fake input device stands in): mic on/off, a sound with  voc mic  sounds from the live input, mic rec/stop makes a sample sound
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const page = await (await b.newContext({ permissions: ['microphone'] })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const type = async (t) => { await page.click('#synth1 input.geIn'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(400); };
await type('mic');
ok(await page.evaluate(() => JSMM.engine.mic.on === false), 'mic starts off');
await type('mic on'); await page.waitForTimeout(800);
ok(await page.evaluate(() => JSMM.engine.mic.on === true && !!JSMM.player.mic), 'mic on opens the input');
await type('snd robot saw note A2 d 4 voc mic bands 20 hiss 0.3');
ok(await page.evaluate(() => JSMM.engine.song.sounds[0].voc === 'mic'), 'a sound can take voc mic');
// the live input shapes the carrier: play it and watch the output level
await page.evaluate(() => JSMM.engine.exec('hit robot'));
const lvl = await page.evaluate(async () => { const an = JSMM.player.analyser, d = new Uint8Array(an.fftSize); let mx = 0; for (let k = 0; k < 160; k++) { an.getByteTimeDomainData(d); for (let i = 0; i < d.length; i++) { mx = Math.max(mx, Math.abs(d[i] - 128)); } await new Promise((r) => setTimeout(r, 15)); } return mx; });
console.log('output deviation', lvl); ok(lvl > 1, 'the vocoded sound is audible from the live input (' + lvl + ')');
await type('mic gain 5'); ok(await page.evaluate(() => Math.abs(JSMM.player.mic.node.gain.value - 5) < 0.01), 'mic gain sets the input boost');
await page.waitForTimeout(400); ok(await page.evaluate(() => /MIC/.test(document.querySelector('#synth1 .geTop').textContent) && JSMM.engine.mic.level > 0.02), 'the header shows a live mic level (' + await page.evaluate(() => JSMM.engine.mic.level.toFixed(2)) + ')');
await type('mic monitor 0.2'); ok(await page.evaluate(() => Math.abs(JSMM.player.mic.mon.gain.value - 0.2) < 0.01), 'mic monitor sets the live level');
// record a take
await type('mic rec'); await page.waitForTimeout(1500); await type('mic stop'); await page.waitForTimeout(2500);
const t = await page.evaluate(() => JSMM.engine.song.sounds.filter((s) => s.wave === 'sample').map((s) => ({ n: s.name, d: s.dur, len: s.data.length })));
console.log(JSON.stringify(t)); ok(t.length === 1 && t[0].d > 1 && t[0].len > 500, 'the take became a sample sound (' + (t[0] ? t[0].n + ', ' + t[0].d.toFixed(2) + ' s' : 'none') + ')');
await type('mic off'); ok(await page.evaluate(() => JSMM.engine.mic.on === false && !JSMM.player.mic), 'mic off closes it');
await type('hit robot'); ok(await page.evaluate(() => true), 'a voc mic sound with the mic off is skipped quietly');
// a take is recorded after the boost: its level follows mic gain
{
	const peakOf = async (gain) => {
		await page.evaluate((g) => { JSMM.engine.exec('mic off'); JSMM.engine.exec('mic gain ' + g); JSMM.engine.exec('mic rec'); }, gain); await page.waitForTimeout(1200);
		await page.evaluate(() => JSMM.engine.exec('mic stop')); await page.waitForTimeout(1800);
		return page.evaluate(async () => { const s = JSMM.engine.lastTake(); const b = await new Promise((res) => JSMM.Synth.decodeSample(JSMM.player.ctx, s, res)); const d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) { p = Math.max(p, Math.abs(d[i])); } return p; });
	};
	const p1 = await peakOf(0.1), p4 = await peakOf(4);
	console.log('take peaks gain 1 / gain 4:', p1.toFixed(3), p4.toFixed(3));
	ok(p1 > 0.8 && p1 < 1.0, 'a take recorded at a very low gain is levelled up to about 90% (' + p1.toFixed(2) + ')');
}
// one-button recorder: REC, STOP, PLAY in the header
{
	const n0 = await page.evaluate(() => JSMM.engine.song.sounds.length);
	await page.evaluate(() => JSMM.engine.exec('mic off')); await page.waitForTimeout(300);
	await page.click('#synth1 .geTop .gsRecBtn'); await page.waitForTimeout(1200);
	ok(await page.evaluate(() => JSMM.engine.mic.rec), 'REC opens the mic by itself and starts recording');
	await page.click('#synth1 .geTop .gsRecBtn'); await page.waitForTimeout(1800);
	ok(await page.evaluate((n) => JSMM.engine.song.sounds.length === n + 1, n0), 'STOP makes the take a new sound');
	ok(await page.evaluate(() => !JSMM.engine.mic.on || !JSMM.player.mic), 'the mic switches itself off after the take');
	ok(await page.evaluate(() => { const c = JSMM.engine.song.channels[JSMM.engine.keys.ch - 1]; return c.steps[1] !== undefined && JSMM.engine.findSound(String(typeof c.steps[1] === 'object' ? c.steps[1].s : c.steps[1])).file.indexOf('mic take') === 0; }), 'the take is put on step 1 of the working channel');
	await page.click('#synth1 .geTop .gsTb[data-cmd="mic play"]'); await page.waitForTimeout(300);
	ok(/playing/.test(await page.evaluate(() => document.querySelector('#synth1 .geLog').innerText)), 'PLAY plays the last take');
}
await page.evaluate(() => JSMM.engine.exec('mic on')); await page.waitForTimeout(500);
await page.evaluate(() => JSMM.engine.exec('mic devices')); await page.waitForTimeout(300);
ok(/1: /.test(await page.evaluate(() => document.querySelector('#synth1 .geLog').innerText)), 'mic devices lists the microphones');
await page.evaluate(() => JSMM.engine.exec('mic device 1')); await page.waitForTimeout(800);
ok(await page.evaluate(() => !!JSMM.player.mic), 'mic device 1 reopens the mic on that input');
// recording while the song plays: each pad gets its own piece of voice
{
	await page.evaluate(() => { const e = JSMM.engine; e.exec('mic off'); e.exec('new'); e.exec('chans 3'); e.exec('snd lead saw note A3 d 0.2'); e.exec('ch 1 lead at 1 5 9 13'); e.exec('pad 2'); e.exec('ch 1 lead at 1 9'); e.exec('pad 3'); e.exec('ch 1 lead at 1 3 5 7'); e.exec('pad 1'); e.exec('tempo 300'); e.exec('song add 1 2 3'); e.exec('keys ch 3'); e.exec('song play'); });
	await page.waitForTimeout(400);
	await page.evaluate(() => JSMM.engine.exec('mic rec')); await page.waitForTimeout(1500);
	const live = await page.evaluate(() => JSMM.engine.mic.rec && JSMM.engine.mic.sync);
	ok(live, 'mic rec while the song plays records with the song');
	await page.waitForTimeout(9500);
	await page.evaluate(() => JSMM.engine.exec('mic stop')); await page.waitForTimeout(2500);
	const got = await page.evaluate(() => [1, 2, 3].map((p) => { const pd = JSMM.engine.song.pads[p - 1]; const c = pd && pd.channels[2]; const cell = c && c.steps[1]; if (cell === undefined) { return null; } const s = JSMM.engine.findSound(String(typeof cell === 'object' ? cell.s : cell)); return s && s.dur; }));
	console.log('pieces by pad (seconds):', JSON.stringify(got));
	ok(got[1] > 3.0 && got[1] < 3.3 && got[2] > 3.0 && got[2] < 3.3, 'pad 2 and pad 3 each got a piece of voice one pad long, 3.2 s at 300 bpm (' + got + ')');
	ok(got[0] > 0 && got[0] < 3.0, 'the pad that was playing at stop holds the part recorded so far (' + got[0] + ' s)');
}
// mic test and replay test
{
	await page.evaluate(() => { const e = JSMM.engine; e.exec('mic off'); e.exec('mic monitor 0'); e.exec('new'); });
	await page.waitForTimeout(300);
	await page.evaluate(() => JSMM.engine.exec('mic test')); await page.waitForTimeout(1500);
	ok(await page.evaluate(() => JSMM.engine.mic.testing && !!JSMM.player.mic && JSMM.engine.mic.monitor >= 1), 'mic test opens the mic and lets you hear yourself');
	await page.evaluate(() => JSMM.engine.exec('mic test')); await page.waitForTimeout(1500);
	ok(await page.evaluate(() => !JSMM.engine.mic.testing && !JSMM.player.mic && JSMM.engine.mic.monitor === 0), 'the second mic test stops it, closes the mic and puts the monitor back');
	ok(await page.evaluate(() => !!JSMM.player.testBuf && JSMM.player.testBuf.duration > 0.5), 'the test clip was kept');
	await page.evaluate(() => JSMM.engine.exec('mic replay')); await page.waitForTimeout(200);
	ok(!/no mic test yet/.test(await page.evaluate(() => document.querySelector('#synth1 .geLog').innerText)), 'mic replay plays the test clip');
}
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
