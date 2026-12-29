# playcity_audio

Measures, in the 1984 emulator, what the PlayCity's two AYs output and how fast the player runs.

- 1984_audio_dump.patch: patch for src/cpc.c of the 1984 source (the PlayCity drop, 20261209-0352).
  - PCDUMP=path writes path.pc (the PlayCity's samples) and path.cpc (the CPC's own AY): raw signed 16 bit stereo, 44100 Hz.
  - PCLOG=TICKS,FRAMES (hex addresses) prints to stderr, every 100 emulated frames: the emulated frame, NTC's Ticks and Player.Frames. 300 Ticks and 50 Player.Frames a second is full speed.
- playcity_audio_1984.py: runs CYBSYNTH in the patched 1984 and presses keys, leaving path.pc, path.cpc, path.png and path.log (the rate log; it reads the addresses from build/CYBSYNTH.sym).
  usage: python3 playcity_audio_1984.py <patched 1984 binary> <CYBSYNTH.DSK> <dump path> <keys>
  keys: comma separated pilot key names, Wn waits n frames, e.g. W900,F1,W1500 or F1,W500,Keypad_.,W500,Keypad_.,W500
  The CPC ROMs are read from roms/ beside the binary, or from the folder in the environment variable ROMS_1984.
  Delete path.* before a run: a path.png left over from an earlier run ends the run at once.
- Build: apply the patch to cpc.c, rebuild 1984 as in tools/win64 or the normal Makefile.
- On a cpcfw build there is no `ntc_ticks` (the firmware's ticker counts the interrupt classes): the runner then logs 0 for the ticks, and Player.Frames is the rate (50 a second is full speed).
- Check the dumps with numpy: the standard deviation per second of each file (0 = silent), and an FFT for the pitch.

Results on 20261209/10:
- A BASIC program setting tone periods 125 (right) and 250 (left) gave 1000.0 Hz and 500.0 Hz.
- Player rate, playing NEON RAIN, before Update let interrupts in: Ticks 480 a 100 frames (440 in the chorus) and Player.Frames about 80 (73) a 100: the song ran at 73-80% speed. After: Ticks 595 and Player.Frames 98 a 100.
