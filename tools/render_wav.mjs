// render_wav.mjs - run a file of Cyborg Synthesizer commands and render the song to a WAV (headless Chrome)
//   node tools/render_wav.mjs examples/sid.txt out.wav [passes]   (passes = loops of 64 steps; a song with a pad sequence or a script is played once from the start)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
const passes = +(process.argv[4] || 2);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('file://' + path.join(here, '..', 'index.html'));
const bad = await page.evaluate((ls) => ls.map((l) => [l, JSMM.engine.exec(l)]).filter((x) => !x[1].ok).map((x) => x[0] + ' -> ' + x[1].out.join(' ')), lines);
if (bad.length) { console.log('command errors:\n' + bad.join('\n')); process.exit(1); }
const r = await page.evaluate(async (p) => {
	const sg = JSMM.engine.song; if (sg.seq.length) { p = sg.seq.reduce((n, e) => n + e.loops, 0); }   // a song (pad sequence): once through
	const o = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, sg, p, 44100, sg.script.length > 0 || sg.seq.length > 0, (err, o) => res(o)));
	let peak = 0; for (let i = 0; i < o.samples.length; i++) { peak = Math.max(peak, Math.abs(o.samples[i])); }
	return { wav: (() => { const u = new Uint8Array(JSMM.Synth.wavEncode(o.samples, o.rate)); let s = ''; for (let i = 0; i < u.length; i += 0x8000) { s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); } return btoa(s); })(), peak, secs: o.samples.length / o.rate };
}, passes);
fs.writeFileSync(process.argv[3], Buffer.from(r.wav, 'base64'));
console.log('wrote', process.argv[3], r.secs.toFixed(1) + 's peak', r.peak.toFixed(2));
await browser.close();
