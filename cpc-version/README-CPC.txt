CYBORG SYNTHESIZER FOR THE AMSTRAD CPC
======================================

A 12 channel music tracker for the Amstrad CPC. Write songs with the CPC's
own sound chip, a PlayCity and a SID, all playing together.

This is an early release, and it is free.

WHAT YOU NEED
-------------

- An Amstrad CPC with a disc drive
- 128K for songs with more than 16 patterns (up to 64). With 64K you can
  have 16
- For all 12 channels: a PlayCity (6 channels) and a Speak&SID (3 channels)

The sound cards are optional. The program looks for them when it starts, and
shows only the tracks your machine can play. With a plain CPC you get 3
channels.

STARTING
--------

Put CYBSYNTH.DSK in drive A and type:

    RUN"CYBSYNTH.BIN"

It loads a demo song, NEON RAIN. Press f1 to hear it.

PLAYING A SONG
--------------

- f8 loads a song: type its name and press RETURN
- f1 plays the song, and f1 again stops it
- ENTER on the number pad plays it with the editor switched off. ESC stops
  it
- f2 plays the current pattern over and over

Play starts from the position chosen in the song order (f5). It stops at the
end of the song and goes back to where it started.

THE SONGS
---------

Name       Uses
--------   ----
NEONRAIN   AY, PlayCity and SID
IRONHRZN   AY, PlayCity and SID
PULSENGN   AY, PlayCity and SID
CRIMSRAD   AY, PlayCity and SID
ORBITDEB   AY, PlayCity and SID
ONDESSIN   AY, PlayCity and SID
YAADUMDE   The SID only. Needs 128K
YAADUMAY   The CPC's own sound chip only. Needs 128K. On the second disc,
           YAADUMDE.DSK

If you have no sound cards, YAADUMAY is the one to try.

KEYS
----

Key                         What it does
-------------------------   ------------
Z S X D C V G B H N J M     Piano, one octave
Q 2 W 3 E R 5 T 6 Y 7 U I   Piano, the octave above
, and .                     Octave down and up
[ and ]                     Instrument down and up
- and ^                     Volume down and up
Arrows                      Move the cursor
TAB                         Next track
SHIFT + up or down          Previous or next position in the song
SPACE                       Note entry on or off
COPY                        Note off
DEL                         Clear the cell
f1                          Play or stop the song
f2                          Loop the pattern
ENTER on the number pad     Play with the editor off, ESC stops
f3                          Pattern view
f4                          Instrument view
f5                          Song order view
f6                          Mute the track
f7                          Save
f8                          Load
f9 twice                    New song
f0                          Help
. on the number pad         PlayCity on or off by hand

WRITING A SONG
--------------

1. Press f9 twice for an empty song.
2. Press SPACE to turn note entry on.
3. Pick a track with the arrows, an instrument with [ and ], and play notes
   on the piano keys. Each note is written where the cursor is.
4. Press f4 to change how the instruments sound: up and down pick a setting,
   left and right change it.
5. Press f5 to put patterns in order: left and right choose the pattern,
   RETURN adds a position, DEL removes one, - and ^ change the speed (a
   lower number is faster).
6. Press f7 to save.

A pattern is 32 rows. A cell such as C-41F is the note C-4, instrument 1,
volume F (the loudest). === is a note off.

INSTRUMENTS
-----------

A song has 16 instruments, 0 to F. Each has 16 settings:

Setting                         What it does
-----------------------------   ------------
WAVE                            1 pulse, 2 saw, 4 triangle, 8 noise. On the
                                SID you can add them up. On the AY, 1, 2 and
                                4 are all a square wave
ATTACK, DECAY, SUSTAN, RELEAS   The shape of the note: how fast it starts,
                                falls, holds and fades
PULSE, PWSWEP                   SID pulse width (8 is half), and how it
                                moves (8 is still)
VIBDEP, VIBRAT                  Vibrato depth and speed
ARP 1, ARP 2                    Semitones above the note for a fast chord: 4
                                and 7 is major, 3 and 7 is minor
NOISE                           Noise pitch, 0 to 31. Low is hissy
CUTOFF, RESON, FILTER           The SID filter
SLIDE                           The note starts higher and falls. 16 to 31
                                falls fast

SID drums
---------

On a SID track, set WAVE to 0, SUSTAN to 15 and pick a drum with NOISE:

1 kick, 2 snare, 3 hat, 4 clap, 5 crash, 6 rim, 7 tom

The note you enter does not matter.

TIPS
----

- No PlayCity sound in an emulator? Some of them cannot be detected. Press .
  on the number pad to switch it on by hand. PC at the top right means it is
  on.
- Songs saved here also load in Cyborg Synthesizer for the ZX Spectrum Next,
  and its standard songs load here.
- Each AY chip has only one noise generator, shared by its three channels.

(c) 2026 Cyborg Unicorn Pty Ltd
