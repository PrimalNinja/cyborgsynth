# gen_acid.mjs

What it does: writes build/EMBACID.BIN, the 303 waves of ZXN+'s soft SID (Next bank 40): one cycle of a saw and of a square through a resonant four pole low pass, at 32 cutoffs from 1.3 to 40 times the note's pitch. nx_acid in nxsid6.asm makes the 7 quieter levels at start-up. RESO is the resonance (4 would whistle by itself), DRIVE the overdrive.

Build: nothing. Needs node. Run: `node tools/gen_acid.mjs [out.bin]`. build.mjs --plus runs it.
