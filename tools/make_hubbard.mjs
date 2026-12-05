// make_hubbard.mjs - writes examples/hubbard.txt: a 32 channel, 8 section SID-style demo tune for Cyborg Synthesizer.
//   node tools/make_hubbard.mjs [out.txt]
// The text file is plain console commands: paste it and it plays
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(here, '..', 'examples', 'hubbard.txt');

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nn = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
const midi = (n) => { const m = /^([A-G])(#?)(\d)$/.exec(n); return ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12; };

// ---- harmony: four bars of 16 steps: Am | G | F | E
const BARS = [
	{ root: 57, third: 60, fifth: 64, bass: 45, lead: 'A' },   // Am  (A3 C4 E4)
	{ root: 55, third: 59, fifth: 62, bass: 43 },              // G   (G3 B3 D4)
	{ root: 53, third: 57, fifth: 60, bass: 41 },              // F   (F3 A3 C4)
	{ root: 52, third: 56, fifth: 59, bass: 40 }               // E   (E3 G#3 B3) major, the pull back to Am
];
const bar16 = (fn) => { let t = []; for (let b = 0; b < 4; b++) { t = t.concat(fn(BARS[b], b)); } return t; };
// a 16 step rhythm written as a string of 16 chars; 'x' = a note, anything else = rest. note = f(bar, stepIndex)
const rhythm = (str, note) => bar16((c, b) => str.split('').map((ch, i) => (ch === 'x' ? nn(note(c, i, ch)) : '.')));
const rhythmBars = (str, bars, note) => bar16((c, b) => str.split('').map((ch, i) => (ch === 'x' && bars.indexOf(b) >= 0 ? nn(note(c, i)) : '.')));
const shift = (t, n) => t.slice(t.length - n).map(() => '.').concat(t.slice(0, t.length - n));   // delayed copy (echo)
const transpose = (t, semis) => t.map((x) => (x === '.' ? x : nn(midi(x) + semis)));

// ---- the tune (lead 1), 4 bars
const LEAD = [
	'A5 . . C6 . . B5 . A5 . G5 . E5 . . .',
	'G5 . . B5 . . A5 . G5 . D5 . E5 . . .',
	'F5 . . A5 . . G5 . F5 . E5 . C5 . . .',
	'E5 . . G#5 . . B5 . C6 . B5 . G#5 . E5 .'
].join(' ').split(' ');
const PLUCK = [
	'. . C5 . . . E5 . . . A4 . C5 . . .',
	'. . B4 . . . D5 . . . G4 . B4 . . .',
	'. . A4 . . . C5 . . . F4 . A4 . . .',
	'. . G#4 . . . B4 . . . E4 . G#4 . B4 .'
].join(' ').split(' ');

const L = [];
const line = (s) => L.push(s);
const pat = (ch, snd, tokens) => line('pat ' + ch + ' ' + snd + ' ' + tokens.join(' '));

line('# CYBORG SYNTHESIZER  -  "Heavy Metal Monty" style demo, 32 channels, 8 sections of 4 bars');
line('# paste all of it: it starts playing the song (8 pads, 4 bars each). pad 3 selects a pad to play it alone, song play starts the song again');
line('new');
line('name hubbard demo');
line('tempo 140');
line('chans 32');
line('vol master 0.4');
line('# ---- sounds (D drums, B bass, A arps, L leads, P pads, S stabs, F fx)');
line('snd kick1 saw sweep 190>38 d .16 vol 1 cat D');
line('snd snr noise hp 1400 d .14 vol .75 cat D');
line('snd snrtone tri sweep 330>120 d .09 vol .55 cat D');
line('snd hat noise hp 7500 d .035 vol .32 cat D');
line('snd ohat noise hp 5500 d .18 vol .3 cat D');
line('snd tomhi sine sweep 210>95 d .22 vol .85 cat D');
line('snd tomlo sine sweep 140>60 d .26 vol .9 cat D');
line('snd crash noise hp 3500 cut 14000 a .002 d 1.6 vol .4 cat D');
line('snd click noise hp 9000 d .012 vol .3 cat D');
line('snd subkick sine sweep 95>34 d .28 vol .95 cat D');
line('snd bass1 saw A2 cut 900 q 4 a .002 h .05 d .1 vol .85 pwave 0:4,.025:0 cat B');
line('snd bass2 pulse A3 duty .12 cut 2600 a .002 d .09 vol .38 cat B');
line('snd sub sine A1 a .004 h .18 d .2 vol .95 cat B');
line('snd wobb saw A2 cut 1400 q 5 a .01 h .3 d .2 vol .5 vib 6 60 pwave 0:0,.3:7,.6:-5,.9:0 cat B');
line('snd arpmin pulse A3 duty .125 arp 0,3,7 arphz 50 a .002 h .03 d .07 vol .34 cat A');
line('snd arpmaj pulse A3 duty .125 arp 0,4,7 arphz 50 a .002 h .03 d .07 vol .34 cat A');
line('snd arpfast saw A4 arp 0,7,12,7 arphz 50 cut 5500 a .001 d .05 vol .26 cat A');
line('snd lead1 pulse A5 duty .25 a .004 h .17 d .13 vib 6 18 cut 7000 vol .42 cat L');
line('snd lead1e pulse A5 duty .125 a .004 h .12 d .12 vib 6 14 cut 5000 vol .22 cat L');
line('snd lead2 pulse A4 duty .5 a .004 h .17 d .13 vib 5 12 cut 3500 vol .3 cat L');
line('snd lead3 saw A5 a .004 h .15 d .12 vib 7 22 cut 6500 vol .2 cat L');
line('snd pluck pulse A4 duty .1875 a .001 h .02 d .16 cut 5500 vol .36 cat L');
line('snd pluckecho pulse A4 duty .1875 a .001 h .02 d .12 cut 3500 vol .17 cat L');
line('snd pad saw A3 adsr .12,.2,.7,.35,1.0 cut 1300 vol .2 cat P');
line('snd stab saw A4 cut 3800 a .001 h .02 d .09 vol .3 cat S');
line('snd riser sine 200 sweep 200>3200 vwave 0:0,1.5:.8,1.7:0 cat F');
line('snd zap saw sweep 3200>180 d .16 cut 6000 vol .3 cat F');
line('snd impact saw sweep 1200>45 d .9 cut 2500 vol .5 cat F');
line('# ---- drums');
pat(1, 'kick1', ['X...x...X..xx...']);
pat(2, 'snr', ['....X..o....X..o']);
pat(3, 'hat', ['x.o.x.o.x.o.x.o.']);
pat(4, 'ohat', ['......x.......x.']);
line('ch 5 tomhi at 57 58 59');
line('ch 5 tomlo at 60 61 62 63 64');
line('ch 6 crash at 1');
pat(7, 'snrtone', ['....x.......x...']);
// ---- bass
const bassTok = bar16((c) => { const r = c.bass, o = [0, null, 0, 12, null, 0, 0, null, 0, null, 0, 12, null, 0, 7, 12]; return o.map((x) => (x === null ? '.' : nn(r + x))); });
pat(8, 'bass1', bassTok);
pat(9, 'sub', bar16((c) => ['x', ...Array(7).fill('.'), 'x', ...Array(7).fill('.')].map((x) => (x === 'x' ? nn(c.bass - 12) : '.'))));
pat(10, 'bass2', bar16((c) => ['.', 'x', '.', '.', '.', 'x', '.', '.', '.', 'x', '.', '.', 'x', '.', '.', '.'].map((x) => (x === 'x' ? nn(c.bass + 12) : '.'))));
// ---- arps: minor chord on bar 1 (Am), major on bars 2-4; the fast octave arp all the way
pat(11, 'arpmin', rhythmBars('xx.xxx.xx.xxx.x.', [0], (c) => c.root));
pat(12, 'arpmaj', rhythmBars('xx.xxx.xx.xxx.x.', [1, 2, 3], (c) => c.root));
pat(13, 'arpfast', rhythm('xxx.xxx.xxx.xxx.', (c) => c.root + 12));
// ---- leads
pat(14, 'lead1', LEAD);
pat(15, 'lead1e', shift(LEAD, 3));
pat(16, 'lead2', transpose(LEAD, -12));
pat(17, 'lead3', transpose(LEAD, 12));
// ---- pads (one chord note each), held for the bar
pat(18, 'pad', rhythm('x...............', (c) => c.root));
pat(19, 'pad', rhythm('x...............', (c) => c.third));
pat(20, 'pad', rhythm('x...............', (c) => c.fifth));
// ---- stabs: the chord, off the beat
pat(21, 'stab', rhythm('...x..x....x....', (c) => c.root + 12));
pat(22, 'stab', rhythm('...x..x....x....', (c) => c.third + 12));
pat(23, 'stab', rhythm('...x..x....x....', (c) => c.fifth + 12));
pat(24, 'pluck', PLUCK);
pat(25, 'pluckecho', shift(PLUCK, 6));
line('ch 26 riser at 49');
line('ch 27 zap at 33 63');
line('ch 28 impact at 1');
pat(29, 'hat', ['.o.o.o.o.o.o.o.o']);
pat(30, 'click', ['..x...x...x...x.']);
pat(31, 'wobb', bar16((c) => ['x', ...Array(7).fill('.'), 'x', ...Array(7).fill('.')].map((x) => (x === 'x' ? nn(c.bass) : '.'))));
pat(32, 'subkick', ['x.......x.......']);
line('# ---- mix');
[[1, 1], [2, 0.9], [3, 0.8], [4, 0.8], [5, 0.9], [6, 0.8], [7, 0.8], [8, 0.9], [9, 0.9], [10, 0.8], [13, 0.9], [16, 0.9], [17, 0.8], [29, 0.7], [30, 0.8], [31, 0.8]].forEach((p) => line('vol ' + p[0] + ' ' + p[1]));

// ---- arrangement: 8 pads, one per section of 4 bars. Pad 1 is built with every channel playing, copied to pads 2-8, then each pad mutes what it leaves out.
const ALL = []; for (let i = 1; i <= 32; i++) { ALL.push(i); }
const intro = [1, 3, 6, 11, 12, 18, 19, 20];
const verse = intro.concat([2, 7, 8, 9, 4, 30]);
const lead = verse.concat([14, 15, 21, 22, 23, 29, 32]);
const big = lead.concat([16, 13, 10, 24, 5, 26]);
const brk = [3, 9, 11, 12, 18, 19, 20, 14, 24, 25, 31, 26];
const drop2 = ALL.filter((x) => x !== 26);
const outro = [1, 2, 3, 7, 8, 9, 11, 12, 18, 19, 20, 6, 4];
const SECTIONS = [['intro', intro], ['verse', verse], ['lead', lead], ['build', big], ['break', brk], ['drop', drop2], ['finale', ALL.filter((x) => x !== 31)], ['outro', outro]];
line('# ---- the song: pads 1-8 are the sections (pad 1 holds everything, then it is copied)');
line('pad copy 1 2 3 4 5 6 7 8');
SECTIONS.forEach((s, i) => {
	line('pad ' + (i + 1));
	line('pad name ' + (i + 1) + ' ' + s[0]);
	line('mute all');
	line('unmute ' + s[1].join(' '));
});
line('song clear');
line('song add 1 2 3 4 5 6 7 8');
line('pad 1');
line('song play');
fs.writeFileSync(out, L.join('\n') + '\n');
console.log('wrote', out, L.length, 'lines');
