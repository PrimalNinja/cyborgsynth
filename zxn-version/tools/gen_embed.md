# gen_embed.mjs

What it does: puts the first song (NEON RAIN) inside the NEX file. It writes build/EMBSONG.BIN (the .CYS padded to 16K; Main.bas has `Option SaveNex "EMBSONG.BIN", 22`, so the file is in Next bank 22 of the NEX) and src/Embed.cls. `Embed.Load` copies the song from that bank into the Song arrays at start-up (it shows each 8K page in slot 6, #C000, with NextReg #56, interrupts off, then puts slot 6 back). Main then calls `Song.UseEmbedded`. The song can not just sit in the arrays in the NEX file: the program clears its arrays at start-up. A NEONRAIN.CYS on the card replaces the embedded song.

Build: nothing to build. It is a node script. Needs node.

Run: `node tools/gen_embed.mjs src/Embed.cls build/NEONRAIN.CYS build/EMBSONG.BIN`. build.mjs runs it after make_demo.mjs, before the compile.
