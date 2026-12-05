// test_live.mjs - live mode in the real page: the timeline row, queue, pick, flowing on to the next item while editing
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const type = async (t, w) => { await page.click('#synth1 input.geIn'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(w || 250); };
await type('new'); await type('snd k sine'); await type('tempo 300'); await type('grid 8'); await type('ch 1 k every 8');
ok(await page.evaluate(() => getComputedStyle(document.querySelector('#synth1 .gePads .gsPad')).display !== 'none'), 'not live: the 64 pad buttons show');
await type('live on');
ok(await page.evaluate(() => document.querySelector('#synth1').classList.contains('gsLive') && getComputedStyle(document.querySelector('#synth1 .gsTl')).display === 'block' && getComputedStyle(document.querySelector('#synth1 .gePads .gsPad')).display === 'none' && /LIVE/.test(document.querySelector('#synth1 .geTop').textContent)), 'live: one row of pads, LIVE in the header');
ok(await page.evaluate(() => document.querySelectorAll('#synth1 .gsTl .gsPb').length > 10 && document.querySelector('#synth1 .gsTl .gsPb[data-n="1"]') !== null), 'the row shows pads (only the ones on screen are drawn)');
await type('play', 600);
ok(await page.evaluate(() => document.querySelector('#synth1 .gsTl .gsPb.gsNow') !== null), 'the playing pad is marked now');
await page.click('#synth1 .gsTl .gsPb[data-n="5"]'); await page.waitForTimeout(250);
ok(await page.evaluate(() => JSMM.engine.song.pad === 5 && /5/.test(document.querySelector('#synth1 .geTop').textContent)), 'clicking a pad in the row selects it for editing and the header says how far ahead it is');
await type('ch 2 k every 4');   // edit pad 5 while pad 1 plays
ok(await page.evaluate(() => Object.keys(JSMM.engine.song.pads[4].channels[1].steps).length > 0 && Object.keys(JSMM.engine.song.pads[0].channels[1].steps).length === 0), 'edits went to pad 5, not to the playing pad');
await type('pad 1'); await type('dup'); ok(await page.evaluate(() => JSMM.engine.song.padCount === 65 && JSMM.engine.song.pad === 2), 'dup adds a pad right after and selects it');
await type('add'); await type('queue'); ok(await page.evaluate(() => JSMM.engine.song.padCount === 67), 'add and queue each add a pad to the end');
await page.evaluate(() => { document.querySelector('#synth1 .gsTl').scrollLeft = 2000; }); await page.waitForTimeout(300);
ok(await page.evaluate(() => { const t = document.querySelector('#synth1 .gsTl'); return t.scrollWidth > t.clientWidth && [...document.querySelectorAll('#synth1 .gsTl .gsPb')].some((e) => +e.getAttribute('data-n') > 50); }), 'the row scrolls sideways and draws the pads that come into view');
await type('live off'); ok(await page.evaluate(() => !document.querySelector('#synth1').classList.contains('gsLive') && getComputedStyle(document.querySelector('#synth1 .gePads .gsPad')).display !== 'none'), 'live off brings the pad buttons back');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
