// LOAD and SAVE in the header: SAVE downloads the song file, LOAD opens the picker and the file brings the song back. Nothing is kept in the browser.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium } = require('playwright'); const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; function ok(c, m) { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + path.resolve(here, '../index.html')); await page.waitForTimeout(500);
await page.evaluate(() => JSMM.engine.exec('demo')); await page.waitForTimeout(200);
const dl = page.waitForEvent('download'); await page.click('#synth1 .geTop [data-cmd="save"]'); const d = await dl; const f = '/tmp/test_files_song.json'; await d.saveAs(f);
ok(/\.jsmm\.json$/.test(d.suggestedFilename()), 'the SAVE button downloads a song file: ' + d.suggestedFilename());
await page.evaluate(() => JSMM.engine.exec('new')); ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 0), 'new empties the song');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#synth1 .geTop [data-cmd="load"]')]); await fc.setFiles(f); await page.waitForTimeout(500);
ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 5), 'the LOAD button opens the picker and the file brings the song back');
await page.reload({}); await page.waitForTimeout(600);
ok(await page.evaluate(() => JSMM.engine.song.sounds.length === 0), 'a reload starts empty: the song is not kept in the browser');
// nothing is written to the browser's storage: no IndexedDB database, no localStorage keys
await page.evaluate(() => { JSMM.engine.exec('demo'); JSMM.engine.exec('lib save kick'); }); await page.waitForTimeout(2000);
const st = await page.evaluate(async () => { const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : []; return { dbs, ls: localStorage.length, ck: document.cookie.length }; });
ok(st.dbs.length === 0 && st.ls === 0 && st.ck === 0, 'nothing is stored in the browser: ' + JSON.stringify(st));
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
