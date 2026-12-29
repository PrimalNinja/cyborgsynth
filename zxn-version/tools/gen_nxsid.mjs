// gen_nxsid.mjs - builds the soft SID's assembly: tools/nxsid.asm with the voice routines and the tables put in.
//   node tools/gen_nxsid.mjs [out.asm]      (default build/nxsid_full.asm)
//   Every MUL D,E (a Z80N opcode the test hosts' Z80 does not have) is given a label nxm_N: the hosts put a breakpoint on each and do the multiply
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(here, '..', 'build', 'nxsid_full.asm');
// NX_PLUS=1: ZXN+'s, six voices at 14113 Hz, from nxsid6.asm
const PLUS = !!process.env.NX_PLUS;
let s = fs.readFileSync(path.join(here, PLUS ? 'nxsid6.asm' : 'nxsid.asm'), 'utf8');
// NX_OFF=1: a test build with the soft SID off (nx_init and nx_tick return at once: no DMA, no DAC samples, the AYs alone)
if (process.env.NX_OFF) s = s.replace('nx_init:\n', 'nx_init:\n            ret\n').replace('nx_tick:\n', 'nx_tick:\n            ret\n');
const RATE = [9, 32, 63, 95, 149, 220, 267, 313, 392, 977, 1954, 3126, 3907, 11720, 19532, 31251];
const rinc = RATE.map((r) => Math.min(65535, Math.floor(1e6 / 300 * 256 / r)));

// ---- the band tables: harmonics in the 12 tables, the pitch limits (F, the SID's register) up to which each serves
const HARM = [64, 48, 32, 24, 16, 12, 8, 6, 4, 3, 2, 1];                  // table j (in memory order)
const bth = HARM.map((h, j) => (j === HARM.length - 1 ? 65535 : Math.min(65535, Math.floor((PLUS ? 106000 : 117440) / h)))); // 7000 Hz (6320 with 14113 Hz) / H / (1e6 / 2^24)
const hb = HARM.slice().reverse();                                          // ascending: the order the generator meets them
const hp = hb.map((h) => HARM.indexOf(h));                                  // their table index (+ the page of NXBT)
const sin = Array.from({ length: 256 }, (_, k) => Math.round(127 * Math.sin(2 * Math.PI * k / 256)));
const wts = Array.from({ length: 64 }, (_, k) => Math.max(1, Math.round(127 / (k + 1))));
const rows = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push('            db      ' + a.slice(i, i + n).join(', ')); return r.join('\n'); };
const data = `nx_rinc:    dw      ${rinc.join(', ')}
nx_bth:     dw      ${bth.join(', ')}
nx_bpg:     db      ${HARM.map((h, j) => `high NXBT + ${j}`).join(', ')}
nx_hb:      db      ${hb.join(', ')}, 255
nx_hp:      db      ${hp.map((j) => `high NXBT + ${j}`).join(', ')}
nx_w:\n${rows(wts, 16)}
nx_sin:\n${rows(sin, 16)}
`;

