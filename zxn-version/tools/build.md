# build.mjs

What it does: makes the whole program: runs gen_tables and gen_sid_cls, compiles src/ with NTC (--platform=zxn), assembles with sjasmplus (which writes the NEX), then makes the songs (make_demo, make_songs, make_ondes).

Build: nothing. Needs node, NTC (../ntc2 or NTC_DIR) and sjasmplus (PATH or SJASMPLUS).

Run: `node tools/build.mjs` (build/CYBSYNTH.NEX, .asm, .sym, the .CYS songs). `node tools/build.mjs --test` builds build/test/ for the test host (no song loading). `--plus` makes ZXN+ (CYBSYNTHPLUS), with either.

The first song: build.mjs runs make_demo.mjs, then gen_embed.mjs (see gen_embed.md), which makes src/Embed.cls and build/EMBSONG.BIN; the NEX carries NEON RAIN in its bank 22 and starts with it, with no card. 
