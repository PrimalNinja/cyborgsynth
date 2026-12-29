# zxsynth_run.py

What it does: runs the built CYBSYNTH.NEX on NTC's ZX Spectrum Next test host with a zxnDMA model, the DAC capture, the TurboSound AY log and a Spectrum keyboard model. Prints the screen text, saves PNG screenshots, WAV (DAC + AY) and the AY register log.

Build: node tools/build.mjs --test first. Needs python3, numpy and NTC (../ntc2 or --ntc=DIR).

Run: `python3 tools/zxsynth_run.py --nex=build/test/CYBSYNTH.NEX --files=build/test --seconds=8 --keys="0.8:song=NEONRAIN.CYS;1:+24,+57;1.3:-24,-57" --shots=3,6 --png=out.png --wav=out.wav --log=ay.txt`

Keys: `T:+n,-n,song=FILE.CYS;...`: at second T press (+) or release (-) key n (n = half row x 8 + bit: row0 CS Z X C V, row1 A S D F G, row2 Q W E R T, row3 1-5, row4 0 9 8 7 6, row5 P O I U Y, row6 Enter L K J H, row7 Space SS M N B), or inject a .CYS. Caps Shift is 0; `+0,+40` is Caps Shift+P (play).
Env: NTC_TRACEZ, NTC_TRACEZ_AFTER, NTC_TRACEZ_N (instructions kept) for the instruction trace.

Env: NTC_INTPULSE=32 makes the interrupt the Next's 32 T pulse (a program with interrupts off misses it; the run line then shows `missed`). DACRAW=file saves the DAC's samples as raw bytes. IRQLOG=1 prints, for the line interrupt NextReg writes after 1.5 s, the handler runs, the ticks a second NTC counted and the ticks per run.

The Z80N MUL D,E is a breakpoint done in Python. Env EVSTAT=1 prints the SID and player tick costs; the run also prints the late SID ticks (the DMA got ahead).

NOTETRACE=1 prints each pl_noteon call (voice, note, instrument, volume) and, for the AY voice, the period after the slide and after the vibrato with the voice time and phase.

ROWTRACE=1: prints the sequencer rows per second in each 2 s window (breakpoint at pl_row); 8.33 is right at speed 6. The host stops at a HALT; the plain player's HALT with the interrupts on is treated as a wait (HaltWait). A write of NextReg #C0 with bit 0 set (the Next's interrupt hold) makes the host hold the interrupt until it is taken instead of the 32 T pulse of NTC_INTPULSE=32.

NEXTIRQ=1: NextReg #C0 bit 0 as the Next has it: with the bit set the interrupt is held, but reaches the Z80 only in IM 2 (in IM 1: no interrupt at all; the run line says so). Without NEXTIRQ the old, wrong model above is used (held whatever the Z80's mode), which passed a build the Next gave no interrupts to. NTC_INTPULSE counts 3.5 MHz T and the Next's pulse is 32 CPU clocks, so at 28 MHz use NTC_INTPULSE=4. NTC_INTCHK=1 stops the run if an interrupt is taken with SP off the real stack.

WAIT28=1: at 28 MHz the Next adds a clock to every memory read, opcode fetches included (zxnext.vhd:3171-3181). About a quarter more time for this program: measure costs with it. Slow (about 3 s of real time a second).

HZ60=1: a 60 Hz display, 262 lines a frame.

File calls: the release NEX's rst 8 (open, close, read, write, the folder) is done on the folder of --files, so CAPS+S / CAPS+L can be run. As on a card, a change to "/" leaves the NEX's folder and the songs are not found. The `dos:` line counts the calls made in a state the DOS must not be called in (the player's interrupts or the held mode on, or the DMA playing); it must be 0.
