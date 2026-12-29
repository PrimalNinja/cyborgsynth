# make_ondesrx.mjs

What it does: writes ONDESSRX.CYS, the acid remix of Ondes Sinusoidales for ZXN+, using all 16 tracks: 104 bars at 125 bpm, 3 minutes 20 seconds. The chords, the plucks' figure and the guitar's fast runs are the song's own; the long saw leads, the 303 lines, the bends and the drums are made by the script. The 303 patterns (ACID), the leads' phrases (P1-P4), the solo (sl, runs) and the drums (a string a bar) can be changed near where they are used; the balance is near the end.

Build: nothing. Needs node. Run: `node tools/make_ondesrx.mjs [output folder]`. build.mjs runs it.

--sweep writes ONDESSR2.CYS instead: the same remix, its leads Yaa Dum Dee's sound, a pulse whose width sweeps through the note, with an echo, an octave or a harmony on SID 4.
