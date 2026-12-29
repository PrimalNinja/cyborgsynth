# sid_1984

A patch that gives the 1984 emulator a Speak&SID: a software C64 SID (6581), so the SID voices (9-11) of the Cyborg Synthesizer can be heard and measured in 1984. The emulator is not part of this project; the patch is made against the 1984 PlayCity drop of 20261209-0352 (`src/cpc.c` with the PlayCity hooks, version 0.4.20).

The SID core is a C port of `tools/sidrender.js` of the CPC SID Player (Amstrad 6128 Plus SID Player): three oscillators with saw, triangle, pulse and noise (combined waves ANDed), ring modulation and sync, the envelopes as the SID counts them, and the 6581's state-variable filter (low, band, high pass, resonance), with the master volume and a DC level. It is not bit-accurate to the chip.

- `sid.c`, `sid.h`: the SID. Registers are written at &FAC0-&FADF (the port's high byte &FA, low byte &C0 + register), a read of &FBDE answers 0 (the program's "a SID is there" test), writes to &FBEE are accepted and ignored. The chip is rendered per output sample at 44.1 kHz, so a register write takes effect at its CPU cycle.
- `1984_sid.patch`: the hooks in `cpc.c` (I/O read and write, the audio mix, reset), `cpc.h`, `config.c`, `config.h` (the key `sid=true|false` in the `[hardware]` section of 1984.conf, default false), `overlay.c` (F9 > Extensions > Speak&SID, the last row, live) and `Makefile.am` (the two new files). Apply with `patch -p0 -d <1984 folder> -i 1984_sid.patch`.
- `build.mjs`: copies a 1984 source tree, adds the files, applies the patch, compiles every `src/*.c` with gcc and links `1984sid`. Needs node, gcc, patch, SDL3 (`--sdl=<prefix>`) and cairo.
- Build: `node tools/sid_1984/build.mjs <1984 folder> /tmp/b --sdl=/opt/sdl3`
- Run: `SID=1 python3 tools/play_1984.py /tmp/b/1984sid build/CYBSYNTH.DSK /tmp/run W1300 F1 W1500 S` (SID=1 puts `sid=true` into the config that play_1984.py writes).
- `SIDDUMP=path` (environment variable, read by the emulator): writes the SID's own output as raw signed 16 bit mono, 44100 Hz, to that file. Check it with numpy: the standard deviation per second (0 = silent) and an FFT for the pitch.

Result with NEONRAIN.CYS (20261210): the program finds the SID, the SID voices make a steady output from the point they start (a standard deviation of about 1200 per second), with pitched bass at about 86-97 Hz and its harmonics.
