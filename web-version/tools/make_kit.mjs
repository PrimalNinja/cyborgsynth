// make_kit.mjs - writes kit.js, the digidrums a .CYS song without a kit of its own plays: the ZXN+ version's built in kit (its build/EMBKIT0.BIN - EMBKIT6.BIN).
//   node tools/make_kit.mjs <the ZXN+ version's build folder>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const all = Buffer.concat([0, 1, 2, 3, 4, 5, 6].map((n) => fs.readFileSync(path.join(process.argv[2], 'EMBKIT' + n + '.BIN')))); let end = 256;
for (let i = 0; i < 16; i++) { if (all[i * 4 + 2]) end = Math.max(end, (all[i * 4] - 18) * 8192 + (all[i * 4 + 1] - 224) * 256 + all[i * 4 + 2] * 256); }
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kit.js');
fs.writeFileSync(out, '// kit.js - the digidrums of the ZXN+ version (tools/make_kit.mjs): a table, then 8 bit samples at 14113 Hz, as base64 text.\n// (c) 2026 Cyborg Unicorn Pty Ltd\nvar g_strCysKit = \'' + all.subarray(0, end).toString('base64') + '\';\n');
console.log('wrote kit.js: ' + end + ' bytes of samples');
