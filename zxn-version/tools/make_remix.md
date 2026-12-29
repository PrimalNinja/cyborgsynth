# make_remix.mjs

What it does: writes YAADUMRX.CYS, a club remix of Yaa Dum Dee for ZXN+ using all 15 tracks (9 AY and 6 SID voices): 98 bars at 125 bpm, 3 minutes 8 seconds. The leads are the tune's own, taken from yaa_song/song6.asm by the bar; the chords, bass, drums, plucks, pads, stabs and echoes are made by the script. The arrangement is a list of bars near the top; the chords under each of the tune's bars are the table HARM. It prints the lead's notes that sit a semitone off the chord on a beat.

Build: nothing. Needs node.

Run: `node tools/make_remix.mjs [output folder]`. build.mjs runs it.
