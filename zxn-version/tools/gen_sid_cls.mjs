// gen_sid_cls.mjs - writes src/Sid.cls: the soft SID's machine code (tools/nxsid.asm through gen_nxsid.mjs) inside an NTC class,
// and the places it needs: the DAC's ring and the envelope table in the ULA's screen memory (#C000-#D3FF: the tilemap covers it), the planes. Run:  node gen_sid_cls.mjs ../src/Sid.cls
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(here, '..', 'src', 'Sid.cls');
const g = spawnSync('node', [path.join(here, 'gen_nxsid.mjs')], { encoding: 'utf8' });
if (g.status !== 0) { console.error(g.stderr); process.exit(1); }
let asm = fs.readFileSync(path.join(here, '..', 'build', 'nxsid_full.asm'), 'utf8');
asm = asm.replace(/^nx_init:/m, '@nx_init:').replace(/^nx_tick:/m, '@nx_tick:').replace(/^nx_dma:/m, '@nx_dma:').replace(/^nx_dma_end:/m, '@nx_dma_end:').replace(/^nx_dig:/m, '@nx_dig:').replace(/^dg_on:/m, '@dg_on:').replace(/^dg_kit:/m, '@dg_kit:').replace(/^nx_kput:/m, '@nx_kput:');
const lines = asm.split('\n').map((l) => l.replace(/^([A-Za-z_][A-Za-z_0-9]*)\s+equ\s+/i, '$1: equ ').replace(/\s+$/, ''));
const PLUS = !!process.env.NX_PLUS;     // the ZXN+ version: six voices, 14113 Hz (gen_nxsid.mjs)
const head = `' Sid - the SID, in software: ${PLUS ? 'six voices, two SIDs, and a digidrum channel' : 'three voices'} (saw, triangle, pulse, noise and the pulse combinations, the SID's ADSR${PLUS ? '' : ', a state variable filter with resonance'})
' made as 8-bit samples at ${PLUS ? '14113 Hz (28226 with the ones between)' : '15625 Hz'} into a 1K ring that the zxnDMA plays to the DAC (port #DF). It reads the registers the player puts in
' Chips.Rs, as the SID has them, and runs 300 times a second from the player's event (nx_tick: Player.Engine's pl_event calls it).
' Machine code made by tools/gen_sid_cls.mjs from tools/${PLUS ? 'nxsid6.asm' : 'nxsid.asm'}: do not edit by hand. The tests: tools/test_nxsid.py.
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
Option Explicit

Dim spsv As Integer

' the machine code (Engine only holds it: it jumps over it when called) and its aligned places; Start makes the DMA play the ring
Public Sub Engine()
#asm
            jp sid_over
NXRS:       equ {Chips.Rs}
NXBT:       equ #C000                   ; the ULA's bitmap, which the tilemap covers: 3K of band tables (12 of 256), 1K for making them,
NXWK:       equ #CC00                   ;   then the DAC's ring (1K); #D400-#DFFF is free
NXRING:     equ #D000
NXVST:      ds ${PLUS ? 128 : 80}
${PLUS ? '' : 'NXPL:       ds 256\n'}`;
const tail = `sid_over:
#endasm
End Sub

' the ring and the tables made, the DMA playing them
Public Sub Start()
    Engine
#asm
            ld ({spsv}), sp
            ld sp, (ntc_csp)
            call nx_init
            ld sp, ({spsv})
#endasm
End Sub
`;
fs.writeFileSync(out, head + lines.join('\n') + '\n' + tail);
console.log('wrote ' + out);
