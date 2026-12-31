# Cyborg Synthesizer

A realtime, command-line chiptune tracker in the browser. The song is one JSON object; every command edits it, the tick plays it, the screen only draws it.

(c) 2026 Cyborg Unicorn Pty Ltd

## Run

Open `index.html` in Chrome, Edge or Firefox (no server, no install). Click or press a key once so the browser allows audio. Type `demo`.

## Screen

- Top: the spectrum analyser (64 bars, fed all the time from the master output).
- Middle: one lane per channel, 64 cells each. A cell fills with the colour of its sound; the playhead sweeps across. Muted lanes dim. A channel shortened with `len` shows a shorter bar between `|` brackets.
- Up to 64 channels (`chans 64`). When they don't fit, the mouse wheel over the lanes scrolls them (a scroll bar shows on the right edge).
- Sound categories: 26 letters A-Z, and a sound is its letter plus a number inside it: D1 is the first sound in D (Drum1). Anywhere a sound is named you can use its name or its code (`ch 1 D1 every 4`, `hit B1`, `set L1 vib off`). New sounds are placed automatically: the presets kick snare hat clap tom go in D, bass B, lead L, pluck P, zap and bleep F; any other sound goes in the letter its name starts with (sbass = S1). Choose the category with `cat`: `snd mydrum noise hp 3000 cat D`, or move one with `set mydrum cat F`. The lowest free number in the category is used, so a removed D2 is reused. Names that look like codes (d1, q9) are not allowed. `id` in the JSON is the stable internal number the steps use; `cat` and `num` are the code.
- Pads: 64 square buttons (01-64) between the lanes and the console. A pad is a whole set of channels (up to 64 channels, 64 steps each); the selected pad is the one that plays and the one every channel command edits. Pads that hold steps are blue, pads used by the song have a yellow underline, the selected pad is cyan and the pad the song is playing is green. Tap or click a pad to select it (it runs `pad N` in the console, so it is recorded like any command).
- Layout: it fits the screen. Phone (under 700 px wide): lane labels are just the channel number, drag the lanes up and down to scroll, the pads are two rows you swipe sideways, SOUNDS (top right) slides the sound list over the lanes. Full HD: the whole layout at once, pads in two rows. Ultrawide (2400 px and up): more channels are shown side by side in columns (a 3840 px screen shows 3 columns, so all 64 channels fit), a taller spectrum with 128 bars, all 64 pads in one row, and a taller console (more history).
- Right: the sound list, sorted by code (click to hear). Click a sound to hear it.
- Bottom: 5-line console. Up/Down = history, Tab = complete, PageUp/PageDown or the wheel = scroll back, Esc closes the help/list page.
- Paste a block: if the pasted text contains CR, LF or CR+LF it is split into lines and each line runs in order, as if typed. Blank lines and lines starting with `#` are skipped, a bad line is reported and the rest still run, and a summary line is logged. A one-line paste goes into the input as normal. `examples/sid.txt` can be pasted whole.

## Commands

Steps and channels count from 1. Several commands on one line: separate with `;`.

