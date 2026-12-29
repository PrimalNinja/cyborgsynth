# build.mjs

What it does: compiles src/ (Main.bas and the .cls classes) with NTC for the `cpcfw` platform (the firmware alive; NTC has dropped `cpcmin`), assembles the result with sjasmplus and leaves in build/: `CYBSYNTH.BIN` (an AMSDOS file), `CYBSYNTH.DSK` (a disc image with the BIN and the demo song NEONRAIN.CYS on it, made by mkdsk.mjs and make_demo.mjs), `CYBSYNTH.asm` and `CYBSYNTH.sym`.

Build: nothing to build. It is a node script. Needs node, sjasmplus (on the PATH, or set SJASMPLUS) and an NTC folder.

Run: `node tools/build.mjs <NTC folder>` (or set NTC_DIR). On the CPC: `RUN"CYBSYNTH.BIN"`.

It also checks where the bank switch, its buffer and the pattern arrays ended up (see Patterns and the extra memory in README.md).
