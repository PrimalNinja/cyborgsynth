# gen_sid_cls.mjs

What it does: writes src/Sid.cls: the soft SID machine code (build/nxsid_full.asm, from gen_nxsid.mjs) wrapped in an NTC class. Marks nx_init and nx_tick global, rewrites `NAME equ` as `NAME: equ`, adds Sid.Start.

Build: nothing. Run: `node tools/gen_sid_cls.mjs src/Sid.cls` (build.mjs does it).
