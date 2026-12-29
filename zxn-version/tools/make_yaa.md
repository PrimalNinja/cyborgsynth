# make_yaa.mjs

What it does: writes the three Yaa Dum Dee songs from the C64 arrangements' song data (yaa_song/):

- YAADUMDE.CYS, 3 SID: the one-SID arrangement (song3.asm) on SID 1-3, nothing on the AYs
- YAADUMAY.CYS, 3 AY: the same arrangement on AY1 A-C, nothing on the SID
- YAADUMD6.CYS, 6 SID: the two-SID arrangement (song6.asm) on SID 1-6, 15 tracks, for ZXN+

107 bars, 54 patterns, nothing left out. The instruments, the drums' notes and the volumes are tables at the top.

Differences from the C64 player: a row is 7 frames (it has 7.11: 107 bpm, not 105); its 34 slides from note to note are played as separate notes; where one of its drums starts together with a chord on the same voice (28 times, in the two smaller ones) only the chord is played.

Build: nothing. Needs node.

Run: `node tools/make_yaa.mjs [output folder]`. build.mjs runs it.
