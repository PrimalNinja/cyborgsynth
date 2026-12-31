// test_chips.mjs - the chip voices and the .CYS / .KIT files, in headless Chrome.
//   node tools/test_chips.mjs [a folder of .CYS songs] [screenshot.png]      (without a folder: a small song made here)
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), [, , dir, shot] = process.argv;
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.log('FAIL', m); } };
// a song: 3 positions, 16 tracks, speed 7. Track 10 a held pulse with a note off, track 1 an AY, track 16 a kick
const make = () => {
  const T = 16, b = Buffer.alloc(368 + 2 * T * 64); b.write('CYSY'); b[4] = 3; b[5] = 3; b[6] = 7; b[7] = 4; b.write('TEST', 8); b[32] = 0; b[33] = 1; b[34] = 0; b[352] = 2; b[353] = T;
  Buffer.from([1, 0, 0, 15, 2, 8, 8, 0, 0, 0, 0, 0, 8, 0, 0, 0]).copy(b, 96); Buffer.from([3, 0, 4, 12, 2, 0, 9, 0, 0, 0, 0, 0, 8, 0, 0, 42]).copy(b, 112);
  const put = (p, r, t, note, x) => { b[368 + p * T * 64 + r * T + t] = note; b[368 + p * T * 64 + T * 32 + r * T + t] = x; };
  put(0, 0, 9, 58, 0x0F); put(0, 16, 9, 97, 0); put(0, 0, 0, 46, 0x0A); put(1, 0, 10, 22, 0x1F); put(1, 8, 15, 49, 0x1C); return b;
};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + path.join(here, '..', 'index.html'));
const drop = (files) => page.evaluate((fs_) => { const d = new DataTransfer(); fs_.forEach((f) => d.items.add(new File([cysBytes(f.b)], f.n))); document.querySelector('#synth1').firstElementChild.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); }, files.map((f) => ({ n: f.n, b: f.b.toString('base64') })));
const run = (l) => page.evaluate((x) => JSMM.engine.exec(x), l);
const level = (ms) => page.evaluate(async (t) => { const a = JSMM.player.analyser, d = new Float32Array(a.fftSize); let m = 0; const e = performance.now() + t; while (performance.now() < e) { a.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); await new Promise((r) => setTimeout(r, 20)); } return m; }, ms);
await drop([{ n: 'test.CYS', b: make() }]); await page.waitForTimeout(400);
let s = await page.evaluate(() => JSON.parse(JSON.stringify(JSMM.engine.song)));
ok(s.name === 'TEST' && s.pads.filter(Boolean).length === 2 && s.seq.length === 2, 'dropped song: a pad for each pair of patterns, ' + s.seq.length);
ok(Math.abs(60 / s.tempo / s.stepsPerBeat - 0.14) < 1e-5, 'a step lasts 7 frames');
ok(s.pads[0].channels.length === 16 && s.pads[0].channels[9].chip === 'sid1' && s.pads[0].channels[15].chip === 'digi' && s.pads[0].channels[3].pan === 5, 'channels have their chip voices and sides');
ok(s.pads[0].channels[9].steps[1].n === 69 && s.pads[0].channels[9].steps[1].v === 1 && s.pads[0].channels[9].steps[17] === 100, 'a note, its volume, a note off');
ok(s.pads[1].channels[10].steps[33] === 100, 'an odd last position: the other half of its pad is silent');
ok(s.sounds.find((x) => x.name === 'kick_hard').data.length > 1000, 'the digidrum has its sample');
await page.click('#synth1 .geLanes', { position: { x: 5, y: 5 } }).catch(() => {}); await run('song play');
await page.waitForTimeout(500); ok((await level(300)) > 0.02, 'it is heard');
await run('stop'); await page.waitForTimeout(400); const quiet = await level(300); ok(quiet < 0.001, 'stop: silence (' + quiet + ')');
await run('song play'); await page.waitForTimeout(300); await run('mute all'); await page.waitForTimeout(400); ok((await level(200)) < 0.001, 'a held note is silent when muted'); await run('unmute all'); await page.waitForTimeout(300); ok((await level(200)) > 0.01, 'and back');
await run('song play once'); await page.waitForFunction(() => !JSMM.engine.playing, null, { timeout: 30000 }); await page.waitForTimeout(700); ok((await level(200)) < 0.001, 'the end of the song: silence');
// commands
for (const [l, good] of [['snd acid chip', 1], ['set acid cwave 3 pulse 4 pwsweep 9 slide 42', 1], ['set acid cwave 16', 0], ['set kick_hard cwave 1', 0], ['set acid on ay', 1], ['set acid on fm', 0], ['chip 1 sid1', 1], ['chip 2 fm1', 0], ['chip set standard', 1], ['chip set plus', 1], ['chip off', 1], ['chip all', 1], ['chip', 1], ['put 10 5 acid C2 1', 1], ['put 10 9 off', 1], ['help chip', 1], ['wav song', 1]]) { const r = await run(l); ok(r.ok === !!good, l + ' -> ' + r.out.join(' ')); }
ok(await page.evaluate(() => JSMM.engine.song.channels.filter((c) => c.chip === 'sid1').length === 1), 'a voice is on one channel');
await run('stop'); await page.waitForTimeout(400); await run('hit acid C3 1'); ok((await level(250)) > 0.01, 'hit plays a chip sound'); await page.waitForTimeout(1500); ok((await level(200)) < 0.001, 'and it ends');
// saved and loaded again it is the same song
ok(await page.evaluate(() => { const a = JSON.stringify(JSMM.engine.song), e = new JSMM.Engine(); e.fromJSON(JSON.parse([].concat(JSMM.engine.exportData()).join(''))); return JSON.stringify(e.song) === a; }), 'a saved song loads the same');
ok(!(await page.evaluate(() => { const e = new JSMM.Engine(); e.exec('demo'); return /"chip/.test(JSON.stringify(e.song)); })), 'a song without chips has nothing of them in its JSON');
for (const f of dir ? fs.readdirSync(dir).filter((x) => /\.cys$/i.test(x)).sort() : []) {
  const b = fs.readFileSync(path.join(dir, f)), v1 = b[4] === 1, T = v1 ? 12 : b[353]; let notes = 0;
  for (let p = 0; p < b[5]; p++) for (let k = 0; k < 32 * T; k++) if (b[(v1 ? 352 + b[32 + p] * 32 * T : 368 + b[32 + p] * 64 * T) + k]) notes++;
  const r = await page.evaluate(async (x) => {
    const e = JSMM.engine; const q = e.exec('load file x.CYS', undefined, { payload: { bytes: cysBytes(x) } }); if (!q.ok) return { err: q.out.join(' ') };
    e.playing = false; let c = 0; e.song.seq.forEach((p) => e.song.pads[p.pad - 1].channels.forEach((h) => { c += Object.keys(h.steps).length; }));
    const t = performance.now(), o = await new Promise((res) => JSMM.Synth.renderSong(JSMM.Engine, e.song, e.song.seq.length, 44100, true, (err, w) => res(err ? { err: String(err) } : w))); if (o.err) return o;
    let pk = 0, sum = 0, bad = 0; for (const s of [o.samples, o.right]) for (const v of s) { if (!(v > -9 && v < 9)) bad++; pk = Math.max(pk, Math.abs(v)); sum += v * v; }
    return { c, bad, pk, rms: 10 * Math.log10(sum / o.samples.length / 2), secs: o.samples.length / 44100, took: (performance.now() - t) / 1000 };
  }, b.toString('base64'));
  const odd = b[5] & 1 ? T : 0; ok(!r.err && r.c === notes + odd && !r.bad && r.pk > 0.05 && r.pk < 1.4, f + ' ' + JSON.stringify(r) + ' notes in the file ' + notes);
  if (!r.err) console.log(f.padEnd(14) + (notes + ' notes').padEnd(13) + r.secs.toFixed(0) + ' s, peak ' + r.pk.toFixed(2) + ', ' + r.rms.toFixed(1) + ' dB, made in ' + r.took.toFixed(1) + ' s');
}
if (shot) { await run('song play'); await page.waitForTimeout(3000); const st = await page.evaluate(async () => { const a = JSMM.engine.tick, t = performance.now(); let worst = 0, l = t; while (performance.now() - t < 4000) { await new Promise((r) => setTimeout(r, 5)); const x = performance.now(); worst = Math.max(worst, x - l); l = x; } return { ticks: JSMM.engine.tick - a, want: 4 / JSMM.engine.stepDuration(), worst }; }); console.log('live', JSON.stringify(st)); await page.screenshot({ path: shot }); }
ok(!errors.filter((e) => !/net::|Failed to load/.test(e)).length, 'page errors: ' + errors.join(' | '));
await browser.close(); console.log(fails ? fails + ' of ' + n + ' chip checks FAILED' : 'all ' + n + ' chip checks passed'); process.exit(fails ? 1 : 0);
