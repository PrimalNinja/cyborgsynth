# ayreplay.asm, make_ayreplay.mjs

What it does: a test NEX. Replays 18 s of the AY register writes that the Cyborg Synthesizer player made for NEONRAIN.CYS, one frame at a time from a 50 Hz interrupt, like a plain game music player. No tracker, no soft SID, no event slices, no NTC. It loops. make_ayreplay.mjs turns the log of tools/zxsynth_run.py (--log) into build/ayreplay.bin.

Variants, to find which thing the real program does breaks the sound (each adds one):
- AYREPLAY.NEX: TurboSound on, the AY writes, nothing else.
- AYREPLAY_28.NEX: + the CPU at 28 MHz (NextReg 7 = 3).
- AYREPLAY_DAC.NEX: + the DACs on (NextReg 8 bit 3) and the zxnDMA playing a ring of 1024 silent samples (128) to port $DF at 15625 Hz, as the soft SID does with no voice playing.
- AYREPLAY_ALL.NEX: both.
- AYREPLAY_L300.NEX: the clock as NTC does it instead of the 50 Hz frame interrupt: the ULA interrupt off, the line interrupt every 52 raster lines (300 a second), the frame's writes on the 6th tick. AYREPLAY_L300_28.NEX: that and 28 MHz. (-DVLINE)

Build: node tools/make_ayreplay.mjs ayregs.txt 2 20; then in tools/: sjasmplus --zxnext -DOUTNEX=\"../build/test/AYREPLAY.NEX\" ayreplay.asm (add -DV28 and/or -DVDAC for the variants, and change the output name).
Run: put the NEX on the Next's SD card and run it.

AYREPLAY_DEMO.NEX: the same plain loop, but replaying the built-in DEMO TUNE (what CYBSYNTH.NEX plays when it finds no NEONRAIN.CYS on the card). Made from a host run with no song file: node tools/make_ayreplay.mjs ayregs.txt 2.07 22. The soft SID's bass is not in a replay (AY writes only).
