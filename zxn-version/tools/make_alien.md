# make_alien.mjs

What it does: writes ALIENHRT.CYS, Alien Heartache for ZXN+ using all 16 tracks: 92 bars at 83 bpm (the song is 85), 4 minutes 25 seconds. The vocal and backing lines, the bass in the verses, the synth and the strings are the song's own notes (`tools/alien/notes.json`, in seconds, from its MIDI stems); the 303s, power chords, solo, arpeggios and drums are made here on its chords (H, a chord a half bar). With `--voice` the singer's voice is on DIGI too and ALIENHRT.KIT is written: three clips of the vocal stem (`tools/alien/*.wav`, kit.json), whole words, at the rows they were sung (say). The songs in build/ are made without it. While a line is sung the others step back (sung).

Build: nothing. Needs node; build.mjs --plus runs it. `--voice` needs EMBKIT0.BIN in the output folder (build.mjs --plus makes it).

Run: `node tools/make_alien.mjs [output folder] [--voice]`.
