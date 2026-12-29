# CYBORG SYNTHESIZER for the ZX Spectrum Next

A realtime chiptune tracker in NTC BASIC (NTC platform zxn): 12 tracks, 32 rows a pattern, 16 instruments, up to 64 patterns and an order of up to 64 positions, the same .CYS song files as the Amstrad CPC version.

Two programs, from the same source:

- CYBSYNTH.NEX, the standard version: 12 tracks, 9 AY and 3 SID voices. Its songs are the CPC's.
- CYBSYNTHPLUS.NEX, ZXN+: 16 tracks, 9 AY and 6 SID voices (SID 1-6) and a digidrum channel (DIGI). It loads the standard songs and the 15 track ones too (the other tracks empty); what it saves has 16 tracks and is for ZXN+ only. The screen shows 12 of the 16 tracks and moves along with the cursor.

The voices:

- 9 AY voices: the three TurboSound AYs (AY1 A-C, AY2 A-C, AY3 A-C): AY1 in the middle, AY2 on the right, AY3 on the left, as the CPC version's three chips.
- 3 soft SID voices (SID 1-3), 6 in ZXN+: made in software, 15625 samples a second (ZXN+: 14113, played at 28226 with a sample between every two), played by the DAC through the zxnDMA. Saw and pulse are band-limited (no aliasing), plus triangle, noise, pulse+saw, pulse+triangle; ADSR with a smooth envelope; vibrato; arpeggio; slide; one resonant state variable filter (low, band, high pass in any mix, cutoff, resonance, routing per voice; ZXN+ has no filter). The output is centred (silence is the DAC's middle, no DC).

Everything runs from a 300 Hz interrupt event at 28 MHz: the sequencer, the 12 voices, the chip writes and the soft SID mixing. The screen and the keyboard are in BASIC on the tilemap (80x32 text). Two ways to play: CAPS+P / CAPS+R is the editing play (BASIC keeps running and the screen follows; a tick can be a little late, none is lost); CAPS+ENTER is the plain player, 100% assembler: NTC BASIC is not running and NTC's interrupt handler is not either - the player's own handler takes the line interrupt (every 52 raster lines, 300 a second) and a HALT loop waits for each tick. CAPS+SPACE stops it and returns to the editor. In both the Z80 is in IM 2 with the Next's hardware interrupt mode on, so the Next holds each interrupt until it is taken (docs/DESIGN.md).

## Build

    node tools/build.mjs            the standard version
    node tools/build.mjs --plus     ZXN+

(NTC in ../ntc2 or NTC_DIR; sjasmplus on the PATH or SJASMPLUS)

The start-up builds the saw/pulse tables: about 0.4 s after the NEX loads.

Output in build/: CYBSYNTH.NEX, CYBSYNTHPLUS.NEX, their .asm and .sym, and the songs (.CYS). Put the NEX and the .CYS files in one folder on the SD card.
`node tools/build.mjs --test` builds the variant for the test host (build/test/; with --plus too): no song file loading.

## Songs (build/)

NEONRAIN, IRONHRZN, CRIMSRAD, ORBITDEB, PULSENGN (the SID-heavy ones) and ONDESSIN (the Ondes song from the stem MIDIs). f8 loads one by name. Yaa Dum Dee, all 107 bars, is there three times: YAADUMDE for 3 SID channels (SID 1-3, nothing on the AYs) and YAADUMAY for 3 AY channels (AY1 A-C, nothing on the SID), both from the one-SID C64 arrangement, and YAADUMD6 for ZXN+'s 6 SID channels, from the two-SID one; it is inside CYBSYNTHPLUS.NEX, which starts with it. NEONRAIN is also inside CYBSYNTH.NEX, so the program starts with it when there is no card (a NEONRAIN.CYS on the card replaces it).

YAADUMRX is a remix of it for ZXN+ alone, using its 9 AY and 6 SID tracks: load it with CAPS+L.

Every older song has a 16 track remix for ZXN+ (tools/make_16.md); the songs they are made from are unchanged:

- IRONHR16, PULSEN16, CRIMSR16, ORBITD16, NEONRA16: arranged again, with a sweeping pulse lead and its echo, 303s, power chords, a new drop section and breaks on DIGI.
- YAADUM16: Yaa Dum Dee, the 6 SID version note for note, with the AYs and DIGI added.
- YAADRX16: the Yaa Dum Dee remix with its drums on DIGI and a 303.
- ONDESS16: the whole Ondes song with its drums on DIGI and an echo of the lead.

ALIENHRT is Alien Heartache for ZXN+, using all 16 tracks (tools/make_alien.md).

RUBBER is an original song for ZXN+, using all 16 tracks: acid, breakbeats, rubber drums and electric guitar (tools/make_rubber.md).

ONDESSRX is an acid remix of the Ondes song for ZXN+, using all 16 tracks: two long oscillating saw leads, 303s, a guitar solo and the digidrums (tools/make_ondesrx.md). ONDESSR2 is the same remix with Yaa Dum Dee's sweeping pulse for the leads.

ONDESS15 is the whole Ondes song for ZXN+ alone, using its AY and SID tracks (tools/make_ondes15.md). ONDESSIN has room for 16 of its 46 patterns; this one has them all.

## SID drums

On a SID track an instrument with WAVE 0 and NOISE 1-7 is a drum: 1 kick, 2 snare, 3 hat, 4 clap, 5 crash, 6 rim, 7 tom. It plays its own wave and pitch for each frame, whatever the note, and is silent after 3 to 7 frames (SUSTAIN 15, and RELEASE 5, 6, 3, 4, 7, 2, 5, as the C64 player has them).

## The 303 waves, the glide and the digidrums (ZXN+)

- WAVE 3 (saw) and 7 (square) on a SID track are a TB-303's: ready made waves at 32 cutoffs and 8 levels (tools/gen_acid.md), so they cost no more time than a plain saw. PULSE is the cutoff, PWSWEEP moves it and carries on from note to note, DECAY is the filter envelope's, and the volume is the accent. In the standard version these waves are pulse+saw, as before.
- SLIDE 33-47 on a SID track glides from the note before without starting the envelope again (33 slow, 47 fast), for any wave.
- The DIGI track plays 8 bit samples: the instrument is the sample (0-F), C-4 its own pitch, 16 volumes. The kit is tools/kit, made by tools/make_kit.mjs (tools/make_kit.md) into the NEX: up to 112K, about 8 seconds. A song can have a kit of its own, NAME.KIT beside NAME.CYS (Song.Kit loads it into banks 16-21): up to 96K, and it can use the built in drums too.

## Keys

Spectrum keys. CAPS = Caps Shift, SYM = Symbol Shift. In an emulator on a PC: Shift = CAPS, Ctrl = SYM. The Next has no function keys, so the commands are CAPS + a letter (a PC grabs Ctrl + digit). Return alone is Return; CAPS+Enter is the plain player.

- Piano: Z S X D C V G B H N J M = the octave; Q 2 W 3 E R 5 T 6 Y 7 U I = the octave above.
- SYM+N / SYM+M: octave. SYM+Y / SYM+U: instrument. SYM+J / SYM+H: volume (speed in the order view).
- Cursors are CAPS+5 6 7 8; CAPS+1 next track; SYM+CAPS+up/down: order position.
- SPACE: note entry on/off. CAPS+C: note off. CAPS+0: clear the cell.
- CAPS+P play / stop (the song stops at its end, back where it was started from), CAPS+R loop the pattern (both draw the song following along: the editing play).
- CAPS+ENTER the plain player: it only plays, shows a PLAYING - ESC TO STOP banner and the order number, and CAPS+SPACE (Esc) or the end of the song stops it and returns to the editor at that position. (PC emulator: Shift+Enter.)
- CAPS+A pattern view, CAPS+I instrument view, CAPS+O order view, CAPS+M mute the track, CAPS+H help.
- CAPS+S save, CAPS+L load (NAME.CYS in the current SD folder), CAPS+N twice: a new, empty song.
- CAPS+SPACE (Esc) cancels the save and load prompts.

## Folders

- src/ the NTC BASIC source (Main.bas and the classes). Sid.cls and Tables.cls are generated by tools/.
- tools/ build, generators, the soft SID source and its tests, the test host. Each tool has its own .md.
- docs/ how it works: docs/DESIGN.md.
- build/ the built NEX files (CYBSYNTH.NEX and CYBSYNTHPLUS.NEX, the only ones to run), listing, symbols and songs. build/test/ the test NEX files, and the test host's own CYBSYNTH.NEX.
- screenshots/ from the test host.

(c) 2026 Cyborg Unicorn Pty Ltd
