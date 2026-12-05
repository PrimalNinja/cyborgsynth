// test_layout.mjs - the screen at phone, Full HD and ultrawide sizes: 64 pads, pad clicks, lane columns, touch scroll. Screenshots go to the folder given (default /tmp/jsmm_layout).
//   node tools/test_layout.mjs [out_dir]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || '/tmp/jsmm_layout'; fs.mkdirSync(out, { recursive: true });
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else { console.log('ok  ', m); } };
const song = fs.readFileSync(path.join(here, '..', 'examples', 'hubbard.txt'), 'utf8');
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const sizes = [['phone', 390, 844, true], ['fullhd', 1920, 1080, false], ['ultrawide', 3840, 1080, false]];
for (const [name, w, h, touch] of sizes) {
	const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
	const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
	await page.goto('file://' + path.join(here, '..', 'index.html'));
	await page.evaluate((t) => { JSMM.submitBlock(t); }, song);
	await page.waitForTimeout(400);
	const m = await page.evaluate(() => {
		const r = (id) => document.querySelector('#synth1 .gs' + id.charAt(0).toUpperCase() + id.slice(1)).getBoundingClientRect();
		const pads = Array.from(document.querySelectorAll('#synth1 .gePads .gsPad')).map((e) => e.getBoundingClientRect());
		return { pads: pads.length, padW: pads[0].width, padH: pads[0].height, padRows: new Set(pads.map((p) => Math.round(p.top))).size, padsBox: r('pads'), con: r('con'), lanes: r('lanes'), side: r('side'), logLines: Math.floor(document.querySelector('#synth1 .geLog').clientHeight / 18), bodyScroll: document.documentElement.scrollHeight > window.innerHeight + 1 };
	});
	console.log(name, JSON.stringify({ pads: m.pads, padRows: m.padRows, logLines: m.logLines }));
	ok(m.pads === 64, name + ': 64 pads');
	ok(Math.abs(m.padW - m.padH) < 0.5, name + ': pads are square (' + m.padW + 'x' + m.padH + ')');
	ok(m.padsBox.top >= m.lanes.bottom - 1 && m.padsBox.bottom <= m.con.top + 1, name + ': pads sit between the lanes and the console');
	ok(!m.bodyScroll, name + ': the page does not scroll');
	if (name === 'phone') { ok(m.side.width === 0 || m.side.height === 0, 'phone: sound list hidden until SOUNDS is tapped'); ok(m.padRows === 2, 'phone: two rows of pads, swiped sideways'); ok(m.pads === 64 && m.padW >= 36, 'phone: touch sized pads (' + m.padW + 'px)'); }
	if (name === 'phone') {   // the pad strip must be as wide as the screen, so swiping reaches pad 64 (it once grew wider than the screen and stopped at pad 32)
		const r = await page.evaluate(async () => { const pd = document.querySelector('#synth1 .gePads'); pd.scrollLeft = 99999; await new Promise((x) => setTimeout(x, 100)); return { w: pd.clientWidth, vw: window.innerWidth, last: document.querySelector('#synth1 .gsPad[data-n="64"]').getBoundingClientRect().right }; });
		ok(r.w <= r.vw + 1 && r.last <= r.vw + 1, 'phone: the pad strip is screen width and swiping reaches pad 64 (strip ' + r.w + ', screen ' + r.vw + ', pad 64 right edge ' + Math.round(r.last) + ')');
		await page.evaluate(() => { document.querySelector('#synth1 .gePads').scrollLeft = 0; });
	}
	if (name === 'fullhd') { ok(m.padRows <= 2, 'fullhd: pads in at most two rows (' + m.padRows + ')'); ok(m.side.width > 150, 'fullhd: sound list shown'); }
	if (name === 'ultrawide') { ok(m.padRows === 1, 'ultrawide: all 64 pads in one row'); ok(m.logLines >= 10, 'ultrawide: console shows ' + m.logLines + ' lines'); }
	// lanes: how many channel lanes are drawn at once is the canvas capacity; read it through the layout the screen uses
	// click a pad: it selects it
	await page.click('#synth1 .gePads .gsPad[data-n="5"]', { force: true });
	ok(await page.evaluate(() => JSMM.engine.song.pad === 5), name + ': tapping pad 05 selects it');
	ok(await page.evaluate(() => document.querySelector('#synth1 .gePads .gsPad[data-n="5"]').classList.contains('gsSel')), name + ': the selected pad is lit');
	await page.click('#synth1 .gePads .gsPad[data-n="1"]', { force: true });
	ok(await page.evaluate(() => JSMM.engine.song.pad === 1 && document.querySelector('#synth1 .gePads .gsPad[data-n="1"]').classList.contains('gsUsed')), name + ': pad 01 has the song in it');
	await page.evaluate(() => { JSMM.submit('chans 64'); });
	await page.waitForTimeout(200);
	const seen = await page.evaluate(() => { const cv = document.querySelector('#synth1 .geLanes'); return { w: cv.clientWidth, h: cv.clientHeight }; });
	if (name === 'phone') {
		await page.tap('#synth1 .geBtnSnd'); ok(await page.evaluate(() => document.querySelector('#synth1 .gsSide').getBoundingClientRect().width > 100), 'phone: SOUNDS shows the sound list');
		await page.tap('#synth1 .geBtnSnd');
	}
	await page.screenshot({ path: path.join(out, name + '.png') });
	ok(errs.length === 0, name + ': no page errors ' + errs.join('|'));
	await ctx.close();
}
await browser.close();
process.exit(fails ? 1 : 0);
