# mkdsk.mjs

What it does: writes a standard CPC data-format disc image (.DSK, 40 tracks, 1 side, 9 sectors of 512 bytes with IDs &C1-&C9, 178K, AMSDOS directory) holding the files you give it; `--list` shows a disc's directory.

Build: nothing to build. Needs node.

Run: `node tools/mkdsk.mjs out.dsk FILE1 [FILE2 ...]` or `node tools/mkdsk.mjs --list in.dsk`. build.mjs runs it for build/CYBSYNTH.DSK.
