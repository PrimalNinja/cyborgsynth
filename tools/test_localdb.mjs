// LOCALDB: false (the shipped value) stores nothing; true keeps the library and history in IndexedDB between visits.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const { chromium } = require('playwright'); const here = path.dirname(fileURLToPath(import.meta.url));
let bad = 0; function ok(c, m) { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
const src = fs.readFileSync(path.resolve(here, '../ui.js'), 'utf8');
ok(/^var LOCALDB = false;/m.test(src), 'the shipped LOCALDB is false');
const tmp = '/tmp/localdb_copy'; fs.rmSync(tmp, { recursive: true, force: true }); fs.cpSync(path.resolve(here, '..'), tmp, { recursive: true, filter: (p) => !p.includes('node_modules') });
fs.writeFileSync(tmp + '/ui.js', src.replace('var LOCALDB = false;', 'var LOCALDB = true;'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + tmp + '/index.html'); await page.waitForTimeout(500);
await page.evaluate(() => { JSMM.engine.exec('demo'); JSMM.engine.exec('lib save kick'); JSMM.engine.exec('ch 1 kick at 1'); }); await page.waitForTimeout(1500);
const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)); ok(dbs.indexOf('cyborg-synthesizer') >= 0, 'LOCALDB true: the database is created: ' + dbs);
await page.reload({}); await page.waitForTimeout(800);
const ls = await page.evaluate(() => JSMM.engine.exec('lib ls')); ok(/kick/.test(JSON.stringify(ls)), 'the library entry is still there after a reload');
await page.keyboard.press('Escape');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); process.exit(bad ? 1 : 0);
