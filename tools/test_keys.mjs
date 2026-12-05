// test_keys.mjs - the KEYS button and keyboard note entry in the real page
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
const type = async (t) => { await page.click('#synth1 input.geIn'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
await type('new'); await type('snd lead saw'); await type('snd bass tri');
await page.click('#synth1 .geSnds li:nth-child(1)');   // a click selects the instrument
await page.click('#synth1 .geBtnKeys'); await page.waitForTimeout(200);
ok(await page.evaluate(() => JSMM.engine.keys.on && document.querySelector('#synth1').classList.contains('gsKeysOn') && /KEYS/.test(document.querySelector('#synth1 .geTop').textContent)), 'the KEYS button turns note entry on and shows it');
await page.keyboard.press('3'); await page.keyboard.press('c'); await page.keyboard.press('e'); await page.keyboard.press('Shift+G');
const cells = await page.evaluate(() => JSON.stringify([1, 2, 3].map((i) => JSMM.engine.song.channels[0].steps[i] && JSMM.engine.song.channels[0].steps[i].n)));
ok(cells === '[48,52,56]', 'octave 3: c e shift+g enter C3 E3 G#3 on the selected channel (' + cells + ')');
ok(await page.evaluate(() => document.querySelector('#synth1 input.geIn').value === ''), 'the letters did not go into the console');
const first = await page.evaluate(() => JSMM.engine.keySound().name); ok(first === 'bass' || first === 'lead', 'the instrument is the clicked sound (' + first + ')');
await page.click('#synth1 .geBtnKeys'); await page.waitForTimeout(100);
await page.evaluate(() => JSMM.engine.exec('chans 3'));
const lb = await page.evaluate(() => { const r = document.querySelector('#synth1 .geLanes').getBoundingClientRect(); return { x: r.left, y: r.top }; });
await page.mouse.click(lb.x + 14, lb.y + 8 + 44 * 2 + 10);   // the label of channel 3
await page.waitForTimeout(150);
ok(await page.evaluate(() => JSMM.engine.keys.on && JSMM.engine.keys.ch === 3), 'clicking a channel label turns keys on and selects that channel (ch ' + await page.evaluate(() => JSMM.engine.keys.ch) + ')');
await page.mouse.click(lb.x + 300, lb.y + 8 + 10); await page.waitForTimeout(150);
ok(await page.evaluate(() => JSMM.engine.keys.ch === 1 && JSMM.engine.keys.step > 1), 'clicking a step selects channel and step (' + await page.evaluate(() => JSMM.engine.keys.ch + '/' + JSMM.engine.keys.step) + ')');
await page.keyboard.press('Escape'); await page.waitForTimeout(150); ok(await page.evaluate(() => !JSMM.engine.keys.on && !document.querySelector('#synth1').classList.contains('gsKeysOn')), 'esc leaves keys mode');
await page.keyboard.type('hi'); ok(await page.evaluate(() => document.querySelector('#synth1 input.geIn').value === 'hi'), 'typing goes back to the console');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
