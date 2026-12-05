// test_stems_browser.mjs <song.json> - loads the stems song in the real page, plays it, checks the long samples keep playing and that stop cuts them
import { createRequire } from 'module'; const require = createRequire('/opt/npm-tools/node_modules/');
import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
await page.setInputFiles('#synth1 input.geFile', process.argv[2]); await page.waitForTimeout(15000);
ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 6 && JSMM.engine.song.tempoMap.length > 100), 'song loaded: 6 stems and a tempo map');
await page.click('#synth1 input.geIn'); await page.keyboard.type('song play'); await page.keyboard.press('Enter');
await page.waitForTimeout(12000);   // decode time + play
const a = await page.evaluate(() => ({ state: JSMM.player.ctx && JSMM.player.ctx.state, tick: JSMM.engine.tick, pad: JSMM.engine.song.pad, tempo: JSMM.engine.song.tempo, longs: (JSMM.player.ctx._long || []).length }));
console.log(JSON.stringify(a));
ok(a.state === 'running' && a.tick > 64, 'it is playing past the first pad (tick ' + a.tick + ', pad ' + a.pad + ')');
ok(a.longs === 6, 'all 6 long samples are still sounding after the pad changed: ' + a.longs);
ok(Math.abs(a.tempo - 120) > 0.5, 'the tempo map is steering the tempo: ' + a.tempo.toFixed(2));
await page.keyboard.type('stop'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
const z = await page.evaluate(() => ({ longs: (JSMM.player.ctx._long || []).length, tempo: JSMM.engine.song.tempo }));
ok(z.longs === 0 && z.tempo === 120, 'stop cuts the samples and gives the song tempo back: ' + JSON.stringify(z));
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
