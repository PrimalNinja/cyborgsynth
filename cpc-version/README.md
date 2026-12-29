# CYBORG SYNTHESIZER for the Amstrad CPC

A 12 voice chiptune tracker / synth written in NTC BASIC. No command line: function keys, a cursor, and bar "knobs".
Sound goes to the CPC's AY, the PlayCity's two AYs and the Speak&SID's SID.

(c) 2026 Cyborg Unicorn Pty Ltd

## Voices

- Tracks 1-3: CPC AY
- Tracks 4-6: PlayCity AY (right)
- Tracks 7-9: PlayCity AY (left)
- Tracks 10-12: Speak&SID SID

The SID and PlayCity are looked for at start-up. A missing chip leaves its tracks silent. "PC" at the top right shows the PlayCity is on. The PlayCity is found by its timer chip, which JavaCPC, CPCEC and Caprice Forever don't emulate: there, press f. (number pad) to switch the PlayCity on by hand; press it again for off.
The pattern view shows the tracks of the chips found, all at once, with no sideways scrolling: with the SID and the PlayCity found all 12 tracks fit (6 columns a track, cells written without their spaces: `C-41F` is note C-4, instrument 1, volume F); with fewer chips only their tracks are shown, 8 columns each (3 tracks with the CPC's AY alone, 9 with the PlayCity, 6 with the SID and no PlayCity). The hidden tracks keep their notes in the song. Switching the PlayCity with f. redraws the view.

## Songs on the disc

ONDESSIN.CYS is the Ondes Sinusoïdales stem MIDI files squeezed into 12 voices and 16 patterns (tools/make_ondes.md).


YAADUMDE.CYS is Yaa Dum Dee for the SID's three voices, all 107 bars (54 patterns), from the one-SID C64 arrangement. YAADUMAY.CYS is the same for the CPC's own three AY voices. Both need 128K. They are on a disc of their own, build/YAADUMDE.DSK; the first is on the program's disc too.

The disc's other five tunes; the program plays NEONRAIN at start-up, f8 loads the others by name (type the name, RETURN):

- NEONRAIN: NEON RAIN, A minor, 125 bpm, the long demo
- IRONHRZN: IRON HORIZON, E minor, 150 bpm, pulse bass and a sweeping pulse lead
- PULSENGN: PULSE ENGINE, D minor, 150 bpm, the bass never stops
- CRIMSRAD: CRIMSON RAID, G minor, 125 bpm, a saw bass through the filter, a half-time break
- ORBITDEB: ORBITAL DEBRIS, C minor, 150 bpm, arpeggios first

The four new ones are built for the SID: the first SID voice is a pulse (or saw) bass, the second the lead (a pulse with its width sweeping, a saw through the filter in the solo), the third fast chord arpeggios; the CPC's AY doubles the lead, with an echo and a harmony a third below, the PlayCity plays the pad and the stabs, and the drums (kick, snare, hat, toms, crash) are on the PlayCity's left chip. Each is 29 order positions of 14 patterns, about 90 seconds. They are written by tools/make_songs.mjs (the notes are in the script).

## Song

- Up to 64 patterns of 32 rows, 12 tracks each (16 on a CPC with 64K); a song order of up to 64 positions; 16 instruments
- A cell is a note (C-1 to B-8, === is note off), an instrument (0-F) and a volume (0-F)
- Instruments: wave (1 pulse, 2 saw, 4 triangle, 8 noise; the AY takes pulse and noise only), attack, decay, sustain, release,
  pulse width and its sweep, vibrato depth and rate, two arpeggio offsets, noise period, filter cutoff, resonance and mode (SID),
  slide (0-15 falls over 16 frames, 16-31 over 4, and on the SID twice as deep: a kick drum). On a SID track an instrument with WAVE 0 and NOISE 1-7 is a drum: 1 kick, 2 snare, 3 hat, 4 clap, 5 crash, 6 rim, 7 tom. It plays its own wave and pitch for each frame, whatever the note, and is silent after 3 to 7 frames (SUSTAIN 15, and RELEASE 5, 6, 3, 4, 7, 2, 5, as the C64 player has them)
- Presets 0-9: lead, bass, pluck, hat, kick, triangle, minor arp, major arp, pad, snare

## Keys

- f1 play song / stop (the song stops at its end, back where it was started from), f2 loop the pattern (both follow the song on screen, so they are the editing play), pad ENTER the plain player, 100% assembler: NTC BASIC is not running and neither is the firmware's interrupt - Player.PlainRun puts its own handler at &0038 (the three bytes there are put back at the end), the gate array's 300 Hz interrupt runs the player's event directly, and a HALT loop looks at Esc every tick and draws the order number when it changes, the banner says PLAYING - ESC TO STOP. Esc, or the song's end, hands the machine back to the editor, and Esc (or the end of the song) stops it and returns to the editor at that position. f. PlayCity on/off by hand
- f3 pattern, f4 instrument, f5 song order, f0 help
- f6 mute the track, f7 save, f8 load (NAME.CYS), f9 f9 new song
- Arrows move; Shift+Up/Down changes the order position; Tab next track
- Space turns note entry on and off; Copy writes a note off; Del clears a cell
- Piano: Z S X D C V G B H N J M (one octave), Q 2 W 3 E R 5 T 6 Y 7 U I above it
- , and . change the octave; [ and ] the instrument; - and ^ the volume
- Instrument view: Up/Down pick a parameter, Left/Right turn it, [ ] change instrument
- Order view: Left/Right the pattern number, Return inserts a position, Del deletes it, - and ^ the speed

## Files

NAME.CYS: a 32 byte header (CYSY, version 1, order length, speed, title), then the order (64), instruments (256), notes (6144), and instrument/volume bytes (6144). A song with more than 16 patterns is version 2: after the instruments 16 bytes (the number of patterns, the number of tracks, zeros), then for each pattern its notes (384) and its instrument/volume bytes (384). Version 3 is the same with 15 tracks, for the ZX Spectrum Next's ZXN+ version.

## Build

    node tools/build.mjs <path to NTC folder>

Needs node and sjasmplus. The result is build/CYBSYNTH.DSK (a disc image) holding CYBSYNTH.BIN, an AMSDOS file: `RUN"CYBSYNTH.BIN"`, and the demo song NEONRAIN.CYS (loaded at start-up, about 65 seconds: intro, two verses, the chorus, a break, the chorus again and an outro; if the file is not found a short built-in tune plays instead). build/ also has CYBSYNTH.BIN, CYBSYNTH.asm and CYBSYNTH.sym.
It loads at &0040; the program ends at &6AB1 and its arrays at &9F97 (on this NTC the firmware's event block is at &9FF0, so they must end below that: 89 bytes spare). The platform is `cpcfw`: the firmware stays alive (its interrupts, keyboard scan, disc and tape), and the program draws the screen, reads its keys and drives the sound chips itself. It needs NTC with `cpcfw` (built with the NTC of 20261211-2; `cpcmin` is deprecated in it).

What that needs from the sound code: the firmware's own keyboard scan runs on every interrupt and expects the PPI's port A to be an output (control word &82) between uses. Chips.Flush therefore leaves port A an output; leaving it an input made the firmware read every key as down, and Shift + Ctrl + Esc reset the machine. Screen.Font copies the CPC's character matrices into NTC's font once (cpcfw has no font of its own), and Screen.Colours sets the inks through the firmware (SCR SET INK, SCR SET BORDER).

The player runs in machine code from the firmware's 300 Hz fast ticker (KL NEW FAST TICKER) while a song plays; the editor stays NTC BASIC. A frame is 6 ticks and each tick does one slice of the frame with the interrupts off, each slice under 3.3 ms so that no tick is lost: tick 0 the sequencer (the row, the notes, the SID filter), ticks 1 to 3 the voices four at a time, tick 4 the mixers, tick 5 the chips (Chips.Flush). The song therefore keeps its tempo whatever the editor is doing. While it plays the piano keys are ignored (the event owns the voices and the chips); the cursor, the views, mute and editing still work, the screen follows the song, and the UI paces itself on the player's frame count (the firmware's flyback wait polls the vsync bit and the event makes it miss the pulse). Stopped, the NTC interrupt class (Player.Tick) runs the voices for the piano keys as before. Play installs the ticker event and Stop takes it out.

## Patterns and the extra memory

The main memory holds 16 patterns (Song.Cn and Cx, the slots). With 128K or more there can be 64: the others are in banks 4 to 7, 21 to a bank. The pattern playing, the next one in the order and the one on the screen are kept in slots (Song.Ahead, called from the main loop and from the plain player's); the player only looks in the slots. A pattern is copied 32 bytes at a time by way of a buffer above &8000, since the bank is seen at &4000-&7FFF, where some of the slots are too; the interrupts are off only for each piece, so no tick is lost. Without extra memory it is as before: 16 patterns.

## Screen speed

While a song plays the 300 Hz player takes most of the CPU (the editor gets about a sixth of it), so the screen code is kept small:

- the keys are looked at only while one is down (and once more when the last goes up): the key handler is BASIC and took about 3 frames of wall time a pass, which held the whole loop back;
- Screen.Meters draws the 12 level bars in machine code, only the characters whose fill changed (it was a BASIC call per bar: 23 ms a frame, more than a frame); Screen.Bar shares its code;
- while the song plays only the cursor's cell and the row number of the row the cursor leaves and arrives at are redrawn (Screen.Only); a new page of the pattern is drawn by Ui.Fill, starting at the line the old cursor was on, for up to 4 frames a pass or until the song's row moves (Screen.Slice), the meters waiting meanwhile;
- a glyph is read with POP, two lines at a time, with the lines visited in an order that changes one bit of the address each time (0 1 3 2 6 7 5 4; Screen.Font stores the glyphs in that order). `ld sp, hl` is written as its byte (&F9): NTC takes a block that has the instruction for a branch keyword and turns its RETs into jumps to ntc_xn;
- a cell with no note or a note off is cleared and its few dots and dashes put in (Screen.scr_blank);
- Grid draws the row numbers too, and skips the cells the screen already shows. What it shows is kept in the 48 bytes that each of the 8 lines of a character leaves over below the screen;
- when the order position moves only its three numbers are drawn (Screen.Hex2). The whole info line is a fifth of a second of string work, some of it with the interrupts off longer than a tick: it lost the player 3 to 6 ticks at every pattern change.

Measured with tools/cpcrt (the real firmware ROM, a PlayCity and a Speak&SID, 20 seconds of each song): ticks lost while playing 15 to 37 of 6000 before, 0 to 11 now; a page redraw 0.9 to 1.3 seconds before, 0.22 to 0.72 now. In the three songs at speed 5 the player's event takes 57% of the CPU and the firmware's own interrupts 25%.

## Tools

See tools/README.md (each tool has its own short .md). Reference screens are in screenshots/, made by tools/screens.mjs.

## Test

tools/chiprun.py runs a compiled program in the NTC Z80 emulator with a 50 Hz interrupt, scripted keys, a log of every AY/SID register write and a screenshot. It has no firmware, so it can only run the program built for `cpcmin`; the sources now use the firmware (cpcfw), so they no longer compile for it, and chiprun.py cannot run them. The checks of the cpcfw build are done in the 1984 emulator with tools/play_1984.py and tools/save_load_1984.py. chiprun.py is kept for the earlier cpcmin sources:

    NTC_DIR=<ntc> python3 -I tools/chiprun.py Main.bas Song.cls Chips.cls Tables.cls Player.cls Screen.cls Kbd.cls Ui.cls --platform=cpcmin --secs=9 --chips=playcity,sid --keys='...' --png=out.png

tools/gen_tables.mjs regenerates src/Tables.cls (period, rate, volume and triangle tables).

## Source

- src/Main.bas start-up
- src/Song.cls song data, defaults, demo tune, save and load
- src/Chips.cls chip detection, shadow registers, register flush
- src/Tables.cls generated tables
- src/Player.cls the sequencer, the 12 voice engine and the ticker event (asm); the editor-side Tick for the piano keys
- src/Screen.cls Mode 2 text, pattern cells (the tracks shown: Vt, Xc, Nv, Cmp), bar knobs
- src/Kbd.cls keyboard matrix scan
- src/Ui.cls views and keys

## Not done

- MIDI (a possible later add: so the CPC can be an instrument)
- DMA digidrums on the 6128 Plus
