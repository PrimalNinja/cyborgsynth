// render_cys.mjs - load a .CYS song (and its .KIT) as a drop on the page does, and render it to a WAV (headless Chrome)
//   node tools/render_cys.mjs SONG.CYS out.wav [passes] [mute list, as the mute command takes it]
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), [, , song, out, passes, mute] = process.argv, kit = song.replace(/cys$/i, 'KIT');
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror ' + e.message));
await page.goto('file://' + path.join(here, '..', 'index.html'));
const load = (f) => page.evaluate(([b, n]) => JSMM.engine.exec('load file ' + n, undefined, { payload: { bytes: cysBytes(b) } }), [fs.readFileSync(f).toString('base64'), path.basename(f)]);
console.log((await load(song)).out.join(' ')); if (fs.existsSync(kit)) console.log((await load(kit)).out.join(' '));
if (mute) console.log(await page.evaluate((m) => JSMM.engine.song.pads.forEach((p) => p.channels.forEach((c) => { c.mute = m.split(',').includes(String(c.id)); })), mute));
if (process.env.MASTER) await page.evaluate((m) => { JSMM.engine.song.master = m; }, +process.env.MASTER);
const r = await page.evaluate(async (n) => {
  const t0 = performance.now(), sg = JSMM.engine.song, p = Math.min(n || 999, sg.seq.reduce((a, e) => a + e.loops, 0));
  const o = await new Promise((res, rej) => JSMM.Synth.renderSong(JSMM.Engine, sg, p, 44100, true, (err, x) => (err ? rej(err) : res(x))));
  let peak = 0; for (const c of [o.samples, o.right]) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
  const u = new Uint8Array(JSMM.Synth.wavEncode(o.samples, o.rate, o.right)); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return { wav: btoa(s), peak, secs: o.samples.length / o.rate, took: (performance.now() - t0) / 1000 };
}, +passes || 0);
fs.writeFileSync(out, Buffer.from(r.wav, 'base64')); console.log('wrote ' + out + ' ' + r.secs.toFixed(1) + ' s, peak ' + r.peak.toFixed(2) + ', took ' + r.took.toFixed(1) + ' s');
await browser.close();
