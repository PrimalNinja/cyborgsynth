# make_ondes.mjs

What it does: turns the six Ondes Sinusoïdales stem MIDI files (`tools/ondes_midi/`) into `ONDESSIN.CYS`, a song for the CPC Cyborg Synthesizer. Notes are rounded to 16ths (4 rows a beat), speed 7 (about 107 bpm; the performance averages 113 and changes between 107 and 131, the CPC song has one speed). Each stem's General MIDI patches go to fixed tracks (guitar, keyboard, synth and strings on the AY and PlayCity tracks, bass on SID 1, kick and snare on PlayCity 2 A, hats, crash and toms on PlayCity 2 B), with the highest notes first when several sound together. The high held notes of the strings patches (C5 and up, a second or longer) play on SID 2 and 3 with instrument 7, a sawtooth with a slow vibrato. A note is held until the next one on its track or a note off. 12 voices cannot hold everything: notes with no free track are left out (1,810 of about 6,050).

The song is 46 patterns of 32 rows long, and the format holds 16, so identical patterns are merged and the rest are grouped around the 16 patterns that fit best (k-medoids, counting the cells that differ). About half of the cells survive exactly. ONDESSIN.CYS plays 46 order steps, about 206 s.

Run: `node tools/make_ondes.mjs [outdir]` (default build/). build.mjs runs it and puts the file on the disc. It needs `tools/midi_read.mjs` (the MIDI reader). Checked by loading it with f8 in the 1984 emulator and playing: the order advances, the meters move on all voices.

Option `--parts`: also writes ONDESS1.CYS, ONDESS2.CYS and ONDESS3.CYS, the whole song in three files with no pattern replaced (ONDESSIN.CYS has room for 16 of its 46 chunks).
