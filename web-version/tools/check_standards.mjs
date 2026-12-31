// check_standards.mjs - checks engine.js, ui.js, synth.js, chips.js, kit.js and ui.css against the coding standards. Run from the project: node tools/check_standards.mjs
// ES5 only (acorn ecmaVersion 5), no continue, one return at the end of each function, braces always and { on its own line,
// names: _a on arguments, m_ on module-level variables, g_ on globals, datatype prefix str int arr obj by var, CSS classes gs ge gb.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire('/opt/npm-tools/node_modules/'); const acorn = require('acorn');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..');
const bad = []; const say = (f, line, msg) => bad.push(f + ':' + line + ' ' + msg);
const TYPE = '(str|int|arr|obj|by|var)'; const reLocal = new RegExp('^' + TYPE + '[A-Z0-9][A-Za-z0-9]*$'), reArg = new RegExp('^' + TYPE + '[A-Z0-9][A-Za-z0-9]*_a$'), reMod = new RegExp('^m_' + TYPE + '[A-Z0-9][A-Za-z0-9]*$'), reGlob = new RegExp('^g_' + TYPE + '[A-Z0-9][A-Za-z0-9]*$'), reConst = /^[A-Z][A-Z0-9_]+$/;
const isFn = (n) => n && /^Function/.test(n.type);
function kids(n, cb) { for (const k of Object.keys(n)) { if (k === 'loc' || k === 'start' || k === 'end') continue; const v = n[k]; if (Array.isArray(v)) { v.forEach((c) => { if (c && typeof c.type === 'string') cb(c, n); }); } else if (v && typeof v.type === 'string') cb(v, n); } }
function patNames(p, out) { if (!p) return; if (p.type === 'Identifier') out.push(p); }
for (const file of ['engine.js', 'ui.js', 'synth.js', 'chips.js', 'kit.js']) {
  const src = fs.readFileSync(path.join(root, file), 'utf8'); const lines = src.split('\n');
  let ast; try { ast = acorn.parse(src, { ecmaVersion: 5, locations: true, allowReturnOutsideFunction: false }); } catch (e) { say(file, e.loc ? e.loc.line : 0, 'not ES5: ' + e.message); continue; }
  const moduleFns = new Set();
  (function find(n, par) { if (n.type === 'CallExpression' && /engine|synth/.test(file) && n.arguments[1] && isFn(n.arguments[1])) moduleFns.add(n.arguments[1]); if (n.type === 'FunctionDeclaration' && (n.id.name === 'CyborgSynthUI' || n.id.name === 'CyborgChips')) moduleFns.add(n); kids(n, (c) => find(c, n)); })(ast);
  (function walk(n, par, fn) {
    if (n.type === 'ContinueStatement') say(file, n.loc.start.line, 'continue');
    if (n.type === 'ReturnStatement') { const body = fn && fn.body.body; if (!fn || body[body.length - 1] !== n) say(file, n.loc.start.line, 'return that is not the last statement of its function'); }
    if ((n.type === 'IfStatement' && n.consequent.type !== 'BlockStatement') || (n.type === 'IfStatement' && n.alternate && n.alternate.type !== 'BlockStatement' && n.alternate.type !== 'IfStatement') || (/^(For|ForIn|While|DoWhile)Statement$/.test(n.type) && n.body.type !== 'BlockStatement')) say(file, n.loc.start.line, 'braces left out');
    if (n.type === 'BlockStatement' || n.type === 'SwitchStatement') {
      // the { must be the first thing on its line
      let ln = n.loc.start.line, col = n.loc.start.column; if (n.type === 'SwitchStatement') { const m = lines[n.discriminant.loc.end.line - 1]; const idx = m.indexOf('{', n.discriminant.loc.end.column); if (idx >= 0) { ln = n.discriminant.loc.end.line; col = idx; } }
      if (lines[ln - 1].slice(0, col).trim() !== '' && !(n.type === 'BlockStatement' && !n.body.length)) say(file, ln, '{ is not on its own line');
    }
    if (isFn(n)) {
      const mod = moduleFns.has(n); const names = [];
      n.params.forEach((p) => { if (!reArg.test(p.name)) say(file, p.loc.start.line, 'argument ' + p.name + ' needs a datatype prefix and _a'); });
      (function decl(x, top) { if (x !== n && isFn(x)) return; if (x.type === 'VariableDeclarator') names.push(x.id); if (x.type === 'CatchClause') names.push(x.param); kids(x, (c) => decl(c, false)); })(n.body, true);
      names.forEach((id) => { const ok = mod ? (reMod.test(id.name) || reConst.test(id.name)) : reLocal.test(id.name); if (!ok) say(file, id.loc.start.line, (mod ? 'module-level ' : 'local ') + id.name + ' breaks the naming'); });
      fn = n;
    }
    kids(n, (c) => walk(c, n, fn));
  })(ast, null, null);
  ast.body.forEach((s) => { if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => { if (!reGlob.test(d.id.name) && !reConst.test(d.id.name)) say(file, d.loc.start.line, 'global ' + d.id.name + ' needs g_ and a datatype prefix'); }); });
  if (file === 'ui.js') {
    (src.match(/class="[^"']*/g) || []).forEach((c) => c.slice(7).split(/\s+/).filter(Boolean).forEach((t) => { if (t !== 'gs' && !/^g[seb][A-Z]/.test(t)) say(file, 0, 'class ' + t + ' needs gs, ge or gb'); }));
    (src.match(/element\([^)]*'\.[a-zA-Z]+'/g) || []).forEach((c) => { if (!/'\.ge[A-Z]/.test(c)) say(file, 0, 'element lookup ' + c + ' needs a ge class'); });
  }
}
const css = fs.readFileSync(path.join(root, 'ui.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
(css.match(/\.[a-zA-Z][a-zA-Z0-9_-]*/g) || []).forEach((c) => { if (!/^\.g[seb][A-Z]/.test(c)) say('ui.css', 0, 'class ' + c + ' needs gs, ge or gb'); });
if (bad.length) { console.log(bad.slice(0, 80).join('\n')); console.log(bad.length + ' standards problems'); process.exit(1); } else { console.log('all coding standards hold'); }
