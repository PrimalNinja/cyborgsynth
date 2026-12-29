# make_kit.mjs

What it does: makes the digidrum channel's samples (build/EMBKIT0.BIN to EMBKIT6.BIN, Next banks 9-15) from 16 bit WAV files of any rate, mono or stereo: 8 bit mono, 14113 Hz. tools/kit has the RABID DOG drums and kit.json, the list in the order of the instruments 0-F: "file", "secs" (the longest it may be) and "drive" (1 = none; more is louder and rougher). Any sound will do, vocals too. 16 samples and 112K at most in all, 4.6 seconds each.

Build: nothing. Needs node. Run: `node tools/make_kit.mjs [kit folder] [output folder]`. build.mjs --plus runs it: change the kit, then build.

A song's own kit: `node tools/make_kit.mjs <kit folder> <NAME.KIT>`, 96K at most. Its kit.json can also have `{ "builtin": n }` for a drum of the built in kit, `{ "of": n, "from": seconds }` for another sample from a point on (no more memory), and `"semis": -5` to store a sample at a lower rate: played that many semitones under C-4 it is at its own pitch. tools/alien is an example. EMBKIT0.BIN (the built in kit) must be in the output folder.
