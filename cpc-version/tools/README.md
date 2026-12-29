# tools

- build.mjs: builds build/CYBSYNTH.BIN (build.md)
- chiprun.py: emulator test harness (chiprun.md)
- mkdsk.mjs: writes a CPC .DSK disc image (mkdsk.md)
- gen_tables.mjs: generates src/Tables.cls (gen_tables.md)
- screens.mjs: makes the reference screens in screenshots/ (screens.md)
- save_load_1984.py - save / load through the 1984 emulator, screenshot after the disc call (save_load_1984.md)
- play_1984.py: runs the program in 1984 with a script of waits, key taps and screenshots (play_1984.md)
- looprate.mjs: counts the passes of the editor's main loop in 100 frames of a song playing (looprate.md)
- cpcrt/: a CPC with the real firmware ROM for timing: ticks lost, rows a second, main loop passes, page redraw time (cpcrt.md)
- plaintime.py: the plain player's tempo with the interrupts as the CPC has them (its header says how)
- plainrun.py: tests the plain player in NTC's CPC host: rows a second, the &0038 handler, Esc (plainrun.md; plainrun_main.bas is its test Main)
- trace_1984/: a patch for 1984 that prints PCs, keyboard reads and PSG selects (patch, README)

Third party: sjasmplus (https://github.com/z00m128/sjasmplus) v1.24.1, built unpatched from its source with `make USE_LUA=0` (the cmake build wants LuaBridge). NTC supplies the compiler and the emulator modules (test/cpcrun.py, test/cpctime.py, test/cli.js); give its folder as NTC_DIR. The 1984 emulator is patched only for the audio dump in playcity_audio/ and the traces in trace_1984/ (patches supplied).
- playcity_audio/ measures the PlayCity's audio output in 1984 (patch, runner, README)
- make_demo.mjs writes the demo tune NEONRAIN.CYS (build.mjs runs it and puts it on the disc)
- sid_1984/: a patch and build script that give the 1984 emulator a Speak&SID (a software 6581, ported from the CPC SID Player's sidrender.js), so the SID voices can be heard and measured. See sid_1984/README.md. play_1984.py uses it with SID=1.
