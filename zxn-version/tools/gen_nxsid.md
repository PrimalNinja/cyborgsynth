# gen_nxsid.mjs

What it does: generates the unrolled parts of the soft SID from tools/nxsid.asm: the voice routines (nv_*), the band-limited tables' data, the sine and weight tables, the voice loops (each MUL labelled nxm_N) and the filter multiplies. Writes build/nxsid_full.asm.

Build: nothing. Run: `node tools/gen_nxsid.mjs` (build.mjs runs it through gen_sid_cls.mjs).

Test option: NX_OFF=1 node tools/build.mjs makes a build with the soft SID off (nx_init and nx_tick return at once: no DMA, no DAC samples, the AYs alone). Do not ship that build as the program.
