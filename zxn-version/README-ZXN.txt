CYBORG SYNTHESIZER FOR THE ZX SPECTRUM NEXT
===========================================

A music tracker for the ZX Spectrum Next, with SID sound made in software:
no extra hardware needed.

This is an early release, and it is free.

TWO VERSIONS
------------

File                      Channels                       SID filter
-----------------------   ----------------------------   ----------
CYBSYNTH.NEX              12: 9 AY and 3 SID             Yes
CYBSYNTHPLUS.NEX (ZXN+)   16: 9 AY, 6 SID, 1 digidrum    No, but it
                                                         has a 303

Use ZXN+ for the most channels. Use the standard version for songs you want
to share with the Amstrad CPC version.

STARTING
--------

Copy the NEX files and all the .CYS songs into one folder on your SD card,
and run a NEX from the browser. ZXN+ takes a moment longer to start, while
it prepares its sounds.

Each version starts with a song ready. Press CAPS+P to hear it.

PLAYING A SONG
--------------

CAPS is Caps Shift and SYM is Symbol Shift.

- CAPS+L loads a song: type its name and press ENTER
- CAPS+P plays the song, and CAPS+P again stops it
- CAPS+ENTER plays it with the editor switched off. CAPS+SPACE stops it
- CAPS+R plays the current pattern over and over

Play starts from the position chosen in the song order (CAPS+O). It stops at
the end of the song and goes back to where it started.

THE SONGS
---------

Name       Version     Uses
--------   ---------   ----
ALIENHRT   ZXN+ only   All 16 channels: Alien Heartache
RUBBER     ZXN+ only   All 16 channels: acid, breaks, guitar
ONDESSRX   ZXN+ only   All 16 channels: the Ondes acid remix
ONDESSR2   ZXN+ only   The same remix with Yaa Dum Dee's lead sound
YAADUM16   ZXN+ only   All 16 channels: Yaa Dum Dee
YAADRX16   ZXN+ only   All 16 channels: the Yaa Dum Dee remix
ONDESS16   ZXN+ only   All 16 channels: the whole Ondes Sinusoidales
NEONRA16   ZXN+ only   All 16 channels: a remix of NEONRAIN
IRONHR16   ZXN+ only   All 16 channels: a remix of IRONHRZN
PULSEN16   ZXN+ only   All 16 channels: a remix of PULSENGN
CRIMSR16   ZXN+ only   All 16 channels: a remix of CRIMSRAD
ORBITD16   ZXN+ only   All 16 channels: a remix of ORBITDEB
YAADUMRX   ZXN+ only   9 AY and 6 SID: the Yaa Dum Dee remix
ONDESS15   ZXN+ only   9 AY and 6 SID: the whole Ondes Sinusoidales
YAADUMD6   ZXN+ only   6 SID channels
YAADUMDE   Both        3 SID channels
YAADUMAY   Both        3 AY channels
NEONRAIN   Both        AY and SID
IRONHRZN   Both        AY and SID
PULSENGN   Both        AY and SID
CRIMSRAD   Both        AY and SID
ORBITDEB   Both        AY and SID
ONDESSIN   Both        AY and SID

Start with ONDESSRX in ZXN+.

KEYS
----

Key                         What it does
-------------------------   ------------
Z S X D C V G B H N J M     Piano, one octave
Q 2 W 3 E R 5 T 6 Y 7 U I   Piano, the octave above
SYM+N and SYM+M             Octave down and up
SYM+Y and SYM+U             Instrument down and up
SYM+J and SYM+H             Volume down and up
CAPS+5, 6, 7, 8             Move left, down, up, right
CAPS+1                      Next track
SYM+CAPS + up or down       Previous or next position in the song
SPACE                       Note entry on or off
CAPS+C                      Note off
CAPS+0                      Clear the cell
CAPS+P                      Play or stop the song
CAPS+R                      Loop the pattern
CAPS+ENTER                  Play with the editor off, CAPS+SPACE stops
CAPS+A                      Pattern view
CAPS+I                      Instrument view
CAPS+O                      Song order view
CAPS+M                      Mute the track
CAPS+S                      Save
CAPS+L                      Load
CAPS+N twice                New song
CAPS+H                      Help

In an emulator on a PC, Shift is CAPS and Ctrl is SYM.

ZXN+ shows 12 of its 16 tracks at a time. Move the cursor past the edge to
see the rest.

WRITING A SONG
--------------

1. Press CAPS+N twice for an empty song.
2. Press SPACE to turn note entry on.
3. Pick a track with the cursor keys, an instrument with SYM+Y and SYM+U,
   and play notes on the piano keys. Each note is written where the cursor
   is.
4. Press CAPS+I to change how the instruments sound: up and down pick a
   setting, left and right change it.
5. Press CAPS+O to put patterns in order: left and right choose the pattern,
   ENTER adds a position, CAPS+0 removes one, SYM+J and SYM+H change the
   speed (a lower number is faster).
6. Press CAPS+S to save.

A pattern is 32 rows, and a song can have 64 patterns. A cell such as C-41F
is the note C-4, instrument 1, volume F (the loudest). === is a note off.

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
CUTOFF, RESON, FILTER           The SID filter (standard version only)
SLIDE                           The note starts higher and falls. 16 to 31
                                falls fast. In ZXN+, 33 to 47 on a SID track
                                glides from the note before: 33 is slow, 47
                                fast

SID drums
---------

On a SID track, set WAVE to 0, SUSTAN to 15 and pick a drum with NOISE:

1 kick, 2 snare, 3 hat, 4 clap, 5 crash, 6 rim, 7 tom

The note you enter does not matter.

The 303 (ZXN+)
--------------

On a SID track, set WAVE to 3 for a TB-303's saw, or 7 for its square.

- PULSE is the cutoff knob, 0 to 15
- PWSWEP turns the knob while you play: 9 opens it slowly, 7 closes it, and
  it carries on from note to note. 8 leaves it still
- DECAY is how fast each note's squelch closes
- Volume is the accent: louder notes open further
- For slides, make a second instrument with the same settings and SLIDE 42

The digidrums (ZXN+)
--------------------

The DIGI track plays recorded drums. The instrument picks the drum:

0 kick, 1 hard kick, 2 snare, 3 hard snare, 4 side stick, 5 and 6 claps,
7 closed hat, 8 open hat, 9 crash, A to E toms

C-4 plays a drum as it was recorded. Other notes make it lower or higher.
It plays one drum at a time.

A song can bring its own sounds, such as vocals, in a file with the same name
ending in .KIT. Keep the two files in one folder and the kit loads with the
song. If you save the song under a new name, copy the .KIT file to that name
too. None of the songs here needs one.

TIPS
----

- The three AY chips are spread out: AY1 in the middle, AY2 on the right,
  AY3 on the left. The SID is in the middle.
- Standard songs work on the Amstrad CPC version too. Songs saved in ZXN+
  only load in ZXN+.
- Each AY chip has only one noise generator, shared by its three channels.

(c) 2026 Cyborg Unicorn Pty Ltd