| Command | What it does |
| --- | --- |
| `snd <name> [wave] [pitch] [options]` | make or replace a sound. waves: sine tri saw pulse noise. `snd kick` makes a preset; `snd mykick kick d .4` copies one |
| `set <sound> <option> <value> ...` | change a sound while it plays |
| `rm <sound>` | remove a sound and its steps |
| `pad [n \| next \| prev \| clear [n..] \| copy <from> <to..> \| swap <a> <b> \| name [n] <text> \| ls]` | the 64 pads: `pad 3` selects pad 3 and loops it (it takes over from a playing song), `pad copy 1 2 3` copies pad 1 onto pads 2 and 3, `pad clear` empties the selected pad (keeps its channel count), `pad swap 1 2`, `pad name 1 intro` |
| `song [add 1x2 2 3x4 \| ins <pos> <entries> \| del <pos> \| clear \| play [once] \| stop]` | the song is a sequence of pads: `song add 1x2 2 3x4` is pad 1 for 2 loops, pad 2 once, pad 3 for 4 loops (a loop is 64 steps). `song play` runs it from the start and loops it, `song play once` stops at the end, `song stop` leaves the song and keeps the current pad looping |
| `sounds [letter]`, `presets` | list sounds (a letter lists one category), list presets (kick snare hat clap tom zap bleep bass lead pluck) |
| `hit <sound> [note] [vel]` | play it now |
| `ch <n> <sound> every <k> [first] [note N] [vel V]` | put a sound on every k-th step |
| `ch <n> <sound> at <step[:note][/vel]> ...` | put a sound on listed steps |
| `pat <n> <sound> x...x...` | replace the channel with a pattern repeated to fill it: `x` hit, `X` accent, `o` soft, `.` rest |
| `pat <n> <sound> C2 . C2 . G1 .` | the same with one note per step |
| `put`, `del`, `clear <n/all>` | single steps, empty a channel |
| `len <n> <1-64>` | shorten a channel loop (64 is the most) |
| `mute`, `unmute`, `solo`, `unsolo` `<n / list / all>` | channels keep running while muted |
| `vol <n/master> <0-1>`, `tempo <30-300>`, `grid <1-8>`, `chans <1-64>` | mix, tempo, steps per beat, channel count |
| `play`, `stop`, `rewind` | transport |
| `rec`, `rec stop` | record the commands you type, stamped with their tick and user |
| `script`, `script del/set/add/clear` | show and edit the recording |
| `replay`, `replay loop`, `replay stop` | run the script again on the tick |
| `save [name]` (alias `export`), `load` (alias `import`) | the song to a file on your computer, and a song file back (a `.json`, or a `.CYS` of the CPC and Next versions). The song lives in memory only |
| `lib save/load/ls/rm` | sound library (memory only; kept between visits when `LOCALDB` is true) |

| `chip` | chip voices for channels (see Chips and .CYS songs) |
| `midi`, `press`, `letgo`, `mput` | MIDI devices, held notes, a step on any pad (see MIDI) |
| `wav [passes]`, `wav song` | render the selected pad to a WAV file (a pass is 64 steps), or the whole pad sequence once |
| `new`, `name`, `status`, `user`, `show`, `demo`, `help` | the rest |

Sound options: `duty` (pulse width), `a h d` (attack, hold, decay seconds), `vol`, `cut` and `hp` (low/high-pass Hz), `q`, `sweep 150>40` (pitch slide in Hz), `vib rate depth` (vibrato, depth in cents), `arp 0,4,7` with `arphz`, `hz`, `note`. `cat X` (category letter), and the waves below. `off` clears sweep, vib, arp and the waves.

