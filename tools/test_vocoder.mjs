// test_vocoder.mjs - a sound with `voc <sample>` is shaped by the sample: the sample's spectrum over time decides what the carrier lets through
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const Synth = require(path.resolve(here, '../synth.js')), Engine = require(path.resolve(here, '../engine.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
// the voice: 1 kHz tone 0-0.25 s, silence, 3 kHz tone 0.5-0.75 s, silence to 1.0 s
const sr = 44100, pcm = new Float32Array(sr); for (let i = 0; i < sr; i++) { const t = i / sr; if (t < 0.25) { pcm[i] = 0.8 * Math.sin(2 * Math.PI * 1000 * t); } else if (t >= 0.5 && t < 0.75) { pcm[i] = 0.8 * Math.sin(2 * Math.PI * 3000 * t); } }
const wav = Array.from(new Uint8Array(Synth.wavEncode(pcm, sr)));
// engine-only checks
{
	const e = new Engine(); const run = (l) => e.exec(l);
	const r1 = run('snd saw1 saw voc nothing'); ok(!r1.ok, 'voc with no such sound is an error: ' + (r1.out || r1.error || '').toString().slice(0, 60));
	run('snd lead saw'); const r2 = run('set lead voc lead'); ok(!r2.ok, 'a plain synth sound cannot be the voice');
}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await b.newContext()).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const res = await page.evaluate(async (bytes) => {
	const e = JSMM.engine; let b64 = ''; const u8 = new Uint8Array(bytes); for (let i = 0; i < u8.length; i += 8192) { b64 += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); } b64 = btoa(b64);
	e.addSample('voice.wav', b64, 1.0);
	e.exec('snd robot saw note A2 voc voice bands 24 hiss 0');
	e.exec('snd plain saw note A2 d 1.0');
	const show = e.exec('sounds').out;
	function energy(x, from, to, hz) { let re = 0, im = 0; const w = 2 * Math.PI * hz / 44100; for (let i = Math.floor(from * 44100); i < Math.floor(to * 44100); i++) { re += x[i] * Math.cos(w * i); im += x[i] * Math.sin(w * i); } return Math.sqrt(re * re + im * im); }
	async function render(code) { e.exec('clear all'); e.exec('ch 1 ' + code + ' at 1'); const o = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, e.song, 1, 44100, undefined, (err, o) => res(o))); return o.samples; }
	const out = {}; const v = await render('robot');
	function band(x, from, to, lo, hi) { let s = 0; for (let h = lo; h <= hi; h += 12) { const q = energy(x, from, to, h); s += q * q; } return Math.sqrt(s); }
	out.first = [band(v, 0.02, 0.24, 700, 1400), band(v, 0.02, 0.24, 2200, 4200)]; out.second = [band(v, 0.52, 0.74, 700, 1400), band(v, 0.52, 0.74, 2200, 4200)];
	let sil = 0; for (let i = Math.floor(0.3 * 44100); i < Math.floor(0.45 * 44100); i++) { sil = Math.max(sil, Math.abs(v[i])); }
	let loud = 0; for (let i = Math.floor(0.05 * 44100); i < Math.floor(0.2 * 44100); i++) { loud = Math.max(loud, Math.abs(v[i])); }
	out.sil = sil; out.loud = loud;
	const p = await render('plain'); out.plainSil = 0; for (let i = Math.floor(0.3 * 44100); i < Math.floor(0.45 * 44100); i++) { out.plainSil = Math.max(out.plainSil, Math.abs(p[i])); }
	return { show, out };
}, wav);
console.log(res.show.join(' | ').slice(0, 300)); console.log(JSON.stringify(res.out));
const o = res.out;
ok(o.first[0] > o.first[1] * 3, 'while the voice is 1 kHz the output is 1 kHz-heavy (' + o.first[0].toFixed(1) + ' vs ' + o.first[1].toFixed(1) + ')');
ok(o.second[1] > o.second[0] * 3, 'while the voice is 3 kHz the output is 3 kHz-heavy (' + o.second[1].toFixed(1) + ' vs ' + o.second[0].toFixed(1) + ')');
ok(o.sil < o.loud * 0.15, 'silent where the voice is silent (' + o.sil.toFixed(3) + ' vs ' + o.loud.toFixed(3) + ')');
ok(o.plainSil > 0.05, 'the same saw without voc is not silent there (' + o.plainSil.toFixed(3) + ')');
ok(o.loud > 0.02 && o.loud < 1.5, 'level is sane (' + o.loud.toFixed(3) + ')');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
