# irqcheck.py

What it does: the timing check. Runs build/test/CYBSYNTH.NEX on tools/zxsynth_run.py with the Next's interrupt as the Next has it (NEXTIRQ=1) and the wait states of 28 MHz (WAIT28=1) and measures the editing play and the plain player for all six songs, the handover from one to the other, and one held key: rows a second against the song's own speed, the AY writes on the 20 ms grid, how much of the DAC's output is a repeat of the ring's lap before (the soft SID not fed in time), no interrupt with SP off the real stack. PASS / FAIL a line; exit code 1 on a FAIL.

Build: node tools/build.mjs --test first. Needs python3, numpy, the z80 module and NTC (../ntc2, NTC_DIR or --ntc=DIR).

Run: `python3 tools/irqcheck.py [--nex=build/test/CYBSYNTH.NEX] [--seconds=12]` (about six minutes: the wait states make the host slow). Run it before every drop.

HZ60=1: the same check with a 60 Hz display. Run both before every drop.

On CYBSYNTHPLUS.NEX the first two lines (NEONRAIN by the song inside the NEX) do not apply: it starts with YAADUMD6, 7 rows a second and no AY.
