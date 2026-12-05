// test_pan.mjs - the five pan positions really move sound between the ears (offline render, left and right compared)
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await b.newContext()).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(400);
const energy = (setup) => page.evaluate(async (setup) => {
	const e = JSMM.engine; e.exec('new'); e.exec('chans 2'); e.exec('snd lead saw note A3 d 0.3');
	setup.forEach((l) => { const r = e.exec(l); if (!r.ok) { throw new Error(l + ': ' + r.out); } });
	const r = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, e.song, 1, undefined, undefined, (err, o) => res(o)));
	let L = 0, R = 0; for (let i = 0; i < r.samples.length; i++) { L += r.samples[i] * r.samples[i]; R += r.right[i] * r.right[i]; }
	return { L, R, stereo: JSMM.Synth.wavEncode(r.samples, r.rate, r.right).byteLength === 44 + r.samples.length * 4 };
}, setup);
let r = await energy(['ch 1 lead at 1 5 9 13', 'pan 1 1']); ok(r.L > 20 * r.R, 'pan 1 (hard left): left ' + r.L.toFixed(2) + ' right ' + r.R.toFixed(4));
r = await energy(['ch 1 lead at 1 5 9 13', 'pan 1 5']); ok(r.R > 20 * r.L, 'pan 5 (hard right): right ' + r.R.toFixed(2) + ' left ' + r.L.toFixed(4));
r = await energy(['ch 1 lead at 1 5 9 13']); ok(Math.abs(r.L - r.R) / r.L < 0.02, 'pan 3 (centre): both ears equal');
r = await energy(['ch 1 lead at 1 5 9 13', 'pan 1 5', 'set lead pan 1']); ok(r.L > 20 * r.R, 'the sound pan overrides the channel pan');
r = await energy(['ch 1 lead at 1@2 5@2 9@2 13@2', 'set lead pan 5']); ok(r.L > r.R * 1.3 && r.R > 0, 'a note @2 (left) overrides the sound; left is louder but not hard left (' + r.L.toFixed(2) + ' / ' + r.R.toFixed(2) + ')');
ok(r.stereo, 'the wav comes out stereo');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
