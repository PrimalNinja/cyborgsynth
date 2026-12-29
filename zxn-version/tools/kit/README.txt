RABID DOG (Spanish) v1 - drum sounds split out of "Rabid Dog (Spanish) v1 (Drums).wav" using the MIDI.
(c) 2026 Cyborg Unicorn Pty Ltd

48 kHz, 16 bit stereo WAV, one drum per file, cut from real hits in the render (not synthesised).
MIDI note -> file:
  36 kick (vel 77)  kick.wav            36 (vel 127) kick_hard.wav
  38 snare (vel 76) snare.wav           38 (vel 103) snare_hard.wav
  37 side stick     sidestick.wav       39 clap (vel 53 / 69)  clap_a.wav / clap_b.wav
  42 closed hat     hat_closed.wav      46 open hat  hat_open.wav
  49 crash          crash.wav           50 tom (vel 39 53 59 61 69)  tom_39 .. tom_69.wav

Notes
- Each file is a hit that had the most clean time around it. The drums in this song overlap a lot (only 30 kicks stand alone),
  so a few tails are shorter than the real drum: kick.wav (0.23 s), snare_hard.wav (0.23 s), tom_39/tom_69.
- Quiet closed hats sitting under a hit were subtracted out where they could be matched.
- crash.wav always played on top of a kick in the song: the kick was subtracted using kick_hard.wav, so the first 0.2 s may still carry a trace of low end.
- hat_closed.wav is only 0.11 s: closed hats in this song are never followed by more than ~0.11 s of silence.
- The velocity 77 hat that always plays with the kick could not be separated and is not included.

rabid_dog_drums.kit.jsmm.json is a Cyborg Synthesizer song holding all of these as sounds D1-D15 (tempo 130). import it (or drop it on the screen),
then save it and start new songs from it with:  new <name>
