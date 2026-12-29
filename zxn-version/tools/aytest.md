# aytest.asm, aytest_scr.py

What it does: build/test/AYTEST.NEX, a test for a real Next: one held AY tone (three from key 3), and keys 1 to 9 add what the program does to the machine, one thing at a time: 28 MHz, TurboSound, the DAC on, the DMA playing silence, the 300 Hz interrupt, the soft SID, the AY registers rewritten, a disk call. The first number that sounds dirty names the cause. NextRegs 06, 08, 09 and 07 are read back from the machine and shown.

Build: in a folder with aytest.asm, build/nxsid_full.asm, aytest.scr and aytest.hex (both made by `python3 aytest_scr.py FOLDER`): `sjasmplus --zxnext aytest.asm`.

# aytest2.asm, aytest2_scr.py

What it does: build/test/AYTEST2.NEX, the second step: the same chord, and exact octaves, on one AY and on three, loud and quiet, and panned. No DMA, DAC or interrupts. A chord C E G in AY periods beats about 5 times a second on any chip; octaves (periods 836, 418, 209) can not. Build as aytest.asm, with aytest2_scr.py (nxsid_full.asm is not needed).

# aytest3.asm, aytest3_scr.py

What it does: build/test/AYTEST3.NEX: one chord on one AY, the machine set up differently by each key (clock, YM / AY mode, mono, tuning). Built as aytest2.asm.

# aytest4.asm, aytest4_scr.py

What it does: build/test/AYTEST4.NEX: nine channels at once on the three AYs, in exact proportion so nothing can beat; the same notes as SOUND periods 480,384,320,240,192,160,120,96,80 on a CPC with a PlayCity. Built as aytest2.asm.

# aytest5.asm, aytest5_scr.py

What it does: build/test/AYTEST5.NEX: the AY part of NEON RAIN (build/ayreplay.bin) at 50 Hz, with keys that take the drums out, alone, or change their noise pitch and volume. Built as aytest2.asm, with ayreplay.bin beside it.