// ---- the voice loops: two samples a round; the sample = (U * K >> 8) - bias, added to the plane, with the multiply, the plane's address (HL') and the
// round count (B') in the shadow registers (C' = K). H = the band's table all through a loop
const sites = { bias: [], pwh: [] };
const site = (kind) => { const c = sites[kind].length; const l = `nx_${kind}${c}`; sites[kind].push(l); return l; };
const pls = [], phs = [];
const shadow = (cnt) => `            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
${cnt}            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
`;
const head = (n) => `${n}:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
${shadow('            srl     a\n')}            ld      a, (nx_band)
            ld      h, a
`;
const tail = (n) => `            jp      nz, ${n}_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
`;
// the sample's end; last: the round counted too (exx leaves the flags)
const fin = (last) => `            exx
            ld      d, a
            ld      e, c
            MULDE
            ld      a, d
${site('bias')}:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
${last ? '            dec     b\n' : ''}            exx
`;
const adv = '            add     ix, de\n            ld      a, b\n            adc     a, c\n            ld      b, a\n';
const tri = '            ld      a, b\n            add     a, a\n            ld      l, a\n            sbc     a, a\n            xor     l\n';
const gate = () => { const c = pls.length; pls.push('nx_pl' + c); phs.push('nx_ph' + c); return `            ld      a, ixh\nnx_pl${c}:     sub     0\n            ld      a, b\nnx_ph${c}:     sbc     a, 0\n            ccf\n            sbc     a, a\n`; };
const saw = () => '            ld      l, b\n            ld      a, (hl)\n';
const sample = (body, last) => adv + body() + fin(last);
const R = (n, body) => head(n) + `${n}_l:\n` + sample(body, false) + sample(body, true) + tail(n);
let r = '';
if (!PLUS) r += R('nv_tri', () => tri);
if (!PLUS) r += R('nv_saw', () => saw());
// the pulse: half the difference of two band-limited saws, PWH apart, round NX_PMID: 11 to 209 and the low bands' overshoot, so nothing clips
if (!PLUS) r += R('nv_pul', () => `            ld      a, b
${site('pwh')}:  sub     0
            ld      l, a
            ld      a, (hl)
            ld      l, b
            sub     (hl)
            rra
            add     a, NX_PMID
`);
r += R('nv_psaw', () => gate() + `            ld      l, b
            and     (hl)
`);
r += R('nv_ptri', () => gate() + '            ex      af, af\'\n' + tri + '            ld      l, a\n            ex      af, af\'\n            and     l\n');
// the noise: IX the accumulator, DE its step, BC the LFSR
r += `nv_noise:
            ld      ix, (nx_vs)
            ld      c, (ix+V_NS)
            ld      b, (ix+V_NS+1)
            ld      e, (ix+V_NACC)
            ld      d, (ix+V_NACC+1)
            push    de
            ld      de, (nx_inc)
            pop     ix
${shadow('')}nv_noise_l: add     ix, de
            jr      nc, nvn_k
            srl     b
            rr      c
            jr      nc, nvn_k
            ld      a, b
            xor     #B4
            ld      b, a
nvn_k:      ld      a, b
${fin(true)}            jp      nz, nv_noise_l
            push    ix
            ld      ix, (nx_vs)
            ld      (ix+V_NS), c
            ld      (ix+V_NS+1), b
            pop     de
            ld      (ix+V_NACC), e
            ld      (ix+V_NACC+1), d
            ret
`;
// ZXN+: the ready made waves, four samples a round: IX the phase, DE its step, B the level's page, HL the plane
const fs4 = (body) => Array.from({ length: 4 }, body).join('');
s = s.replace('; @@FSAW@@', fs4(() => '            add     ix, de\n            ld      c, ixh\n            ld      a, (bc)\n            add     a, (hl)\n            ld      (hl), a\n            inc     l\n'));
if (PLUS) s = s.replace('; @@FPUL@@', fs4(() => `            add     ix, de
            ld      a, ixh
${site('pwh')}:  sub     0
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            ld      a, ixh                  ; less the wave there: the saw is odd, so - saw(p) = saw(- p)
            cpl
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
`));
const patch = (list) => list.map((l) => `            ld      (${l} + 1), a`).join('\n');
s = s.replace('; @@ROUTINES@@', r);
s = s.replace('; @@PATCHL@@', patch(pls)).replace('; @@PATCHH@@', patch(phs));
s = s.replace('; @@PATCHW@@', patch(sites.pwh));
s = s.replace('; @@PATCHD@@', patch(sites.bias));
s = s.replace('; @@DATA@@', data);
let nm = 0;
s = s.replace(/^(\s*)MULDES?\b.*$/gm, (m0, ind) => `nxm_${nm++}:` + ind.slice(0, Math.max(1, ind.length - 8)) + 'mul     d, e');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, s);
console.log('wrote', out, s.split('\n').length, 'lines,', nm, 'MUL D,E');
