# make_songs.mjs

What it does: writes four tunes as song files (the format Save makes): IRONHRZN.CYS, PULSENGN.CYS, CRIMSRAD.CYS, ORBITDEB.CYS. They are written as music in the script: a key, the chords of the verse, the chorus and the break, the lead's riffs as steps in the scale counted from each chord's root (so every strong beat is a chord tone), the bass styles (drive, gallop, pump, half, hold), the drum kits, and which layers play in each pattern. The first SID voice is the bass, the second the lead, the third the chord arpeggios; the AY doubles the lead, the PlayCity plays the pad and the stabs and the drums. 14 patterns, an order of 29, about 90 seconds each. The 16 instruments are in the script (pulse widths sweeping, the low pass on the bass, arpeggio instruments for minor, major, sus4 and power chords).

Build: nothing to build. Needs node.

Run: `node tools/make_songs.mjs [outdir]` (default build/). build.mjs runs it and puts the four files on the disc. Checked by playing each in the 1984 emulator with the SID on (SIDDUMP): the SID is loud and steady from the start to the end and the bass pitches are the chord roots; f8 loads each by name.
