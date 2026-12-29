# save_load_1984.py

What it does: runs the program in the 1984 emulator (headless), presses f7 (save) or f8 (load), types a name, presses Return and saves a screenshot after the disc call. The screen shows "SAVED NAME.CYS" or "LOADED NAME.CYS" when it worked. This is how the Option ROM Enable fix was checked: without it a save gives "SAVE FAILED -9".

The script waits 1500 frames for the program to start (the cpcfw build loads NEONRAIN.CYS from the disc first).

Build: nothing. Needs python3 and the 1984 emulator binary (with its roms folder beside it, SDL3 built, see the 1984 project's tools). The emulator is not part of this project.

Run: `python3 tools/save_load_1984.py /path/to/1984 copy-of-CYBSYNTH.DSK save BA out.ppm`, then `... load BA out2.ppm`. A save writes into the disc image, so give it a copy.
