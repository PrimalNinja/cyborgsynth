// two copies of the synth on one page must not touch each other: DOM, songs, pads, storage, listeners, layout classes
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../examples/two.html')); await page.waitForTimeout(400);
const type = async (id, line) => { await page.fill('#' + id + ' .geIn', line); await page.press('#' + id + ' .geIn', 'Enter'); };
ok(await page.evaluate(() => document.querySelectorAll('.gsJsmm').length === 2 && document.querySelectorAll('#left .gePads .gsPad').length === 64 && document.querySelectorAll('#right .gePads .gsPad').length === 64), 'two screens, 64 pads each');
await type('left', 'snd kick kick'); await type('left', 'ch 1 kick every 4'); await type('left', 'pad 3');
await type('right', 'snd lead saw C4'); await type('right', 'pad 7');
await page.waitForTimeout(300);
const s = await page.evaluate(() => ({ a: A.engine.song.sounds.map((x) => x.name), b: B.engine.song.sounds.map((x) => x.name), pa: A.engine.song.pad, pb: B.engine.song.pad,
	selA: document.querySelector('#left .gsPad.gsSel').getAttribute('data-n'), selB: document.querySelector('#right .gsPad.gsSel').getAttribute('data-n'),
	logA: document.querySelector('#left .geLog').innerText, logB: document.querySelector('#right .geLog').innerText }));
ok(s.a.join() === 'kick' && s.b.join() === 'lead', 'songs are separate: ' + s.a + ' | ' + s.b);
ok(s.pa === 3 && s.pb === 7 && s.selA === '3' && s.selB === '7', 'pads are separate: ' + s.pa + ' | ' + s.pb);
ok(s.logA.includes('made D1') && !s.logA.includes('made L1') && s.logB.includes('made L1') && !s.logB.includes('made D1'), 'consoles are separate');
await page.click('#right .gsPad[data-n="9"]'); await page.waitForTimeout(200);
ok(await page.evaluate(() => A.engine.song.pad === 3 && B.engine.song.pad === 9), 'clicking a pad in one copy leaves the other alone');
await type('left', 'tempo 77'); await page.waitForTimeout(100);
ok(await page.evaluate(() => A.engine.song.tempo === 77 && B.engine.song.tempo !== 77), 'a command only edits its own song');
await page.waitForTimeout(1800);
ok(await page.evaluate(() => A.engine.song.tempo === 77 && B.engine.song.tempo !== 77), 'still separate');
ok(await page.evaluate(() => document.querySelector('#left').classList.contains('gsWide') === false), 'layout class comes from the copy width');
ok(errs.length === 0, 'no page errors ' + errs.join(';'));
await page.screenshot({ path: '/tmp/jsmm_two.png' });
await b.close(); console.log(bad ? bad + ' FAILED' : 'all two-copy checks passed'); process.exit(bad ? 1 : 0);
