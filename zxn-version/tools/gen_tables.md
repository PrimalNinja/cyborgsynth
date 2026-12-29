# gen_tables.mjs

What it does: generates src/Tables.cls: the note period tables for the AY (the Next AY clock 1.75 MHz (period = 109375/f, clamped to 4095)) and SID (f x 16.777216), the envelope rate table, the volume table and the triangle table, as asm data.

Build: nothing to build. Needs node.

Run: `cd tools && node gen_tables.mjs ../src/Tables.cls`