**Waves.** A wave is a list of `seconds:value` points with straight lines between them, written with commas and no spaces. `vwave 0:0,.02:1,.3:.5,1:0` is the volume over the life of the sound (value 0-1), so it is a hand-drawn ADSR, and it replaces `a h d`. `pwave 0:12,.2:0,.6:-5` is the pitch in semitones from the note (an octave down at 0:-12, up at 12), added on top of the note, `sweep`, `arp` and `vib`. Up to 32 points, up to 12 seconds, seconds must increase. `adsr .01,.1,.6,.3` makes the volume wave for you: attack, decay, sustain level, release, and an optional fifth value for how long to hold the sustain (`adsr .01,.1,.6,.3,.5`). `vwave off`, `pwave off`, `adsr off` clear them. In the lanes, every hit has its volume wave drawn over it in white and its pitch wave in cyan (the lane's middle line is the note itself, and the top and bottom are the biggest bend, at least an octave). A sound with no waves still shows its `a h d` as a volume wave and a `sweep` as a pitch wave, so what you see is what plays.

Example: `snd lead pulse C4 duty .25 d .15 vib 6 15 ; pat 5 lead C4 . E4 . G4 . E4 .`

## Chips and .CYS songs

`load` (or a drop on the screen) opens the `.CYS` songs of the CPC and Next versions, 12, 15 or 16 channels. Two patterns become one pad, and the order becomes the pad sequence. If a song has a `.KIT`, drop both together, or load the `.KIT` after the song. `save` writes the song as this version's JSON; it can't be saved back as `.CYS`.

A channel can have a chip voice: `ay1a` to `ay3c` (three AYs), `sid1` to `sid6` (two SIDs) or `digi`. It plays as the chip does: one note at a time, held until the next one. Channels without one work as they always have, and both kinds can be in the same pad.

- `chip 3 sid1` gives channel 3 a voice, `chip 3 off` takes it away, `chip all` sets up channels 1-16 as ZXN+ has them, `chip` lists them.
- `snd lead chip` makes a chip sound, set with the tracker's own numbers: `cwave attack decay sustain release pulse pwsweep vibdep vibrate arp1 arp2 cnoise cutoff reson filter slide`. For example `set lead cwave 1 pulse 3 pwsweep 14`. `on ay` or `on sid` is the chip that plays it from the sound list.
- `snd stop off` makes a note off: `put 3 17 stop` ends the note channel 3 holds.
- `chip set plus` (as ZXN+): `cwave` 3 and 7 are the 303, and there is no SID filter. `chip set standard`: they are pulse and saw, and the filter works. A `.CYS` song sets this itself.

In the JSON a channel has `"chip": "sid1"` and a chip sound has `"wave": "chip"` and its 16 numbers. Older copies of the web version don't know them.

## The song JSON

```
{ "format": "jsmm", "version": 1, "name": "...", "tempo": 125, "stepsPerBeat": 4, "master": 0.8, "tempoMap": [],
  "pads":     [ { "name": "intro", "channels": [ { "id": 1, "len": 64, "mute": false, "solo": false, "vol": 1, "steps": { "1": 1, "9": 1 } } ] }, null, ... 64 entries, null = an empty pad ],
  "pad": 1,
  "seq": [ { "pad": 1, "loops": 2 }, { "pad": 2, "loops": 1 } ],
  "sounds":   [ { "id": 1, "cat": "D", "num": 1, "name": "kick", "wave": "sine", "hz": 150, "sweep": [150, 45], "a": 0, "h": 0, "d": 0.28, "vol": 1 } ],
  "script":   [ { "tick": 0, "user": "me", "cmd": "ch 1 kick every 4" } ],
  "nextSoundId": 2 }
```

The channels live inside the pads (the page's `song.channels` is always the selected pad's channels, and is not stored twice). A song saved before pads existed, with a top-level `channels` list, loads into pad 1. A step cell is a sound id (normal velocity) or `{ "s": id, "n": midiNote, "v": velocity }`. The engine plays this JSON directly, so an edit made while it plays is heard on the next pass, and a future editor only has to read and write the same file.

## Files

- `engine.js` - the song, the commands, the tick, record/replay, save/load (no DOM, no audio).
- `synth.js` - the voices (Web Audio) and the offline WAV render.
- `chips.js` - the chip voices' instruments, and the .CYS and .KIT files. `jsound.js` - PotentJS's sound component, which makes their sound. `kit.js` - the digidrums.
- `ui.js`, `index.html` - the screen.
- `tools/test_engine.mjs` - engine tests (`node tools/test_engine.mjs`).
- `tools/test_browser.mjs` - runs the page in headless Chrome: typed commands, the audio clock, analyser energy, a real offline render (needs playwright).
- `tools/test_midi.mjs` - MIDI in headless Chrome, with two pretend devices.
- `tools/test_chips.mjs [folder of .CYS songs]` - the chip voices and .CYS files in headless Chrome. `tools/render_cys.mjs SONG.CYS out.wav` renders one. `tools/make_kit.mjs` makes `kit.js`.

## Several copies on one page

`ui.css` holds all the styles (everything is under `.jsmm`, classes only, no ids). Give each copy its own host element and pass its id:

    <link rel="stylesheet" href="ui.css">
    <div id="left"></div><div id="right"></div>
    var A = new CyborgSynthUI('left');  A.start();
    var B = new CyborgSynthUI('right'); B.start();

Each copy builds its own screen inside its host, finds everything with `element(m_strFormID, '.geClass')` (scope first, selector second, both required), and has its own song, pads, console, listeners and autosave (`jsmm.<id>.autosave`, `jsmm.<id>.hist`). The layout (phone / normal / wide / ultra) follows the width of the host box, not the window. The host element needs a size (the page uses `position: fixed` full screen). `examples/two.html` shows two side by side. `tools/test_two.mjs` checks they don't interfere.

## Samples

Drop audio files (wav, mp3, ogg, flac, m4a) on the screen. Each becomes a sound named after the file with its own code (`Big Kick.wav` -> `big_kick`, D1; names with kick/snare/hat/clap/tom/drum go in category D, others use their first letter). Or `snd name sample` / `sample <sound>` to pick a file. Dropping a song `.json` imports it.

- The song keeps the original file bytes (full quality), so `save` / `load` carry the samples (a song file can be large).
- Options: `root <note>` (the note it was recorded at, default C4), `start <sec>`, `end <sec>`, `loop on|off`, `rev on|off`, plus `vol`, `vwave`, `pwave`, `adsr`, `hp`, `cut`. A step note (`ch 1 D1 at 1:C5`) changes the pitch relative to `root`. A one-shot sample plays to its end; a looped one uses a/h/d.
- Remove: the x in the sound list, or `rm <sound> [sound ...]` (steps go too).

`play` runs the song (the pad sequence) from the start whenever the song has a sequence; `stop` then `play` carries on from where it stopped. `pad <n>` or `song stop` pins one pad: `play` then loops that pad. `song play` always runs the song.

## Live mode

`live on` turns the song into a timeline you can build while it plays. It starts from whatever is there: after `new` it is a blank slate with one empty pad; with a song or a looping pad playing it carries on from that. `live off` hands back a normal song.

- The timeline is a row of tiles (it scrolls sideways, and the + tile queues): past items are history, the one sounding is **now**, the rest are queued. It is the same list as `song`, so `song`, `export` and `save` keep it.
- **Playback only moves on to the next item**, when the current loop ends. It never jumps to an item it has not got up to. The last item keeps repeating until you queue something after it.
- **Editing is separate from playing.** The selected pad (cyan underline) is what every channel command edits; it can be a past, playing or queued item. Edits apply at once, and a pad that is sounding changes from its next step. `pick <n>` (or click a tile) selects item n. `pad <n>` only selects in live mode, it does not stop the timeline.
- `queue` (alias `q`) adds a **copy** of the selected pad to the end and selects the copy, so you can keep shaping the playing pad or move on to the new one; the history stays as it was. `queue <n>` re-adds a copy of any past or future item. `loops <n> <1-64>` sets how many loops an item plays.
- Copies take free pad slots; there are 512 slots (typed `pad <n>` and `song add` still use 1-64) and the timeline holds 1024 items.

## Long samples and the tempo map

- A sample plays to its end once started, across pad changes and song entries, so one sample can run for the whole song. `stop` and `rewind` cut it (short fade). Up to 64 channels can each hold one.
- The player waits (header shows "loading samples") until every sample is decoded, so a one-shot trigger is never lost.
- `tempoMap` in the song JSON is a list of `[step, bpm]` pairs, step counted from the start of `song play`. While the song plays it steers the tempo (fractional BPM is fine, 30-300) so the step grid follows a recording's own tempo changes; `stop` / the song ending gives the song's own `tempo` back. With `stepsPerBeat` 8 each step is a 32nd note.

## Vocoder and the microphone

- `voc <sample>` on any sound makes that sound speak the sample: the sample's spectrum over time shapes the sound, band by band, so a saw or noise sound says the words at the pitch you play. `snd robot saw note A2 voc speech bands 20 hiss 0.4`. `bands` is 4-32 (more bands, clearer speech, more CPU), `hiss` 0-1 keeps s / t / f sounds clear. `voc off` removes it. The sound plays for as long as the voice sample (its a/h/d is not used).
- `voc mic` does the same with the live microphone. `mic on` opens it (the browser asks once; it needs https or localhost), `mic off` closes it. It is never part of the song and starts off. `mic monitor 0.5` plays the raw input through the mix (headphones, or it feeds back). `mic rec` / `mic stop` record a take that becomes a new sample sound (`mic_take_1`), which you can put on any channel or use as a voc voice.
- The live input is one source with an effect on it: none (monitor) or vocoder now. More effects (autotune and others) can plug in at the same place.

## Projects and templates

`save` downloads the song as one JSON file (samples included) and `load` opens one (the picker, or drop the file on the screen). The song is held in memory while the page is open and nothing is kept in the browser behind your back, so save before you leave: the browser warns you if there are unsaved changes. The header has LOAD and SAVE buttons.

## Keys: note entry from the keyboard

Press the **KEYS** button (or type `keys`) and the keyboard enters notes into the selected instrument. Click a sound in the list, or use `keys on <sound>`, to choose the instrument.

- `1`-`9` set the octave (`4` + `c` is C4, note 60)
- `a`-`g` play the note and put it at the cursor; hold Shift for a sharp
- the cursor (yellow box on the lane) then moves one step on
- Space rests (skips a step); Backspace steps back and clears; Delete clears here
- arrows move the cursor (left/right = step, up/down = channel); Home goes to step 1
- Esc leaves keys mode and the console takes the keyboard again

Click a channel number or name on the lanes to select that channel; click a step to select its channel and step. The click sends `keys ch <n> [step]` to the command line (and `keys on` first if keys mode is off).

Commands: `keys [on [sound] | off | <sound> | oct <1-9> | ch <n> [step] | step <n>]`. Notes go in through the normal `ch` command, so `rec` captures them and live mode works as usual (in live mode they go to the pad being edited). Placing a note plays it once, except in live mode (`live on`), where editing is silent so it makes no noise in a performance; `live off` brings the preview back.

© 2026 Cyborg Unicorn Pty Ltd

## MIDI

`midi on` opens the MIDI devices (the browser asks once for permission) and `midi` lists them with their numbers. Then, for every device at once:

- `midi jam` - notes are heard, nothing is written. This is how it starts.
- `midi step` - each note goes in at the cursor and the cursor moves on when all keys are up, so a chord goes in as one step.
- `midi rec` - notes go into the song as it plays, at the nearest step. On a chip channel letting go writes a note off. In live mode the notes go to the selected pad, so you can fill a pad ahead of the one playing. While the song is stopped it plays like jam.

Notes use the sound and channel selected on the screen, unless a player has its own. A player is a device (`1`), one MIDI channel of a device (`1.10`), or `all`:

- `midi 1 sound bass` and `midi 2 sound lead` - two keyboards, two instruments. `sel` goes back to the selected one.
- `midi 1 to 13-15` - its notes go to channels 13 to 15. The keys of a chord each take one.
- `midi 1 rec`, `midi 2 jam` - each has its own mode. `midi 1 at 17` puts its own cursor on step 17.
- `midi 2 pads 36` - 16 keys from note 36 up start pads 1 to 16 (`midi 2 pads 36 8` for 8, `pads off` for none). In live mode the pad plays next, otherwise it is selected. A key keeps its pad when the row moves.
- `midi 2 name ann` - its notes are recorded in the script as ann's.
- `midi 2 clear` - as `all` again.

A program change picks the sound at that place in the list. These settings are not saved in the song.

Everything a device does is a command, so anything else can do it too:

- `press <key> <sound> [note] [vel]` and `letgo <key>` (or `all`) - hold a note and end it. The key is any word, so every finger, object or player has its own. Chip sounds hold; the others play as `hit` plays them. `stop` ends them all.
- `mput <pad> <channel> <step> <sound|off> [note] [vel]` - one step on any pad, selected or not.
- `midi in <device> <status> <a> <b>` - one MIDI message, as if the device had sent it: `midi in 1 144 60 100`.

`rec` captures the first two, so a performance played by hand plays again from the script.

## The screen only sends commands

Everything you do on the screen is a command line: it shows in the console, runs through the same engine as typed text and is captured by `rec`. Nothing on the screen changes the song any other way.

- header: `-` and `+` send `tempo`, the play / stop word sends `play` or `stop`
- pads and timeline tiles send `pad`, `pick`, `queue`; the x on a sound sends `rm`
- a sound: click sends `keys sound <id>; hit <id>`; double-click puts `set <sound> ` in the command line
- lanes: the channel number or name sends `keys ch <n>`, a step sends `keys ch <n> <step>`, M and S send `mute` / `unmute` and `solo` / `unsolo`, double-clicking a step sends `ch <n> <sound> at <step>` or `del <n> <step>`
- keys mode: each key is a command (`keys oct`, `keys note`, `keys step`, `keys ch`, `keys back`, `keys del`)
- audio files (picker, drop, mic take): `sample add <file> <seconds>` or `sample set <sound> <file> <seconds>`; song files: `load file <name>`. The file bytes ride along with the command line; typed by hand these two say they need a file
- the COMMANDS panel (under SOUNDS, or the SOUNDS button on a phone) has a button for every command. A command that needs nothing more runs at once; one that needs a value goes into the command line for you to finish
- not commands, because they change nothing in the song: scrolling the lanes and log, showing or hiding the side panel

© 2026 Cyborg Unicorn Pty Ltd

The mic monitor level goes from 0 to 8: 1 plays the microphone as it comes in, and a quiet microphone needs 2 to 4 (`mic monitor 3`).

## Pan: five stereo positions

Every pan is 1-5: 1 hard left, 2 left, 3 centre, 4 right, 5 hard right.

- a channel: `pan <channel|list|all> <1-5>`, for example `pan 3 1` or `pan all 3`
- a sound: `snd lead saw pan 2` or `set lead pan 5` (`set lead pan off` clears it)
- a single note: `@1`-`@5` in the step, for example `ch 1 lead at 1 5@1 9:C4/0.5@5`, `put 1 5 lead @4`, `hit lead @1`, `ch 1 lead every 4 pan 2`
- the microphone: `mic pan <1-5>`

The most specific one wins: the note, then the sound, then the channel, then centre. A sound's pan is kept in the song, in the sound list line (`pan 2`) and in the saved file. The WAV export is stereo.

© 2026 Cyborg Unicorn Pty Ltd

The microphone has its own boost: `mic gain <0.1-8>` (default 3) raises the microphone signal itself, so the monitor, the vocoder (`voc mic`) and recorded takes all hear it. `mic monitor` only sets how loud you hear the live voice.

While the microphone is on, the header shows `MIC |||||` with the live level (after `mic gain`), and says `no signal` when nothing is coming in. `mic status` prints the level too.

Recorder: the header has `RECORD VOICE` and `PLAY VOICE` buttons (the command recorder `rec` is a different thing: it records typed commands). `REC` opens the microphone, records, and turns into `STOP`; stopping makes the take a new sound (`mic take 1`) and switches the microphone off again. `PLAY` plays the latest take. The commands are `mic rec`, `mic stop`, `mic play`.

If the microphone level is very low, the browser may have opened a different input than the one you use. `mic devices` lists the microphones, `mic device <n>` switches to one (it reopens the mic if it was on).

A recorded take is levelled up to a 90% peak and stored as a plain WAV, so a quiet microphone still gives a take you can hear. It is recorded after `mic gain`.

When a voice take is stopped it is also put on step 1 of the channel you are working on (the keys channel, channel 1 unless you chose another), as `ch <n> <take> at 1`. Press play and it plays with the song, to its end, even across pads. Use `del <n> 1` to take it off the lane again; the sound stays in the list.

## Recording the voice with the song

If the song is playing when you start (`mic rec`, or the RECORD VOICE button), the recording is cut at every pad boundary. Each pad gets its own piece of your voice as a sample sound, put on step 1 of the working channel (`keys ch <n>`) of the pad that was playing: `take <sound> <pad> [channel]`. The recording starts at the next pad boundary, and `mic stop` puts the part recorded so far on the pad that was playing. Because every piece is an ordinary sample on an ordinary pad, `pick`, `queue`, copying a pad, `cut` / `hp` / `rev`, and `voc <sample>` (a vocoder using that voice) all work on it afterwards. Set `mic gain` before you start: these pieces are not levelled.

## Grouped buttons

The COMMANDS panel groups its buttons: playback, editing, live editing, microphone / recording, effects, envelopes, song and files, then every command. Effects and envelopes act on the sound chosen for keys (click it in the SOUNDS list first): vocoder, low-pass / high-pass, vibrato, arpeggio, sample reverse, volume, balance (pan 1-5), short pluck / organ / pad swell volume shapes, pitch drop.

Editing the song (live or not): `append [item]` copies a pad to the end, `dup [item]` copies it right after itself, `dup+1` to `dup+4` put the copy 1-4 items further on, `remove [item]`, `reverse [item]` (steps turned round), and in live mode `requeue [item]` puts something already played at the end. Every copy goes into a free pad slot and is selected, so editing it leaves the original alone. In live mode only items that have not played yet can be removed.

Microphone: `mic test` lets you hear yourself and keeps a short clip, `mic test` again stops it, `mic replay` plays the clip back. `mic rec` / `mic stop` make the real recording, which goes on step 1 of the working channel.

The header has a live pair beside play and stop: **LIVE ON** starts live mode (edit the song while it plays, silently) and turns into **LIVE OFF**. They send `live on` and `live off`.

`dup`, `dup+1`..`dup+4` on a pad you clicked that is not in the song yet add that pad to the song first, then duplicate it. An empty pad says so.

`ahead <count> [item]` (live mode) queues that many copies of the selected pad (or of item n) at once, so you can click each new tile and edit it before the playhead reaches it. Buttons: ahead 4, ahead 10.

In live mode the 64 pad buttons stay on screen under the timeline row. Click a pad to select it, then `queue` (or `+ queue`) puts a copy of it on the end of the timeline.

## Live mode: the row of pads

`live on` makes the pads the order and starts playing (no need to press play); `live off` stops it (no need to press stop). Pad 1 plays, then pad 2, 3, 4 ... one pass of 64 steps each, on and on, and you edit any pad ahead of the one playing. In live mode the pad buttons become **one row you scroll left and right** (only the pads on screen are drawn, so it can hold thousands). Green is playing now, dim pads have played, the blue underline is the pad you are editing. The header says how far ahead of the playhead you are editing (`play 2 edit 10 8 ahead 61s`), or PLAYED if you are behind it.

The row starts at 64 pads and grows by one for every add, queue or dup:

- `add`: a new empty pad on the end
- `queue [pad]`: a copy of the selected pad (or pad n) on the end, played already or not (`append` and `requeue` do the same)
- `dup`: a copy of the pad in the next place, so 03 and 04 are identical; every pad after moves down one. `dup+1` to `dup+4` hop over that many pads first
- `next [pad]`: choose what plays next: a copy of the selected pad (or pad n) goes in right after the pad playing now and the later pads move down one. Like `queue`, but after the playing pad instead of at the end
- `ahead <count>`: that many copies on the end
- `remove` / `delete [pad]`: takes a pad out and every pad after moves up one (only pads ahead of the playhead)
- `reverse [pad]`: plays a pad backwards

Not live, the same pads are plain buttons and the order is whatever you set with `song add`.



## Nothing is stored on your disk (unless you turn LOCALDB on)

At the top of `ui.js` is `var LOCALDB = false;`. With false the page writes nothing to the browser or the disk: no IndexedDB, no localStorage, no cookies. The sound library (`lib`) and the command history live in memory and are gone when the page closes. Set it to `true` and the library and the history are kept in the browser's local database (IndexedDB `cyborg-synthesizer`, localStorage as the fallback) between visits. The song itself is never stored either way: `save` downloads a song file, `load` brings it back, `wav` downloads the audio. The header warns before you close the page with unsaved changes.

## Coding standards

The source follows these rules, and `node tools/check_standards.mjs` checks them (it reads `engine.js`, `ui.js`, `synth.js`, `chips.js`, `kit.js` and `ui.css`):

- All ES5 (the checker parses with ES5 only). No `continue`: the condition goes in an IF block.
- `{` always on its own line, and never left out when it is optional. One exit: a `return` only as the last statement of a function; the logic is nested instead of leaving early.
- Names: `_a` suffix on function arguments, `m_` on module-level variables, `g_` on globals; datatype prefixes `str`, `int`, `arr`, `obj`, `by`, `var` (variant). Counters are `intI`, `intJ` and so on. UPPER CASE names are constants (`MAXSTEPS`, `LOCALDB`).
- CSS classes: `gs` for styles, `ge` for elements (looked up by `element(form, '.geX')`), `gb` for behaviours. An element that has a style and is also looked up carries both, for example `gsTop geTop`.
- Nothing assumes a single instance: each `CyborgSynthUI` and each `Engine` keeps its own state (the pad-row length belongs to the song being edited).
