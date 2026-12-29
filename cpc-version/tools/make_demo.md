# make_demo.mjs

What it does: writes the demo tune, NEON RAIN, as a song file (`NEONRAIN.CYS`, the same format Save makes). The tune is written in the script as music: the chords (Am F C G, F C G Am, Dm E), the lead melodies and their variations, a harmony a third below, an echo, arpeggios, bass, pad, plucks and the drums. It prints, for each pattern, how many of the lead's notes on the beat are not in the chord (a check of the melody). Instruments are read from `Song.Defaults` in src/Song.cls.

Build: nothing to build. It is a node script. Needs node.

Run: `node tools/make_demo.mjs [out.cys]` (default build/NEONRAIN.CYS). build.mjs runs it and puts the file on the disc; Main loads it at start-up and falls back on the short built-in tune if the file is not there.
