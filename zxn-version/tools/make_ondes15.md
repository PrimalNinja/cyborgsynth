# make_ondes15.mjs

What it does: writes ONDESS15.CYS, Ondes Sinusoidales whole (46 patterns, nothing repeated or replaced) for ZXN+, using all 15 tracks (9 AY and 6 SID voices), at 107 bpm, 3 minutes 26 seconds. The notes and the parts are the web version's song (`tools/ondes_song/ondes_web.json`: ondes_sinusoidales.jsmm.json with its samples taken out); the note lengths are from the stem MIDI files (`tools/ondes_midi/`).

The web song has 60 channels, so each note asks for a voice in order of importance: SID 1 the lead, 2 the bass, 3 kick, snare and rim, 4 the second lead, flute and synth line, 5 hats and crash, 6 guitar and electric piano; the AYs the harps, chords and strings. A note takes over the voice with the least left to say, or is left out. 97.5% of the different pitches are kept; most of what is left out is a note another part plays too. The table PART has the parts, their voices, instruments and volumes.

Build: nothing. Needs node.

Run: `node tools/make_ondes15.mjs [output folder] [--parts]` (--parts: what each part lost). build.mjs runs it.
