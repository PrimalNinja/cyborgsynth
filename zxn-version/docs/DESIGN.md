# Design

## Timing

NTC's zxn interrupt handler counts 300 ticks a second (a line interrupt every 52 raster lines) and calls one routine (ntc_irqv) once per tick, missed ticks included. Player.pl_event is hooked in front of what was there (Option Class Interrupt Frame keeps the handler and its tick counting in the program) and always runs. It switches to its own 256-byte stack and saves every register it uses.

A frame is 6 ticks. Each tick makes the soft SID's samples (nx_tick), then does one slice of the frame:

- 0: the sequencer (when a row is due), the frame counter
- 1-3: the voices, four at a time
- 4: the mixers (the AY volumes, the SID registers)
- 5: the chip registers to the three AYs (only the changed ones)

NoteOn from the keyboard is done directly (NTC lets interrupts in only between keywords).

## Soft SID (tools/nxsid.asm, generated into src/Sid.cls)

- Three voices, a 24-bit phase each, F x 64 added per sample at 15625 Hz.
- Saw and pulse are band-limited. nx_init (nx_gen, about 0.4 s) makes 12 tables of 256 points (NXBT, #C000-#CBFF) from a 256-byte sine table (NXWK) with harmonic counts 64, 48, 32, 24, 16, 12, 8, 6, 4, 3, 2, 1, so no harmonic goes above 7 kHz. A voice picks the table by its pitch. The pulse is half the difference of two saws (BT[phase - width] - BT[phase]) round 110, with K doubled: nothing clips. Triangle and noise (16-bit LFSR) are plain. Pulse+saw and pulse+triangle are the plain pulse gate ANDed with the band-limited saw or triangle.
- Every wave is a byte U with a known mean M (saw, triangle, noise 128; pulse 110; p+saw, p+tri from the width). Sample = hi(U x K) - hi(K x M), K = hi(ENV x 96) (75 for triangle, noise, p+tri). So the sample is centred whatever the wave and width are, and the envelope is a multiply, not 16 steps: the volume moves smoothly every tick. The multiply is the Z80N MUL D,E.
- ADSR stepped per tick. The three voices are summed as signed bytes in a plane; the ring gets the plane + 128 (silence = 128).
- Filter: a Chamberlin state variable filter (nx_svf) with LP, BP, HP in any mix and resonance (q = 180 - 10 x RES). Cutoff coefficient f = 3 + hi(FC x 153), FC = SID reg22 x 8 + (reg21 and 7), clamped to 127. It runs on sample pairs (one step per two samples, 7.8 kHz): the cutoff is good from 30 Hz to about 1.2 kHz. Above that the pair rate lets the 3-5 kHz band through (reg22 = 25 measured: -5 dB at 3 kHz and -0.7 dB at 3.5 kHz). A full-rate filter with three voices costs about 92k T a tick, over the budget, so it is not there. Filtered voices are summed into their own plane, the unfiltered ones are added after it with saturation.
- The Player writes reg22 = fcut x 5/4 (instrument cutoff 0-15, so 0-18, 30 Hz to 0.9 kHz). Before it was fcut x 16 and the filter was bypassed at reg22 of 60 or more, so every instrument with cutoff 4 or more was never filtered.
- The output goes to a 1K ring (NXRING) that the zxnDMA plays to the DAC (port #DF) at 15625 Hz in auto-restart mode. The writer stays NX_LEAD (256) samples ahead of the DMA position.

Cost per 300 Hz tick at 28 MHz (93,333 clocks at 50 Hz, 78,251 at 60 Hz), without wait states: one saw voice 12.6k, one pulse voice 14.2k, three voices 28.6k, three voices with the filter 52.6k. The Next adds a wait state to every memory read at 28 MHz, about a quarter more: in the songs the SID then takes 43k-66k on average and 80k at most, and with the player's slice (22k at most) the worst tick was 94k. A tick that goes over makes the next one late, and with three voices and the filter there is little left for BASIC, so the cost matters: the AY notes come from the same tick, and a SID that does not fit makes the AYs late too.

If the writer falls behind (the DMA has passed it: the lead reads as half the ring or more) it starts again 64 samples ahead. A tick makes at most 62 samples (it plays 52), so catching up does not make the next tick later.

Measured (tools/check_nxsid.py): energy that is not a harmonic, saw 880 Hz -33.8 dB (was -11.5), 3520 Hz -33.5 dB (was -6.2); the rest is the 8-bit quantisation (about 6 bits a voice). Mean of the output 128 for every wave (was 0-201 moving with the note; 20% of the variance was under 20 Hz, now under 0.3%).

## Memory

- Program in banks 0-2 (#0000-#BFFF); NTC reserves #BA00-#FFFF. The arrays end at #B853.
- NXBT (#C000-#CBFF), NXWK (#CC00-#CFFF) and NXRING (#D000-#D3FF) live in the ULA bitmap RAM, which the opaque tilemap covers. The interrupt vectors are at #D400-#D41F.
- Tilemap text at #E000, tiles at #EC00 (80x32, Mode 2).

## AY

The Next's AY clock is 1.75 MHz (28 MHz / 16; a table made for the 128K's 1.7734 MHz played every note about 23 cents flat), so the period table is generated for it (tools/gen_tables.mjs, each note rounded on its own) and clamped to 4095. The AY period is an integer, so the tuning is off by up to 10 cents in octave 6 and 20 cents in octave 7 (the SID table is within 1 cent; B-7 clamps 20 cents flat): C-0 to G#0 clamp. NextReg 8 enables TurboSound and the DAC. By default each AY's channel A is heard on the left only, C on the right only and B on both, which put the lead, the arpeggio and the kick all in the left speaker; NextReg 9 (bits 7-5) makes each chip mono, and the chip select sends it to a side: #FFFD = #FF AY1, both; #BE AY2, right; #DD AY3, left (tracks 1-3, 4-6, 7-9, as the CPC with its PlayCity).

## NTC notes that matter for the asm

- A lone `ret` line in an #asm block that contains branches is turned into a jump to the thread. Player.Engine labels its returns (pr_done: ret) to keep real returns.
- Thread SP is the instruction pointer: asm called from BASIC switches with `ld sp,(ntc_csp)` and back.

## The two ways to play, and the tick

The Next's INT is a pulse of 32 to 36 CPU clocks (a little over a microsecond at 28 MHz) and NTC's normal mode runs with interrupts off between keywords, so most pulses would fall between two safe points and be lost. The Next can hold the interrupt instead: NextReg #C0 bit 0 (hardware IM2 mode) latches the line interrupt until the Z80 takes it. That works only with the Z80 in IM 2. In IM 1 with the bit set the Next gives no line interrupt at all: no pulse, and the held one is not passed on (im2_peripheral.vhd, im2_device.vhd).

So Player.IrqOn puts the Z80 in IM 2: 16 vectors at #D400 (the ULA bitmap RAM, under the tilemap), all pointing at NTC's handler, I = #D4, #C4 = 2 (the line interrupt), #C0 = 1. The handlers end in reti, which is what ends the interrupt for the Next. NTC's ntc_zxn_inthold is not used: it sets #C0 and leaves the Z80 in IM 1.

- **Editing play** (CAPS+P, CAPS+R): NTC BASIC keeps running, the screen follows the song. An interrupt waits for NTC's next safe point; NTC's handler counts the ticks that passed, so a tick can be late but the tempo holds.
- **Plain player** (CAPS+ENTER): the exact one. Player.PlainRun hands the machine to assembler as NTC.md describes for any #asm that calls: `ld (ntc_ip), sp / ld sp, (ntc_csp)`, a loop on the real stack, `ld sp, (ntc_ip)` to give it back. It points the vectors at its own handler (pr_isr) and sets the line interrupt itself; the loop is HALT, with the interrupts on. A tick that comes while the event is still running is taken as soon as it ends.
- **Files** (CAPS+S, CAPS+L): the DOS call puts the ROM over #0000-#3FFF and uses #5C00, where the event's code is, and may page over #C000-#FFFF, where the ring and the vectors are. Player.FileBegin takes the event out, stops the DMA and goes back to NTC's usual interrupts (IM 1, #C0 = 0: the SD driver wants them); Player.FileEnd starts them again. src/FileSystem.cls is NTC's zxn class with one change: it keeps the folder the NEX was started from (NTC's goes to the card's top on its first call, and the songs beside the NEX were not found).

If the soft SID is not fed in time the DMA plays the ring again: old samples, spliced every 65 ms, heard as noise in the shape of the music. tools/irqcheck.py measures it.

## The editor's speed

The editor is NTC BASIC and gets what the player leaves. These parts are machine code, because in BASIC they held the main loop to 3-7 passes a second while a song played (key taps were missed and a page of the pattern took up to 0.8 s): Kbd.Scan (the CPC matrix from the Spectrum's, 56-90 ms before), Kbd.Held / Hit / Idle, Screen.TextRaw, Screen.Grid (the cells and the row numbers, only what changed), Screen.Meters. The keys are looked at only while one is down. Screen.Text, Bar and Forget are too, and a new page of the pattern is drawn in slices that end with the frame (Ui.Fill, Screen.Slice). In PULSENGN, whose three SID voices and filter take 71% of the CPU (the player's slice 8% more), the loop runs once a frame, 50 a second, for the whole song; every row is drawn at most 17 ms after it plays. A change of view takes 60-130 ms. tools/uitime.py measures it, tools/kbdcheck.py checks the keyboard code.

## 50 and 60 Hz displays

While a song plays (either player) the interrupt handler is the player's own (Player.PlainRun's pr_isr; Play puts it in with pr_on, Stop takes it out with pr_off, and NTC's handler is back). NTC's handler (ntc_irq) takes a frame for 312 raster lines. A 60 Hz display has about 262: when a tick came a little late near the frame's end, NTC's sum was out and the next tick was a whole frame (16.8 ms) away. The SID's ring ran dry and the music skipped. pr_on reads NextReg 5 bit 2 and wraps the lines at 262 or 312, so a tick is always 52 lines: 300 a second at 50 Hz, 302 at 60 Hz (a song used to play 20% fast at 60 Hz). pr_late: when a tick comes so late that the next line has passed too, both are run at once instead of waiting a frame.

## Patterns: the slots and the extra memory

Song keeps up to 64 patterns in the Next's 8K pages 46-53 (8 to a page: the notes, then the instrument / volume bytes) and 8 of them at a time in the main memory (Cn, Cx: the slots). Slo says where each pattern is (its slot, 255 the extra memory, 254 empty, 253 on its way out). Song.Ahead brings in the pattern playing and the next one in the order; the main loop calls it while a song plays, and so does the plain player's loop. The page is shown at #E000 (MMU slot 7), where there is only the tilemap: a copy of half a pattern (384 or 480 bytes) is one LDIR with the interrupts off, about a tenth of a tick, then they are let in. The player only looks in the slots.

The song inside the NEX has its patterns in banks 23-26, which are those pages, so nothing is copied at the start.

Song files: version 1 is 16 patterns of 12 tracks (all the notes, then all the instrument / volume bytes); version 2 up to 64 patterns of 12 tracks (after the instruments 16 bytes: the number of patterns, of tracks, zeros; then each pattern's notes and its instrument / volume bytes); version 3 the same with 15 or 16 tracks (ZXN+). A song is saved as version 1 when it fits.

## ZXN+ (PLUS)

build.mjs --plus compiles the same source with PLUS defined: Song.NTRK is 16 (the last is the digidrum: README.md), the second SID's registers are at Chips.Rs + 32, and the soft SID is tools/nxsid6.asm in place of nxsid.asm. It has six voices and no filter, 14113 samples a second. The ring is played at 28226 (the DMA's prescaler 31): the sample between every two is their mean, so the DAC's steps are above hearing.

The waves are read ready made. At the start (nx_lev, about 0.7 s) every band-limited saw and the triangle are written out at 64 levels, 256 bytes each, in the 8K pages 54-79; a voice's page is shown at #E000 (MMU slot 7) while its samples are made, and what was there is put back (the main program may be copying a pattern by way of the same slot). A saw's or triangle's sample is a 16-bit phase step, a read and an add; a pulse is two reads. The phase is kept to 24 bits from tick to tick. Voices 1-3 and 4-6 have a plane each and the output is the mean of the two, so nothing clips. Noise and the combined waves are made as in nxsid.asm.

A tick, with the wait states (tools/test_nxsid.py): 13,200 T with no voice sounding, 18,400 with a saw, 56,000 with six voices, 61,700 with six pulses, of 93,333.

## The interrupt's reti

The Next holds a line interrupt that comes while the Z80 has its interrupts off, but not one that comes between its taking of an interrupt and that one's reti: the reti clears it (im2_peripheral.vhd, im2_isr_serviced), and the line does not come round again for a frame. An event that ran past the next tick lost seven ticks that way, and the ring was played again meanwhile: the stutter. Player's handler (pr_isr) therefore gives the reti first and runs the event after it, interrupts still off. tools/zxsynth_run.py does not have this rule; tools/jnextcheck.py plays in JNEXT, which does.
