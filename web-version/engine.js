// engine.js - Cyborg Synthesizer engine: the song is one JSON object, every command edits it, the tick plays it.
// No DOM and no audio in here: the same engine runs under node (tests) and in the browser (ui.js + synth.js).
// Steps and channels are numbered from 1 everywhere a person sees them (and in the JSON).
// (c) 2026 Cyborg Unicorn Pty Ltd
(function (objRoot_a, varFactory_a)
{
	if (typeof module === 'object' && module.exports)
	{
		module.exports = varFactory_a();
	}
	else
	{
		objRoot_a.JSMMEngine = varFactory_a();
	}
})(typeof self !== 'undefined' ? self : this, function ()
{
	'use strict';

	var MAXSTEPS = 64,
		MAXCH = 64,
		MAXPADS = 20000,
		MAXSLOTS = 20000,
		MAXSEQ = 1024,
		FORMAT = 'jsmm',
		VERSION = 1;
	var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
	var VEL = { 'x': 0.8, 'X': 1.0, 'o': 0.45 };
	var DEFVEL = 0.8;

	function noteToMidi(varS_a)
	{
		var varResult;
		var arrM = /^([a-gA-G])([#b]?)(-?\d)$/.exec(varS_a);

		if (!arrM)
		{
			varResult = null;
		}
		else
		{
			var varBase = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 } [arrM[1].toLowerCase()];
			var varSemi = varBase + (arrM[2] === '#' ? 1 : (arrM[2] === 'b' ? -1 : 0));
			varResult = 12 * (parseInt(arrM[3], 10) + 1) + varSemi;
		}

		return varResult;
	}

	function midiToNote(intN_a)
	{
		return NOTE_NAMES[((intN_a % 12) + 12) % 12] + (Math.floor(intN_a / 12) - 1);
	}

	// ---------------------------------------------------------------- sounds
	var PRESETS = {
		kick: { wave: 'sine', hz: 150, sweep: [150, 45], a: 0, h: 0, d: 0.28, vol: 1 },
		snare: { wave: 'noise', hp: 1200, a: 0, h: 0, d: 0.18, vol: 0.7 },
		hat: { wave: 'noise', hp: 7000, a: 0, h: 0, d: 0.05, vol: 0.45 },
		clap: { wave: 'noise', hp: 1200, cut: 6000, a: 0.004, h: 0.01, d: 0.12, vol: 0.7 },
		tom: { wave: 'sine', hz: 220, sweep: [220, 90], a: 0, h: 0, d: 0.3, vol: 0.9 },
		zap: { wave: 'pulse', duty: 0.5, hz: 1800, sweep: [1800, 100], a: 0, h: 0, d: 0.16, vol: 0.5 },
		bleep: { wave: 'pulse', duty: 0.5, note: 72, a: 0.002, h: 0.02, d: 0.06, vol: 0.5 },
		bass: { wave: 'tri', note: 36, a: 0.003, h: 0.05, d: 0.22, vol: 0.9 },
		lead: { wave: 'pulse', duty: 0.25, note: 60, a: 0.004, h: 0.04, d: 0.14, vol: 0.5, vib: [6, 12] },
		pluck: { wave: 'saw', note: 60, cut: 3200, a: 0.002, h: 0, d: 0.2, vol: 0.5 }
	};
	var WAVES = { sine: 'sine', sin: 'sine', tri: 'tri', triangle: 'tri', saw: 'saw', sawtooth: 'saw', sq: 'pulse', square: 'pulse', pulse: 'pulse', noise: 'noise', sample: 'sample', smp: 'sample', chip: 'chip', off: 'off' }; // chip: a tracker instrument, played by chips.js; off: ends the note a chip channel holds
	// sound categories: 26 letters A-Z, each sound is a letter plus a number inside it (D1 = the first sound in category D)
	var PRESETCAT = { kick: 'D', snare: 'D', hat: 'D', clap: 'D', tom: 'D', bass: 'B', lead: 'L', pluck: 'P', zap: 'F', bleep: 'F' };

	function defaultCat(strName_a, varPresetName_a)
	{
		var strResult;

		if (varPresetName_a && PRESETCAT[varPresetName_a])
		{
			strResult = PRESETCAT[varPresetName_a];
		}
		else
		{
			if (PRESETCAT[strName_a])
			{
				strResult = PRESETCAT[strName_a];
			}
			else
			{
				var strC = String(strName_a).charAt(0).toUpperCase();
				strResult = /^[A-Z]$/.test(strC) ? strC : 'X';
			}
		}

		return strResult;
	}

	function freeNum(arrSounds_a, varCat_a, varExcept_a)
	{
		var objUsed = {},
			intI, intN = 1;
		for (intI = 0; intI < arrSounds_a.length; intI++)
		{
			if (arrSounds_a[intI] !== varExcept_a && arrSounds_a[intI].cat === varCat_a)
			{
				objUsed[arrSounds_a[intI].num] = 1;
			}
		}
		while (objUsed[intN])
		{
			intN++;
		}
		return intN;
	}

	function soundCode(objS_a)
	{
		return objS_a.cat + objS_a.num;
	}

	// waves: a list of [seconds, value] points, straight lines between them.
	//   vwave = volume 0-1 over the life of the sound (this is the ADSR, drawn by hand), pwave = pitch in semitones from the note
	var MAXWAVE = 12,
		MAXPOINTS = 32;

	function parseWave(varText_a, strWhat_a, intLo_a, intHi_a)
	{
		var arrPts = String(varText_a).split(','),
			arrOut = [],
			intI, arrM, varT, varV;
		if (arrPts.length > MAXPOINTS)
		{
			fail(strWhat_a + ': at most ' + MAXPOINTS + ' points');
		}
		for (intI = 0; intI < arrPts.length; intI++)
		{
			arrM = /^(-?[\d.]+):(-?[\d.]+)$/.exec(arrPts[intI]);
			if (!arrM)
			{
				fail(strWhat_a + ' must be like 0:0,.02:1,.3:.5,1:0  (seconds:value, comma separated, no spaces)');
			}
			varT = Number(arrM[1]);
			varV = Number(arrM[2]);
			if (varT < 0 || varT > MAXWAVE)
			{
				fail(strWhat_a + ': seconds must be 0 to ' + MAXWAVE);
			}
			if (varV < intLo_a || varV > intHi_a)
			{
				fail(strWhat_a + ': values must be ' + intLo_a + ' to ' + intHi_a);
			}
			if (arrOut.length && varT <= arrOut[arrOut.length - 1][0])
			{
				fail(strWhat_a + ': seconds must increase along the wave');
			}
			arrOut.push([varT, varV]);
		}
		return arrOut;
	}

	function cleanWave(arrW_a, intLo_a, intHi_a)
	{
		var varResult;
		var varDone = false;

		if (!(arrW_a instanceof Array) || !arrW_a.length || arrW_a.length > MAXPOINTS)
		{
			varResult = null;
		}
		else
		{
			var arrOut = [],
				intI;
			for (intI = 0; intI < arrW_a.length; intI++)
			{
				var varT = Number(arrW_a[intI] && arrW_a[intI][0]),
					varV = Number(arrW_a[intI] && arrW_a[intI][1]);
				if (isNaN(varT) || isNaN(varV) || varT < 0 || varT > MAXWAVE || (arrOut.length && varT <= arrOut[arrOut.length - 1][0]))
				{
					varResult = null;
					varDone = true;
					break;
				}
				arrOut.push([varT, Math.max(intLo_a, Math.min(intHi_a, varV))]);
			}

			if (!varDone)
			{
				varResult = arrOut;
			}
		}

		return varResult;
	}
	// ADSR (attack, decay, sustain level, release, optional sustain hold) as a volume wave
	function adsrWave(intA_a, intD_a, intSus_a, varR_a, intHold_a)
	{
		var arrPts = [],
			intT = 0;

		function add(intTt_a, intV_a)
		{
			if (arrPts.length && intTt_a <= arrPts[arrPts.length - 1][0] + 0.002)
			{
				intTt_a = arrPts[arrPts.length - 1][0] + 0.002;
			}
			arrPts.push([Math.round(intTt_a * 10000) / 10000, intV_a]);
		}
		if (intA_a > 0)
		{
			add(0, 0);
			add(intA_a, 1);
		}
		else
		{
			add(0, 1);
		}
		intT = intA_a;
		if (intD_a > 0)
		{
			intT += intD_a;
			add(intT, intSus_a);
		}
		else if (intSus_a < 1)
		{
			add(intT, intSus_a);
		}
		if (intHold_a > 0)
		{
			intT += intHold_a;
			add(intT, intSus_a);
		}
		intT += varR_a;
		add(intT, 0);
		if (intT > MAXWAVE)
		{
			fail('adsr: total length is more than ' + MAXWAVE + ' seconds');
		}
		return arrPts;
	}
	// what the screen draws for a sound: its volume curve and its pitch curve (semitones), both as [seconds, value] points
	function soundCurves(objS_a)
	{
		var objResult;
		var varTotal = objS_a.a + objS_a.h + objS_a.d,
			varVol, varPitch = null,
			varLen;

		if (objS_a.wave === 'sample' && !(objS_a.vw && objS_a.vw.length) && !objS_a.loop)
		{
			varLen = Math.max(0.02, (objS_a.end || objS_a.dur || 0.3) - (objS_a.start || 0));
			objResult = { len: varLen, vol: [[0, 1], [varLen, 1]], pitch: (objS_a.pw && objS_a.pw.length) ? objS_a.pw : null };
		}
		else
		{
			if (objS_a.vw && objS_a.vw.length)
			{
				varVol = objS_a.vw;
				varLen = objS_a.vw[objS_a.vw.length - 1][0];
			}
			else
			{
				varVol = objS_a.a > 0.0005 ? [[0, 0], [objS_a.a, 1]] : [[0, 1]];
				if (objS_a.h > 0)
				{
					varVol.push([objS_a.a + objS_a.h, 1]);
				}
				varVol.push([varTotal, 0]);
				varLen = varTotal;
			}
			if (objS_a.pw && objS_a.pw.length)
			{
				varPitch = objS_a.pw;
			}
			else if (objS_a.sweep)
			{
				varPitch = [[0, 0], [varLen, 12 * Math.log(Math.max(objS_a.sweep[1], 1) / Math.max(objS_a.sweep[0], 1)) / Math.LN2]];
			}
			objResult = { len: varLen, vol: varVol, pitch: varPitch };
		}

		return objResult;
	}
	// the chip voices a channel can have, and a chip sound's 16 numbers: their names, their highest values and a new sound's (chips.js plays them)
	var CHIPVOICES = ['ay1a', 'ay1b', 'ay1c', 'ay2a', 'ay2b', 'ay2c', 'ay3a', 'ay3b', 'ay3c', 'sid1', 'sid2', 'sid3', 'sid4', 'sid5', 'sid6', 'digi'],
		CHIPFIELDS = ['cwave', 'attack', 'decay', 'sustain', 'release', 'pulse', 'pwsweep', 'vibdep', 'vibrate', 'arp1', 'arp2', 'cnoise', 'cutoff', 'reson', 'filter', 'slide'],
		CHIPMAX = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 31, 15, 15, 3, 47],
		CHIPNEW = [1, 0, 8, 12, 4, 8, 8, 0, 0, 0, 0, 0, 8, 0, 0, 0];
	// option -> how many values follow it
	var OPTS = { wave: 1, note: 1, hz: 1, duty: 1, a: 1, h: 1, d: 1, vol: 1, cut: 1, hp: 1, q: 1, sweep: 1, vib: 2, arp: 1, arphz: 1, cat: 1, vwave: 1, pwave: 1, adsr: 1, root: 1, start: 1, end: 1, loop: 1, rev: 1, voc: 1, bands: 1, hiss: 1, pan: 1, on: 1 };
	CHIPFIELDS.forEach(function (strF_a)
	{
		OPTS[strF_a] = 1;
	});

	function CmdError(varMsg_a)
	{
		this.message = varMsg_a;
	}

	function fail(strMsg_a)
	{
		throw new CmdError(strMsg_a);
	}

	function num(strS_a, strWhat_a, intLo_a, intHi_a)
	{
		var varV = Number(strS_a);
		if (strS_a === undefined || strS_a === '' || isNaN(varV))
		{
			fail(strWhat_a + ' must be a number (got ' + (strS_a === undefined ? 'nothing' : strS_a) + ')');
		}
		if (intLo_a !== undefined && varV < intLo_a)
		{
			fail(strWhat_a + ' must be at least ' + intLo_a);
		}
		if (intHi_a !== undefined && varV > intHi_a)
		{
			fail(strWhat_a + ' must be at most ' + intHi_a);
		}
		return varV;
	}

	function int(strS_a, strWhat_a, intLo_a, varHi_a)
	{
		var varV = num(strS_a, strWhat_a, intLo_a, varHi_a);
		if (varV !== Math.floor(varV))
		{
			fail(strWhat_a + ' must be a whole number');
		}
		return varV;
	}

	function noteArg(varS_a, varWhat_a)
	{
		var varResult;
		var varM = noteToMidi(varS_a);

		if (varM !== null)
		{
			varResult = varM;
		}
		else
		{
			if (/^\d+$/.test(varS_a) && Number(varS_a) <= 127)
			{
				varResult = Number(varS_a);
			}
			else
			{
				fail((varWhat_a || 'note') + ' must be like C4, F#3, Bb2 (or a midi number 0-127), got ' + varS_a);
			}
		}

		return varResult;
	}

	function waveArg(varS_a)
	{
		var varW = WAVES[String(varS_a).toLowerCase()];
		if (!varW)
		{
			fail('unknown wave ' + varS_a + ' (sine tri saw pulse noise chip off)');
		}
		return varW;
	}

	// five stereo positions everywhere: 1 hard left, 2 left, 3 centre, 4 right, 5 hard right
	var PANS = [-1, -0.5, 0, 0.5, 1],
		PANNAME = ['hard left', 'left', 'centre', 'right', 'hard right'];

	function panArg(varV_a)
	{
		return int(varV_a, 'pan (1 hard left, 2 left, 3 centre, 4 right, 5 hard right)', 1, 5);
	}

	// a chip sound has its 16 numbers, and a chip to play it on its own
	function chipFill(objSnd_a)
	{
		if (objSnd_a.wave === 'chip')
		{
			var arrC = objSnd_a.chip instanceof Array ? objSnd_a.chip : [];
			objSnd_a.chip = CHIPNEW.map(function (intD_a, intI_a)
			{
				return Math.round(clamp(arrC[intI_a], 0, CHIPMAX[intI_a], intD_a));
			});
			objSnd_a.on = objSnd_a.on === 'ay' ? 'ay' : 'sid';
		}
		else
		{
			delete objSnd_a.chip;
			delete objSnd_a.on;
		}
	}

	function applyOpts(objSnd_a, arrToks_a, intI_a, varFind_a)
	{
		while (intI_a < arrToks_a.length)
		{
			var strK = arrToks_a[intI_a].toLowerCase();
			if (!(strK in OPTS))
			{
				fail('unknown option ' + arrToks_a[intI_a] + ' (' + Object.keys(OPTS).join(' ') + ')');
			}
			var intN = OPTS[strK];
			var varOff = (strK === 'vib' || strK === 'arp' || strK === 'sweep' || strK === 'vwave' || strK === 'pwave' || strK === 'adsr' || strK === 'voc' || strK === 'pan') && (arrToks_a[intI_a + 1] === 'off' || arrToks_a[intI_a + 1] === '0');
			if (varOff)
			{
				intN = 1;
			}
			if (intI_a + intN > arrToks_a.length - 1)
			{
				fail(strK + ' needs ' + intN + ' value' + (intN > 1 ? 's' : ''));
			}
			var varV = arrToks_a[intI_a + 1],
				varV2 = arrToks_a[intI_a + 2];
			if (strK === 'wave')
			{
				objSnd_a.wave = waveArg(varV);
				chipFill(objSnd_a);
			}
			else if (CHIPFIELDS.indexOf(strK) >= 0)
			{
				if (objSnd_a.wave !== 'chip')
				{
					fail(strK + ' is for a chip sound (snd ' + (objSnd_a.name || 'lead') + ' chip)');
				}
				objSnd_a.chip[CHIPFIELDS.indexOf(strK)] = int(varV, strK, 0, CHIPMAX[CHIPFIELDS.indexOf(strK)]);
			}
			else if (strK === 'on')
			{
				if (varV !== 'ay' && varV !== 'sid')
				{
					fail('on ay|sid (the chip that plays a chip sound on a channel with no chip voice)');
				}
				objSnd_a.on = varV;
			}
			else if (strK === 'note')
			{
				objSnd_a.note = noteArg(varV);
				delete objSnd_a.hz;
			}
			else if (strK === 'hz')
			{
				objSnd_a.hz = num(varV, 'hz', 10, 20000);
			}
			else if (strK === 'duty')
			{
				objSnd_a.duty = num(varV, 'duty', 0.05, 0.95);
			}
			else if (strK === 'a')
			{
				objSnd_a.a = num(varV, 'a (attack seconds)', 0, 4);
			}
			else if (strK === 'h')
			{
				objSnd_a.h = num(varV, 'h (hold seconds)', 0, 4);
			}
			else if (strK === 'd')
			{
				objSnd_a.d = num(varV, 'd (decay seconds)', 0.01, 4);
			}
			else if (strK === 'vol')
			{
				objSnd_a.vol = num(varV, 'vol', 0, 1);
			}
			else if (strK === 'cut')
			{
				if (Number(varV) === 0)
				{
					delete objSnd_a.cut;
				}
				else
				{
					objSnd_a.cut = num(varV, 'cut (lowpass Hz)', 40, 20000);
				}
			}
			else if (strK === 'hp')
			{
				if (Number(varV) === 0)
				{
					delete objSnd_a.hp;
				}
				else
				{
					objSnd_a.hp = num(varV, 'hp (highpass Hz)', 20, 20000);
				}
			}
			else if (strK === 'q')
			{
				objSnd_a.q = num(varV, 'q', 0.1, 30);
			}
			else if (strK === 'sweep')
			{
				if (varOff)
				{
					delete objSnd_a.sweep;
				}
				else
				{
					var arrM = /^([\d.]+)>([\d.]+)$/.exec(varV);
					if (!arrM)
					{
						fail('sweep must be like 150>40 (Hz from>to)');
					}
					objSnd_a.sweep = [Number(arrM[1]), Number(arrM[2])];
				}
			}
			else if (strK === 'vib')
			{
				if (varOff)
				{
					delete objSnd_a.vib;
				}
				else
				{
					objSnd_a.vib = [num(varV, 'vib rate Hz', 0.1, 30), num(varV2, 'vib depth cents', 0, 1200)];
				}
			}
			else if (strK === 'arp')
			{
				if (varOff)
				{
					delete objSnd_a.arp;
				}
				else
				{
					objSnd_a.arp = varV.split(',').map(function (varX_a)
					{
						return int(varX_a, 'arp semitone', -48, 48);
					});
				}
			}
			else if (strK === 'arphz')
			{
				objSnd_a.arpHz = num(varV, 'arphz', 1, 60);
			}
			else if (strK === 'vwave')
			{
				if (varOff)
				{
					delete objSnd_a.vw;
				}
				else
				{
					objSnd_a.vw = parseWave(varV, 'vwave', 0, 1);
				}
			}
			else if (strK === 'pwave')
			{
				if (varOff)
				{
					delete objSnd_a.pw;
				}
				else
				{
					objSnd_a.pw = parseWave(varV, 'pwave', -48, 48);
				}
			}
			else if (strK === 'adsr')
			{
				if (varOff)
				{
					delete objSnd_a.vw;
				}
				else
				{
					var arrQ = varV.split(',');
					if (arrQ.length < 4 || arrQ.length > 5)
					{
						fail('adsr attack,decay,sustain,release[,hold]  e.g. adsr .01,.1,.6,.3  (seconds, seconds, level 0-1, seconds, seconds)');
					}
					objSnd_a.vw = adsrWave(num(arrQ[0], 'adsr attack', 0, MAXWAVE), num(arrQ[1], 'adsr decay', 0, MAXWAVE), num(arrQ[2], 'adsr sustain level', 0, 1), num(arrQ[3], 'adsr release', 0.005, MAXWAVE), arrQ[4] === undefined ? 0 : num(arrQ[4], 'adsr hold', 0, MAXWAVE));
				}
			}
			else if (strK === 'voc')
			{
				if (varOff)
				{
					delete objSnd_a.voc;
				}
				else
				{
					if (String(varV).toLowerCase() === 'mic')
					{
						objSnd_a.voc = 'mic';
					}
					else
					{
						var varVm = varFind_a ? varFind_a(varV) : null;
						if (!varVm)
						{
							fail('voc: no sound ' + varV + ' (sounds lists them)');
						}
						if (varVm.wave !== 'sample')
						{
							fail('voc needs a sample sound as the voice (' + varVm.name + ' is ' + varVm.wave + '); drop an audio file or: snd voice sample');
						}
						if (varVm === objSnd_a)
						{
							fail('a sound cannot be its own voice');
						}
						objSnd_a.voc = varVm.id;
					}
				}
			}
			else if (strK === 'pan')
			{
				if (varOff)
				{
					delete objSnd_a.pan;
				}
				else
				{
					objSnd_a.pan = panArg(varV);
				}
			}
			else if (strK === 'bands')
			{
				objSnd_a.bands = int(varV, 'bands', 4, 32);
			}
			else if (strK === 'hiss')
			{
				objSnd_a.hiss = num(varV, 'hiss (0-1)', 0, 1);
			}
			else if (strK === 'root')
			{
				objSnd_a.root = noteArg(varV);
			}
			else if (strK === 'start')
			{
				objSnd_a.start = num(varV, 'start (seconds into the sample)', 0, 3600);
			}
			else if (strK === 'end')
			{
				if (Number(varV) === 0)
				{
					delete objSnd_a.end;
				}
				else
				{
					objSnd_a.end = num(varV, 'end (seconds into the sample, 0 = to the end)', 0.001, 3600);
				}
			}
			else if (strK === 'loop')
			{
				if (varV !== 'on' && varV !== 'off')
				{
					fail('loop on|off');
				}
				if (varV === 'on')
				{
					objSnd_a.loop = true;
				}
				else
				{
					delete objSnd_a.loop;
				}
			}
			else if (strK === 'rev')
			{
				if (varV !== 'on' && varV !== 'off')
				{
					fail('rev on|off');
				}
				if (varV === 'on')
				{
					objSnd_a.rev = true;
				}
				else
				{
					delete objSnd_a.rev;
				}
			}
			else if (strK === 'cat')
			{
				if (!/^[a-zA-Z]$/.test(varV))
				{
					fail('cat must be one letter A-Z (D = drums, B = bass, L = lead ...)');
				}
				if (varV.toUpperCase() !== objSnd_a.cat)
				{
					objSnd_a.cat = varV.toUpperCase();
					objSnd_a.num = 0;
				}
			}
			intI_a += 1 + intN;
		}
	}

	// ---------------------------------------------------------------- the song
	function newChannel(intId_a)
	{
		return { id: intId_a, len: MAXSTEPS, mute: false, solo: false, vol: 1, pan: 3, steps: {} };
	}

	function newSong()
	{
		var objS = { format: FORMAT, version: VERSION, name: 'untitled', tempo: 125, stepsPerBeat: 4, master: 0.8, sounds: [], pads: [], padCount: 64, pad: 1, seq: [], script: [], tempoMap: [], nextSoundId: 1 };
		objS.pads[0] = padNew(8); // the pad list grows as pads are used; an unused pad is just not there
		return attachChannels(objS);
	}
	// a pad is a whole set of channels (what plays while it is selected); song.channels is always the selected pad's channels
	function padNew(intN_a)
	{
		var objP = { channels: [] };
		for (var intI = 1; intI <= intN_a; intI++)
		{
			objP.channels.push(newChannel(intI));
		}
		return objP;
	}

	function attachChannels(objS_a)
	{
		Object.defineProperty(objS_a, 'channels',
		{
			enumerable: false,
			configurable: true,
			get: function ()
			{
				return this.pads[this.pad - 1].channels;
			},
			set: function (strV_a)
			{
				this.pads[this.pad - 1].channels = strV_a;
			}
		});
		return objS_a;
	}

	function padUsed(objP_a)
	{
		return !!objP_a && objP_a.channels.some(function (objCh_a)
		{
			var varResult;
			var varDone = false;
			for (var strK in objCh_a.steps)
			{
				varResult = true;
				varDone = true;
				break;
			}

			if (!varDone)
			{
				varResult = false;
			}

			return varResult;
		});
	}

	function padCopy(varP_a)
	{
		return JSON.parse(JSON.stringify(varP_a));
	}

	function clamp(varV_a, varLo_a, varHi_a, varD_a)
	{
		var varResult;
		varV_a = Number(varV_a);

		if (isNaN(varV_a))
		{
			varResult = varD_a;
		}
		else
		{
			varResult = Math.max(varLo_a, Math.min(varHi_a, varV_a));
		}

		return varResult;
	}

	function sanitize(objO_a)
	{
		if (!objO_a || objO_a.format !== FORMAT)
		{
			fail('not a JSMM song (format must be "' + FORMAT + '")');
		}
		var objS = newSong();
		objS.name = String(objO_a.name || 'untitled').slice(0, 40);
		objS.tempo = clamp(objO_a.tempo, 30, 300, 125);
		objS.stepsPerBeat = Math.round(clamp(objO_a.stepsPerBeat, 1, 8, 4));
		objS.master = clamp(objO_a.master, 0, 1, 0.8);
		if (objO_a.chipset === 'standard')
		{
			objS.chipset = 'standard';
		}
		objS.sounds = [];
		var intMaxId = 0,
			objSeen = {};
		(objO_a.sounds || []).forEach(function (objX_a)
		{
			if (objX_a && !objSeen[objX_a.id])
			{
				var objSnd = JSON.parse(JSON.stringify(objX_a));
				objSnd.id = Math.round(Number(objX_a.id));
				objSeen[objSnd.id] = 1;
				objSnd.name = String(objX_a.name || 'snd' + objSnd.id).toLowerCase();
				objSnd.wave = WAVES[objX_a.wave] || 'sine';
				chipFill(objSnd);
				objSnd.vol = clamp(objX_a.vol, 0, 1, 0.8);
				objSnd.a = clamp(objX_a.a, 0, 4, 0);
				objSnd.h = clamp(objX_a.h, 0, 4, 0);
				objSnd.d = clamp(objX_a.d, 0.01, 4, 0.2);
				objSnd.note = Math.round(clamp(objX_a.note, 0, 127, 60));
				objSnd.duty = clamp(objX_a.duty, 0.05, 0.95, 0.5);
				var varW = cleanWave(objX_a.vw, 0, 1);
				if (varW)
				{
					objSnd.vw = varW;
				}
				else
				{
					delete objSnd.vw;
				}
				varW = cleanWave(objX_a.pw, -48, 48);
				if (varW)
				{
					objSnd.pw = varW;
				}
				else
				{
					delete objSnd.pw;
				}
				if (objSnd.wave === 'sample')
				{
					objSnd.data = typeof objX_a.data === 'string' ? objX_a.data : '';
					objSnd.file = String(objX_a.file || '').slice(0, 80);
					objSnd.root = Math.round(clamp(objX_a.root, 0, 127, 60));
					objSnd.start = clamp(objX_a.start, 0, 3600, 0);
					objSnd.dur = clamp(objX_a.dur, 0, 36000, 0);
					if (objX_a.end > 0)
					{
						objSnd.end = clamp(objX_a.end, 0.001, 3600, 0);
					}
					else
					{
						delete objSnd.end;
					}
					if (objX_a.loop)
					{
						objSnd.loop = true;
					}
					else
					{
						delete objSnd.loop;
					}
					if (objX_a.rev)
					{
						objSnd.rev = true;
					}
					else
					{
						delete objSnd.rev;
					}
				}
				if (objX_a.pan !== undefined && objX_a.pan !== null)
				{
					objSnd.pan = Math.round(clamp(objX_a.pan, 1, 5, 3));
				}
				else
				{
					delete objSnd.pan;
				}
				if (objX_a.voc === 'mic')
				{
					objSnd.voc = 'mic';
					objSnd.bands = Math.round(clamp(objX_a.bands, 4, 32, 16));
					objSnd.hiss = clamp(objX_a.hiss, 0, 1, 0.4);
				}
				else if (objX_a.voc)
				{
					objSnd.voc = Math.round(Number(objX_a.voc));
					objSnd.bands = Math.round(clamp(objX_a.bands, 4, 32, 16));
					objSnd.hiss = clamp(objX_a.hiss, 0, 1, 0.4);
				}
				intMaxId = Math.max(intMaxId, objSnd.id);
				objS.sounds.push(objSnd);
			}
		});
		objS.sounds.forEach(function (objX_a)
		{
			if (objX_a.voc && objX_a.voc !== 'mic')
			{
				var varVm = objS.sounds.filter(function (objY_a)
				{
					return objY_a.id === objX_a.voc && objY_a.wave === 'sample' && objY_a !== objX_a;
				})[0];
				if (!varVm)
				{
					delete objX_a.voc;
					delete objX_a.bands;
					delete objX_a.hiss;
				}
			}
		});
		objS.sounds.forEach(function (objX_a)
		{
			if (!/^[A-Z]$/.test(String(objX_a.cat)))
			{
				objX_a.cat = defaultCat(objX_a.name);
			}
			var intN = Math.round(Number(objX_a.num));
			var varDup = objS.sounds.some(function (objY_a)
			{
				return objY_a !== objX_a && objY_a.cat === objX_a.cat && objY_a.num === intN && objS.sounds.indexOf(objY_a) < objS.sounds.indexOf(objX_a);
			});
			objX_a.num = (intN >= 1 && !varDup) ? intN : 0;
		});
		objS.sounds.forEach(function (objX_a)
		{
			if (!objX_a.num)
			{
				objX_a.num = freeNum(objS.sounds, objX_a.cat, objX_a);
			}
		});
		objS.nextSoundId = Math.max(intMaxId + 1, Math.round(Number(objO_a.nextSoundId) || 1));

		function sanChannels(varArr_a)
		{
			var arrOut = [];
			(varArr_a || []).slice(0, MAXCH).forEach(function (objC_a, varI_a)
			{
				var objCh = newChannel(varI_a + 1);
				objCh.len = Math.round(clamp(objC_a && objC_a.len, 1, MAXSTEPS, MAXSTEPS));
				objCh.mute = !!(objC_a && objC_a.mute);
				objCh.solo = !!(objC_a && objC_a.solo);
				objCh.vol = clamp(objC_a && objC_a.vol, 0, 1, 1);
				objCh.pan = Math.round(clamp(objC_a && objC_a.pan, 1, 5, 3));
				if (objC_a && CHIPVOICES.indexOf(objC_a.chip) >= 0)
				{
					objCh.chip = objC_a.chip;
				}
				Object.keys((objC_a && objC_a.steps) || {}).forEach(function (varK_a)
				{
					var intP = Math.round(Number(varK_a));
					if (intP >= 1 && intP <= MAXSTEPS)
					{
						objCh.steps[intP] = objC_a.steps[varK_a];
					}
				});
				arrOut.push(objCh);
			});
			return arrOut;
		}
		if (objO_a.pads instanceof Array)
		{
			objS.pads = [];
			objO_a.pads.slice(0, MAXSLOTS).forEach(function (objP_a, varI_a)
			{
				if (objP_a && objP_a.channels && objP_a.channels.length)
				{
					objS.pads[varI_a] = { channels: sanChannels(objP_a.channels) };
					if (objP_a.name)
					{
						objS.pads[varI_a].name = String(objP_a.name).slice(0, 16);
					}
				}
			});
		}
		else if (objO_a.channels && objO_a.channels.length)
		{
			objS.pads[0] = { channels: sanChannels(objO_a.channels) };
		} // a song from before pads: its channels are pad 1
		objS.padCount = Math.round(clamp(objO_a.padCount, 64, MAXPADS, 64));
		while (objS.padCount < objS.pads.length && objS.pads[objS.pads.length - 1] === undefined)
		{
			objS.pads.length--;
		}
		objS.padCount = Math.max(objS.padCount, objS.pads.length);
		objS.pad = Math.round(clamp(objO_a.pad, 1, objS.padCount, 1));
		if (!objS.pads[objS.pad - 1])
		{
			objS.pads[objS.pad - 1] = padNew(8);
		}
		objS.seq = (objO_a.seq instanceof Array ? objO_a.seq : []).slice(0, MAXSEQ).map(function (objX_a)
		{
			return { pad: Math.round(clamp(objX_a && objX_a.pad, 1, objS.padCount, 1)), loops: Math.round(clamp(objX_a && objX_a.loops, 1, 64, 1)) };
		});
		objS.tempoMap = (Array.isArray(objO_a.tempoMap) ? objO_a.tempoMap : []).slice(0, 16384).map(function (arrEvent_a)
		{
			return [Math.max(0, Math.round(Number(arrEvent_a[0]) || 0)), Math.min(300, Math.max(30, Number(arrEvent_a[1]) || 120))];
		}).sort(function (arrA_a, arrB_a)
		{
			return arrA_a[0] - arrB_a[0];
		});
		objS.script = (objO_a.script || []).map(function (objEvent_a)
		{
			return { tick: Math.max(0, Math.round(Number(objEvent_a.tick) || 0)), user: String(objEvent_a.user || 'me'), cmd: String(objEvent_a.cmd || '') };
		});
		return objS;
	}

	function memStorage()
	{
		var objM = {};
		return {
			get: function (strK_a)
			{
				return strK_a in objM ? objM[strK_a] : null;
			},
			set: function (strK_a, strV_a)
			{
				objM[strK_a] = String(strV_a);
			},
			del: function (strK_a)
			{
				delete objM[strK_a];
			},
			keys: function ()
			{
				return Object.keys(objM);
			}
		};
	}

	// a step's cell: a plain sound id (normal velocity), or { s: id, n: midiNote, v: velocity }
	function cellMake(intId_a, varNote_a, varVel_a, varPan_a)
	{
		var varResult;

		if (varNote_a === undefined && (varVel_a === undefined || varVel_a === DEFVEL) && varPan_a === undefined)
		{
			varResult = intId_a;
		}
		else
		{
			var objC = { s: intId_a };
			if (varNote_a !== undefined)
			{
				objC.n = varNote_a;
			}
			if (varVel_a !== undefined && varVel_a !== DEFVEL)
			{
				objC.v = varVel_a;
			}
			if (varPan_a !== undefined)
			{
				objC.p = varPan_a;
			}
			varResult = objC;
		}

		return varResult;
	}
	// where a hit sits: the note's own pan, else the sound's, else its channel's, else centre (1-5)
	function panOf(objCell_a, objSnd_a, objCh_a)
	{
		var varP = (typeof objCell_a === 'object' && objCell_a.p !== undefined) ? objCell_a.p : (objSnd_a && objSnd_a.pan !== undefined ? objSnd_a.pan : (objCh_a && objCh_a.pan !== undefined ? objCh_a.pan : 3));
		return Math.min(5, Math.max(1, Math.round(varP)));
	}
	Engine.panOf = panOf;

	function cellId(objC_a)
	{
		return typeof objC_a === 'object' ? objC_a.s : objC_a;
	}

	// ---------------------------------------------------------------- the engine
	function midiNew() // a player's settings (0: the sound and channel selected on the screen)
	{
		return { ref: 'all', mode: 'jam', sound: 0, from: 0, to: 0, step: 1, first: 0, launch: [], user: '', last: 0 };
	}

	function Engine(objOpts_a)
	{
		objOpts_a = objOpts_a || {};
		this.storage = objOpts_a.storage || memStorage();
		this.song = newSong();
		this.tick = 0; // the step that plays next
		this.playing = true;
		this.rec = null; // { start: tick }
		this.pending = []; // replay: { due, cmd, user }
		this.replayLoop = null; // { base, length }
		this.tempoBase = null; // the song's own tempo while a tempo map is steering it
		this.stopGen = 0; // counts stop / rewind / song play, so the player can cut sounds still ringing
		this.mic = { on: false, rec: false, monitor: 0, pan: 3, gain: 3, level: 0, sync: false, testing: false }; // the live input; the page sets it, it is not part of the song
		this.keys = { on: false, sound: 0, ch: 1, step: 1, oct: 4 }; // note entry from the keyboard (not part of the song)
		this.midi = { on: false, devices: [], players: { all: midiNew() }, held: {}, skip: {}, count: 0 }; // MIDI devices and who plays what (not part of the song)
		this.liveOn = false; // live mode: the song's sequence is a timeline you can queue onto and edit while it plays
		this.playPad = 0; // in live mode, the pad that is sounding now (the selected pad is only what you edit)
		this.pinned = false; // true after pad <n> / song stop: play loops the pad instead of running the song
		this.songMode = null; // { pos, left, once } while the song (the pad sequence) plays
		this.user = 'me';
		this.rev = 1; // changes whenever the song does (the UI redraws on it)
		this.onAction = function () {};
		this.onLog = function () {};
		this._ev = null;
	}
	Engine.MAXSTEPS = MAXSTEPS;
	Engine.CHIPVOICES = CHIPVOICES;
	Engine.CHIPNEW = CHIPNEW;
	Engine.noteToMidi = noteToMidi;
	Engine.midiToNote = midiToNote;
	Engine.PRESETS = PRESETS;
	Engine.sanitize = sanitize;
	Engine.cellId = cellId;
	Engine.soundCode = soundCode;
	Engine.commandList = function ()
	{
		var objSeen = {},
			arrOut = [];
		Object.keys(COMMANDS).forEach(function (varK_a)
		{
			var varH = COMMANDS[varK_a];
			if (!objSeen[varH.name])
			{
				objSeen[varH.name] = 1;
				arrOut.push({ name: varH.name, usage: varH.usage, help: varH.help });
			}
		});
		return arrOut.sort(function (objA_a, objB_a)
		{
			return objA_a.name < objB_a.name ? -1 : 1;
		});
	};
	Engine.padUsed = padUsed;
	Engine.MAXPADS = MAXPADS;
	Engine.soundCurves = soundCurves;
	Engine.sortedSounds = sortedSounds;

	var m_varP = Engine.prototype;

	m_varP.stepDuration = function ()
	{
		return 60 / this.song.tempo / this.song.stepsPerBeat;
	};
	m_varP.toJSON = function ()
	{
		return this.song;
	};
	m_varP.fromJSON = function (objO_a)
	{
		this.song = sanitize(objO_a);
		this.songMode = null;
		this.pinned = false;
		this.rev++;
		this.rec = null;
		this.pending = [];
		this.replayLoop = null;
	};

	m_varP.findSound = function (strRef_a)
	{
		var varResult;
		var varDone = false;
		var arrS = this.song.sounds,
			intI;

		if (/^[a-zA-Z]\d+$/.test(strRef_a))
		{
			var strCd = String(strRef_a).toUpperCase();
			for (intI = 0; intI < arrS.length; intI++)
			{
				if (soundCode(arrS[intI]) === strCd)
				{
					varResult = arrS[intI];
					varDone = true;
					break;
				}
			}

			if (!varDone)
			{
				varResult = null;
			}
		}
		else
		{
			if (/^\d+$/.test(strRef_a))
			{
				for (intI = 0; intI < arrS.length; intI++)
				{
					if (arrS[intI].id === Number(strRef_a))
					{
						varResult = arrS[intI];
						varDone = true;
						break;
					}
				}

				if (!varDone)
				{
					varResult = null;
				}
			}
			else
			{
				var strN = String(strRef_a).toLowerCase();
				for (intI = 0; intI < arrS.length; intI++)
				{
					if (arrS[intI].name === strN)
					{
						varResult = arrS[intI];
						varDone = true;
						break;
					}
				}

				if (!varDone)
				{
					varResult = null;
				}
			}
		}

		return varResult;
	};
	// ---- samples. The engine only keeps the bytes (base64 of the original file, full quality); the browser decodes them.
	// a sound name from a file name: 'My Kick (2).wav' -> my_kick_2, always valid and never taken
	m_varP.sampleName = function (strFile_a)
	{
		var strN = String(strFile_a || 'sample').replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
		if (!/^[a-z]/.test(strN))
		{
			strN = 's' + strN;
		}
		strN = strN.slice(0, 12).replace(/_+$/, '') || 'sample';
		if (/^[a-z][0-9]+$/.test(strN))
		{
			strN += '_';
		}
		var varBase = strN,
			intI = 1;
		while (this.findSound(strN))
		{
			intI++;
			strN = varBase.slice(0, 12 - String(intI).length) + intI;
		}
		return strN;
	};
	// a dropped file becomes a sound: name from the file, category from the name (kick snare hat clap tom drum -> D), the next free number in it
	m_varP.addSample = function (strFile_a, strB64_a, varDur_a)
	{
		var varName = this.sampleName(strFile_a),
			strCat = /kick|snare|hat|clap|tom|drum|perc|cymbal|crash|ride|rim|stick|shaker|cowbell|bd|sd|hh/.test(varName) ? 'D' : defaultCat(varName);
		var objSnd = { wave: 'sample', note: 60, root: 60, duty: 0.5, a: 0, h: 0, d: 0.2, vol: 0.9, start: 0, dur: varDur_a || 0, data: strB64_a, file: String(strFile_a || '').slice(0, 80), cat: strCat, num: 0, name: varName, id: this.song.nextSoundId++ };
		objSnd.num = freeNum(this.song.sounds, strCat, null);
		this.song.sounds.push(objSnd);
		this.rev++;
		return objSnd;
	};
	// the picker answered for an existing (empty) sample sound
	m_varP.setSample = function (intId_a, strFile_a, varB64_a, varDur_a)
	{
		var varResult;
		var varSnd = this.findSound(String(intId_a));

		if (!varSnd || varSnd.wave !== 'sample')
		{
			varResult = null;
		}
		else
		{
			varSnd.data = varB64_a;
			varSnd.file = String(strFile_a || '').slice(0, 80);
			varSnd.dur = varDur_a || 0;
			this.rev++;
			varResult = varSnd;
		}

		return varResult;
	};
	// the song as text pieces for a file: each sample's data is its own piece, so a song of many megabytes is never one giant string
	m_varP.exportData = function ()
	{
		var arrResult2;
		var arrDatas = [],
			strTxt = JSON.stringify(this.song, function (strK_a, strV_a)
			{
				var m_strResult;

				if (strK_a === 'data' && typeof strV_a === 'string' && strV_a.length > 1000)
				{
					arrDatas.push(strV_a);
					m_strResult = '@@JSMMDATA' + (arrDatas.length - 1) + '@@';
				}
				else
				{
					m_strResult = strV_a;
				}

				return m_strResult;
			}, 1);

		if (!arrDatas.length)
		{
			arrResult2 = [strTxt];
		}
		else
		{
			var arrParts = strTxt.split(/"@@JSMMDATA(\d+)@@"/),
				arrOut = [],
				intI;
			for (intI = 0; intI < arrParts.length; intI++)
			{
				if (intI % 2 === 0)
				{
					arrOut.push(arrParts[intI]);
				}
				else
				{
					arrOut.push('"', arrDatas[Number(arrParts[intI])], '"');
				}
			}
			arrResult2 = arrOut;
		}

		return arrResult2;
	};
	m_varP.voiceOf = function (objSnd_a)
	{
		var varResult;
		var varDone = false;

		if (!objSnd_a || !objSnd_a.voc)
		{
			varResult = undefined;
		}
		else
		{
			if (objSnd_a.voc === 'mic')
			{
				varResult = 'mic';
			}
			else
			{
				var arrL = this.song.sounds;
				for (var intI = 0; intI < arrL.length; intI++)
				{
					if (arrL[intI].id === objSnd_a.voc)
					{
						varResult = arrL[intI];
						varDone = true;
						break;
					}
				}

				if (!varDone)
				{
					varResult = undefined;
				}
			}
		}

		return varResult;
	};
	m_varP.needSound = function (varRef_a)
	{
		var varS = this.findSound(varRef_a);
		if (!varS)
		{
			fail('no sound ' + varRef_a + ' (sounds lists them)');
		}
		return varS;
	};
	m_varP.needChan = function (varRef_a)
	{
		var varN = int(varRef_a, 'channel', 1, this.song.channels.length);
		return this.song.channels[varN - 1];
	};

	// one tick: run due replay commands, then return what plays on this step
	// the song is a sequence of pads: at every 64 steps move on to the next pad (or stay for its loops). false = the song ended (once)
	// the tempo map: [step, bpm] pairs, step counted from the start of song play. It sets the tempo as the song runs and gives the song's own back afterwards.
	m_varP._tempoStep = function (intT_a)
	{
		var arrM = this.song.tempoMap,
			intLo = 0,
			intHi = arrM.length - 1,
			intK = -1;
		while (intLo <= intHi)
		{
			var intMid = (intLo + intHi) >> 1;
			if (arrM[intMid][0] <= intT_a)
			{
				intK = intMid;
				intLo = intMid + 1;
			}
			else
			{
				intHi = intMid - 1;
			}
		}
		if (this.tempoBase === null)
		{
			this.tempoBase = this.song.tempo;
		}
		if (intK >= 0)
		{
			this.song.tempo = arrM[intK][1];
		}
	};
	// the channels that sound now: normally the selected pad; in live mode the pad the timeline is on, whatever is selected for editing
	m_varP.playChannels = function ()
	{
		var varResult;
		var objS = this.song;

		if (this.liveOn && this.songMode && this.songMode.live && objS.pads[this.playPad - 1])
		{
			varResult = objS.pads[this.playPad - 1].channels;
		}
		else
		{
			varResult = objS.channels;
		}

		return varResult;
	};
	m_varP.playPadNum = function ()
	{
		return (this.liveOn && this.songMode && this.songMode.live && this.playPad) ? this.playPad : this.song.pad;
	};
	m_varP._tempoRestore = function ()
	{
		if (this.tempoBase !== null)
		{
			this.song.tempo = this.tempoBase;
			this.tempoBase = null;
		}
	};
	m_varP._songAdvance = function ()
	{
		var varResult;
		var varDone = false;
		var varM = this.songMode,
			arrSeq = this.song.seq;

		if (varM.live && this.liveOn)
		{
			// live: the pads play in number order, one pass of 64 steps each, on and on. An empty pad is silence
			varM.pos = (varM.pos + 1 < this.song.padCount) ? varM.pos + 1 : 0; // the row is padCount pads long (64 to start, one more for every queue, add or dup); at its end it starts again
			this.playPad = varM.pos + 1;
			if (!this.song.pads[varM.pos])
			{
				this.song.pads[varM.pos] = padNew(this.song.channels.length);
			}
			this.rev++;
			varResult = true;
		}
		else
		{
			if (!arrSeq.length)
			{
				this.songMode = null;
				varResult = true;
			}
			else
			{
				if (varM.live)
				{
					if (varM.left > 0)
					{
						varM.left--;
						varResult = true;
					}
					else
					{
						if (varM.pos + 1 < arrSeq.length)
						{
							varM.pos++;
						}
						else if (varM.pos < 0 || varM.pos >= arrSeq.length)
						{
							varM.pos = arrSeq.length - 1;
						}
						varM.left = arrSeq[varM.pos].loops - 1;
						this.playPad = arrSeq[varM.pos].pad;
						if (!this.song.pads[this.playPad - 1])
						{
							this.song.pads[this.playPad - 1] = padNew(this.song.channels.length);
						}
						this.rev++;
						varResult = true;
					}
				}
				else
				{
					if (varM.left > 0)
					{
						varM.left--;
						varResult = true;
					}
					else
					{
						varM.pos++;
						if (varM.pos >= arrSeq.length)
						{
							if (varM.once)
							{
								this._tempoRestore();
								this.songMode = null;
								this.playing = false;
								this.rev++;
								varResult = false;
								varDone = true;
							}

							if (!varDone)
							{
								varM.pos = 0;
							}
						}

						if (!varDone)
						{
							varM.left = arrSeq[varM.pos].loops - 1;
							this._selectPad(arrSeq[varM.pos].pad);
							varResult = true;
						}
					}
				}
			}
		}

		return varResult;
	};
	m_varP._selectPad = function (intN_a)
	{
		var objS = this.song;
		if (!objS.pads[intN_a - 1])
		{
			objS.pads[intN_a - 1] = padNew(objS.channels.length);
		}
		objS.pad = intN_a;
		this.rev++;
	};
	m_varP.stepTick = function ()
	{
		var objResult;
		var varT = this.tick,
			varSelf = this;
		if (this.songMode && this.song.tempoMap.length)
		{
			this._tempoStep(varT);
		}
		else
		{
			this._tempoRestore();
		}

		if (this.songMode && varT % MAXSTEPS === 0 && !this._songAdvance())
		{
			objResult = { tick: varT, events: [], chips: {}, plus: this.song.chipset !== 'standard' };
		}
		else
		{
			if (varT % MAXSTEPS === 0 && this.mic.rec && this.mic.sync)
			{
				this._micBoundary();
			}
			this._ev = [];
			while (this.pending.length && this.pending[0].due <= varT)
			{
				var varP = this.pending.shift();
				var arrR = this.exec(varP.cmd, varP.user, { replay: true });
				if (!arrR.ok)
				{
					this.onLog('replay: ' + varP.cmd + ' -> ' + arrR.out.join(' '));
				}
			}
			if (this.replayLoop && !this.pending.length)
			{
				this._queueReplay(this.replayLoop.base + this.replayLoop.length);
			}
			var varEvents = this._ev;
			this._ev = null;
			var objSong = this.song,
				objChans = this.playChannels(),
				objChips = {},
				varAnySolo = objChans.some(function (objC_a)
				{
					return objC_a.solo;
				});
			objChans.forEach(function (objC_a)
			{
				if (objC_a.chip)
				{
					objChips[objC_a.chip] = { gain: (!objC_a.mute && (!varAnySolo || objC_a.solo)) ? objC_a.vol : 0, pan: panOf(undefined, null, objC_a) };
				}
				if (!objC_a.mute && (!varAnySolo || objC_a.solo))
				{
					var varCell = objC_a.steps[(varT % objC_a.len) + 1];

					if (varCell !== undefined && varSelf.midi.skip[varT + ' ' + objC_a.id])
					{
						varCell = undefined; // just played by hand
					}

					if (varCell !== undefined)
					{
						var varSnd = varSelf.findSound(String(cellId(varCell)));

						if (varSnd)
						{
							var varNote = typeof varCell === 'object' ? varCell.n : undefined;
							var varVel = (typeof varCell === 'object' && varCell.v !== undefined ? varCell.v : DEFVEL) * objC_a.vol;
							varEvents.push({ ch: objC_a.id, sound: varSnd, note: varNote, vel: varVel, mod: varSelf.voiceOf(varSnd), pan: panOf(varCell, varSnd, objC_a), chip: objC_a.chip, v: typeof varCell === 'object' && varCell.v !== undefined ? varCell.v : DEFVEL });
						}
					}
				}
			});
			this.midi.skip = {};
			this.tick++;
			objResult = { tick: varT, events: varEvents, chips: objChips, plus: objSong.chipset !== 'standard' };
		}

		return objResult;
	};

	// recording while the song plays: at each pad boundary the voice heard so far is cut and belongs to the pad that just played
	m_varP._micBoundary = function ()
	{
		var intPad = this.playPadNum();
		if (this._recPad)
		{
			this.emit({ type: 'mic', op: 'cut', pad: this._recPad });
		}
		else
		{
			this.emit({ type: 'mic', op: 'begin' });
		}
		this._recPad = intPad;
	};
	m_varP._queueReplay = function (varBase_a)
	{
		var arrSc = this.song.script.slice().sort(function (objA_a, objB_a)
		{
			return objA_a.tick - objB_a.tick;
		});
		var varMax = arrSc.length ? arrSc[arrSc.length - 1].tick : 0;
		this.pending = arrSc.map(function (objEvent_a)
		{
			return { due: varBase_a + objEvent_a.tick, cmd: objEvent_a.cmd, user: objEvent_a.user };
		});
		if (this.replayLoop)
		{
			this.replayLoop.base = varBase_a;
			this.replayLoop.length = Math.max(MAXSTEPS, Math.ceil((varMax + 1) / MAXSTEPS) * MAXSTEPS);
		}
	};

	m_varP.emit = function (objA_a)
	{
		if (objA_a.type === 'hit' && this._ev)
		{
			this._ev.push({ ch: 0, sound: objA_a.sound, note: objA_a.note, vel: objA_a.vel, mod: this.voiceOf(objA_a.sound), pan: objA_a.pan !== undefined ? objA_a.pan : panOf(undefined, objA_a.sound, null) });
		}
		else
		{
			this.onAction(objA_a);
		}
	};

	// run a line (commands separated by ;) - returns { ok, out: [lines], page: [lines] | null }
	m_varP.exec = function (strLine_a, strUser_a, objOpts_a)
	{
		var arrParts = String(strLine_a).split(';'),
			objRes = { ok: true, out: [], page: null },
			varSelf = this;
		arrParts.forEach(function (strPart_a)
		{
			strPart_a = strPart_a.trim();

			if (strPart_a && objRes.ok)
			{
				var varR = varSelf._exec1(strPart_a, strUser_a || varSelf.user, objOpts_a || {});
				objRes.out = objRes.out.concat(varR.out);
				if (varR.page)
				{
					objRes.page = varR.page;
				}
				if (!varR.ok)
				{
					objRes.ok = false;
				}
			}
		});
		return objRes;
	};

	m_varP._exec1 = function (strLine_a, varUser_a, objOpts_a)
	{
		var objResult;
		var varDone = false;
		var arrToks = strLine_a.split(/\s+/),
			strName = arrToks[0].toLowerCase();
		var varH = COMMANDS[strName];
		var objRes = { ok: true, out: [], page: null };

		if (!varH)
		{
			objResult = { ok: false, out: ['unknown command ' + arrToks[0] + ' (help lists them)'], page: null };
		}
		else
		{
			var objCtx = {
				out: function (strS_a)
				{
					objRes.out.push(strS_a);
				},
				page: function (arrLines_a)
				{
					objRes.page = arrLines_a;
				},
				self: this
			};
			this._payload = objOpts_a.payload || null; // file data that rides along with a command (sample bytes, a song file): the command line names the file, the bytes come from the picker or the drop
			try
			{
				varH.fn.call(this, arrToks.slice(1), objCtx);
			}
			catch (objErr)
			{
				if (objErr instanceof CmdError)
				{
					objResult = { ok: false, out: ['error: ' + objErr.message], page: null };
					varDone = true;
				}

				if (!varDone)
				{
					throw objErr;
				}
			}
			finally
			{
				this._payload = null;
			}

			if (!varDone)
			{
				if (varH.mut)
				{
					this.rev++;
				}
				if (this.rec && !objOpts_a.replay && (varH.rec === undefined ? varH.mut : varH.rec))
				{
					this.song.script.push({ tick: Math.max(0, this.tick - this.rec.start), user: varUser_a, cmd: strLine_a });
				}
				objResult = objRes;
			}
		}

		return objResult;
	};

	// ---------------------------------------------------------------- the command set
	var COMMANDS = {};

	function cmd(strNames_a, strUsage_a, strHelp_a, varMut_a, varFn_a, varRec_a)
	{
		strNames_a.split(' ').forEach(function (varN_a)
		{
			COMMANDS[varN_a] = { name: strNames_a.split(' ')[0], usage: strUsage_a, help: strHelp_a, mut: varMut_a, fn: varFn_a, rec: varRec_a };
		});
	}

	function chanList(objSelf_a, arrArgs_a, intFrom_a)
	{
		var arrResult;
		var arrR = [],
			intI;

		if (arrArgs_a[intFrom_a] === 'all')
		{
			for (intI = 0; intI < objSelf_a.song.channels.length; intI++)
			{
				arrR.push(objSelf_a.song.channels[intI]);
			}
			arrResult = arrR;
		}
		else
		{
			if (arrArgs_a.length <= intFrom_a)
			{
				fail('which channel? (a number, a list, or all)');
			}
			for (intI = intFrom_a; intI < arrArgs_a.length; intI++)
			{
				arrR.push(objSelf_a.needChan(arrArgs_a[intI]));
			}
			arrResult = arrR;
		}

		return arrResult;
	}

	function soundNames(varSelf_a, arrIds_a)
	{
		return arrIds_a.map(function (varId_a)
		{
			var varS = varSelf_a.findSound(String(varId_a));
			return varS ? varS.name : '?';
		});
	}

	function stepText(varSelf_a, objCh_a)
	{
		var strOut = '';
		for (var intP = 1; intP <= objCh_a.len; intP++)
		{
			var varC = objCh_a.steps[intP];
			if (varC === undefined)
			{
				strOut += '.';
			}
			else if (typeof varC === 'object' && varC.n !== undefined)
			{
				strOut += '[' + midiToNote(varC.n) + ']';
			}
			else if (typeof varC === 'object' && varC.v !== undefined)
			{
				strOut += varC.v >= 1 ? 'X' : (varC.v < 0.6 ? 'o' : 'x');
			}
			else
			{
				strOut += 'x';
			}
		}
		return strOut;
	}

	function sortedSounds(arrList_a)
	{
		return arrList_a.slice().sort(function (objX_a, objY_a)
		{
			return objX_a.cat < objY_a.cat ? -1 : (objX_a.cat > objY_a.cat ? 1 : objX_a.num - objY_a.num);
		});
	}

	function fmtSound(objS_a, arrList_a)
	{
		var strT = soundCode(objS_a) + ' ' + objS_a.name + ' ' + objS_a.wave;
		if (objS_a.wave === 'sample')
		{
			strT += ' "' + (objS_a.file || '?') + '" ' + (objS_a.data ? (objS_a.dur ? objS_a.dur.toFixed(2) + 's' : 'loaded') : 'EMPTY (drop a file on the screen or: sample ' + objS_a.name + ')') + ' root ' + midiToNote(objS_a.root === undefined ? 60 : objS_a.root);
			if (objS_a.start)
			{
				strT += ' start ' + objS_a.start;
			}
			if (objS_a.end)
			{
				strT += ' end ' + objS_a.end;
			}
			if (objS_a.loop)
			{
				strT += ' loop on';
			}
			if (objS_a.rev)
			{
				strT += ' rev on';
			}
			strT += ' vol ' + objS_a.vol;
		}
		else
		{
			strT += objS_a.hz ? ' ' + objS_a.hz + 'Hz' : ' ' + midiToNote(objS_a.note);
			if (objS_a.wave === 'pulse')
			{
				strT += ' duty ' + objS_a.duty;
			}
			if (objS_a.pan !== undefined)
			{
				strT += ' pan ' + objS_a.pan;
			}
			if (objS_a.wave === 'chip')
			{
				strT += ' on ' + objS_a.on + CHIPFIELDS.map(function (strF_a, intI_a)
				{
					return ' ' + strF_a + ' ' + objS_a.chip[intI_a];
				}).join('');
			}
			else if (objS_a.wave !== 'off')
			{
				strT += ' a ' + objS_a.a + ' h ' + objS_a.h + ' d ' + objS_a.d;
			}
			strT += ' vol ' + objS_a.vol;
			if (objS_a.sweep)
			{
				strT += ' sweep ' + objS_a.sweep[0] + '>' + objS_a.sweep[1];
			}
			if (objS_a.cut)
			{
				strT += ' cut ' + objS_a.cut;
			}
			if (objS_a.hp)
			{
				strT += ' hp ' + objS_a.hp;
			}
			if (objS_a.vib)
			{
				strT += ' vib ' + objS_a.vib[0] + ' ' + objS_a.vib[1];
			}
			if (objS_a.vw)
			{
				strT += ' vwave ' + objS_a.vw.map(function (arrP_a)
				{
					return arrP_a[0] + ':' + arrP_a[1];
				}).join(',');
			}
			if (objS_a.pw)
			{
				strT += ' pwave ' + objS_a.pw.map(function (arrP_a)
				{
					return arrP_a[0] + ':' + arrP_a[1];
				}).join(',');
			}
			if (objS_a.arp)
			{
				strT += ' arp ' + objS_a.arp.join(',') + (objS_a.arpHz ? ' arphz ' + objS_a.arpHz : '');
			}
		}
		if (objS_a.voc === 'mic')
		{
			strT += ' voc mic bands ' + (objS_a.bands || 16) + ' hiss ' + (objS_a.hiss === undefined ? 0.4 : objS_a.hiss);
		}
		else if (objS_a.voc)
		{
			var varVm = (arrList_a || []).filter(function (objX_a)
			{
				return objX_a.id === objS_a.voc;
			})[0];
			strT += ' voc ' + (varVm ? varVm.name : '#' + objS_a.voc) + ' bands ' + (objS_a.bands || 16) + ' hiss ' + (objS_a.hiss === undefined ? 0.4 : objS_a.hiss);
		}
		return strT;
	}

	function validName(strN_a)
	{
		if (!/^[a-zA-Z][a-zA-Z0-9_]{0,11}$/.test(strN_a || ''))
		{
			fail('a sound name starts with a letter, letters/digits/_ only, up to 12 long');
		}
		if (/^[a-zA-Z][0-9]+$/.test(strN_a))
		{
			fail('a name like ' + strN_a + ' looks like a sound code (D1 = category D, number 1); pick another name');
		}
		return strN_a.toLowerCase();
	}

	cmd('help ?', 'help [command]', 'list the commands, or explain one', false, function (arrA_a, objC_a)
	{
		if (arrA_a[0])
		{
			var varH = COMMANDS[arrA_a[0].toLowerCase()];
			if (!varH)
			{
				fail('no command ' + arrA_a[0]);
			}
			objC_a.page([varH.usage, '', varH.help]);
		}
		else
		{
			var objSeen = {},
				arrLines = ['JSMM commands  (steps and channels count from 1; Esc closes this page)', ''];
			Object.keys(COMMANDS).forEach(function (varK_a)
			{
				var varH = COMMANDS[varK_a];

				if (!objSeen[varH.name])
				{
					objSeen[varH.name] = 1;
					arrLines.push(('  ' + varH.usage + '                                        ').slice(0, 44) + varH.help);
				}
			});
			arrLines.push('');
			arrLines.push('Several commands on one line: separate with ;   Up/Down = history, Tab = complete.');
			arrLines.push('Pattern letters: x normal, X accent, o soft, . rest.  Notes like C4 F#3 Bb2.');
			objC_a.page(arrLines);
		}
	});

	cmd('demo', 'demo', 'load a small example song by running its commands', false, function (varA_a, objC_a)
	{
		var varSelf = this;
		['new', 'name demo', 'tempo 124', 'snd kick', 'snd snare', 'snd hat', 'snd bass', 'snd lead',
			'ch 1 kick every 4', 'ch 2 snare every 8 5', 'ch 3 hat every 2 2 vel 0.45',
			'pat 4 bass C2 . C2 . . C2 . G1 C2 . C2 . . C2 . A1',
			'pat 5 lead C4 . E4 . G4 . E4 . A4 . G4 . E4 . D4 .', 'mute 5'].forEach(function (varL_a)
		{
			varSelf.exec(varL_a, 'demo');
		});
		objC_a.out('demo loaded: 5 sounds on 5 channels (lead is muted: unmute 5)');
	}, false);

	cmd('status', 'status', 'song, tempo, position, recording', false, function (varA_a, objC_a)
	{
		var objS = this.song;
		objC_a.out(objS.name + ': ' + objS.tempo + ' BPM, ' + objS.stepsPerBeat + ' steps/beat, pad ' + objS.pad + ', ' + objS.channels.length + ' channels, ' + objS.sounds.length + ' sounds, tick ' + this.tick + (this.playing ? ' playing' : ' stopped') +
			(this.rec ? ', RECORDING (' + objS.script.length + ' lines)' : '') + (this.pending.length ? ', replaying' : '') + ', user ' + this.user);
	}, false);

	cmd('new clearsong', 'new', 'empty song (sounds, channels and script cleared)', true, function (varA_a, varC_a)
	{
		this.song = newSong();
		this.songMode = null;
		this.pinned = false;
		this.tick = 0;
		this.rec = null;
		this.pending = [];
		this.replayLoop = null;
	}, false);
	cmd('sample', 'sample <sound> | add <file> <seconds> | set <sound> <file> <seconds>', 'choose an audio file (wav mp3 ogg flac) for a sample sound, or drop audio files on the screen. add / set are what the file picker, a drop and a mic take send: they carry the file bytes with them, so they only work from the picker or a drop', true, function (arrA_a, objC_a)
	{
		var strSub = (arrA_a[0] || '').toLowerCase();

		if (strSub === 'add' || strSub === 'set')
		{
			var varSnd0 = strSub === 'set' ? this.needSound(arrA_a[1]) : null,
				varP = this._payload,
				intO = strSub === 'set' ? 2 : 1;
			if (!varP || typeof varP.data !== 'string')
			{
				fail('sample ' + strSub + ' needs a file: use  sample <sound>  to pick one, or drop it on the screen');
			}
			var varDur = num(arrA_a[intO + 1], 'seconds', 0, 100000);
			var varMade = varSnd0 ? this.setSample(varSnd0.id, varP.file || arrA_a[intO], varP.data, varDur) : this.addSample(varP.file || arrA_a[intO], varP.data, varDur);
			if (!varMade)
			{
				fail('that sound is gone');
			}
			objC_a.out((varSnd0 ? 'sample set: ' : 'new sample: ') + soundCode(varMade) + ' ' + varMade.name + '  ' + varDur.toFixed(2) + 's  ' + Math.round(varP.data.length * 0.75 / 1024) + ' KB  root ' + midiToNote(varMade.root));
		}
		else
		{
			var varSnd = this.needSound(arrA_a[0]);
			if (varSnd.wave !== 'sample')
			{
				fail(varSnd.name + ' is not a sample sound (snd ' + varSnd.name + ' sample)');
			}
			this.emit({ type: 'sample', id: varSnd.id });
			objC_a.out('choose an audio file for ' + soundCode(varSnd));
		}
	}, true, false);
	cmd('name', 'name <title>', 'name the song', true, function (arrA_a)
	{
		if (!arrA_a.length)
		{
			fail('name what?');
		}
		this.song.name = arrA_a.join(' ').slice(0, 40);
	});
	cmd('tempo bpm', 'tempo <30-300>', 'beats per minute', true, function (arrA_a, objC_a)
	{
		this.song.tempo = num(arrA_a[0], 'tempo', 30, 300);
		objC_a.out('tempo ' + this.song.tempo);
	});
	cmd('grid', 'grid <1-8>', 'steps per beat (4 = sixteenth notes)', true, function (arrA_a)
	{
		this.song.stepsPerBeat = int(arrA_a[0], 'steps per beat', 1, 8);
	});
	cmd('chans', 'chans <1-64>', 'number of channels', true, function (arrA_a)
	{
		var varN = int(arrA_a[0], 'channels', 1, MAXCH),
			varCh = this.song.channels;
		while (varCh.length > varN)
		{
			varCh.pop();
		}
		while (varCh.length < varN)
		{
			varCh.push(newChannel(varCh.length + 1));
		}
	});
	cmd('vol', 'vol <channel|master> <0-1>', 'volume', true, function (arrA_a, varC_a)
	{
		var varV = num(arrA_a[1], 'volume', 0, 1);
		if (arrA_a[0] === 'master')
		{
			this.song.master = varV;
		}
		else
		{
			this.needChan(arrA_a[0]).vol = varV;
		}
	});

	cmd('snd sound', 'snd <name> [wave] [pitch] [options]', 'make (or replace) a sound. waves: sine tri saw pulse noise chip off. presets: kick snare hat clap tom zap bleep bass lead pluck. ' +
		'options: duty a h d vol cut hp q sweep 150>40 vib rate depth arp 0,4,7 arphz hz note cat X vwave 0:0,.02:1,.3:0 pwave 0:12,.1:0 adsr .01,.1,.6,.3. e.g. snd lead pulse C4 duty .25 d .15 vib 6 15. A chip sound has the tracker\'s 16 instead (help chip)', true,
		function (arrA_a, objC_a)
		{
			if (!arrA_a.length)
			{
				fail('snd <name> [wave] [pitch] [options]  (presets lists the ready-made ones)');
			}
			var strName = validName(arrA_a[0]),
				varOld = this.findSound(strName),
				objSnd, intI = 1,
				varP;
			var varFirst = arrA_a[1] ? arrA_a[1].toLowerCase() : null,
				varPname = null;
			if (!varFirst && PRESETS[strName])
			{
				varP = PRESETS[strName];
				varPname = strName;
			}
			else if (varFirst && PRESETS[varFirst] && !WAVES[varFirst])
			{
				varP = PRESETS[varFirst];
				varPname = varFirst;
				intI = 2;
			}
			if (varP)
			{
				objSnd = JSON.parse(JSON.stringify(varP));
				objSnd.wave = varP.wave;
				if (objSnd.note === undefined && !objSnd.hz)
				{
					objSnd.note = 60;
				}
			}
			else
			{
				if (!varFirst)
				{
					fail('give a wave (sine tri saw pulse noise chip off) or use a preset name (presets)');
				}
				objSnd = { wave: waveArg(arrA_a[1]), note: 60, duty: 0.5, a: 0.003, h: 0, d: 0.2, vol: 0.8 };
				chipFill(objSnd);
				intI = 2;
				if (objSnd.wave === 'sample')
				{
					objSnd.a = 0;
					objSnd.data = '';
					objSnd.file = '';
					objSnd.root = 60;
					objSnd.start = 0;
					objSnd.dur = 0;
					objSnd.vol = 0.9;
					if (varOld && varOld.wave === 'sample')
					{
						objSnd.data = varOld.data;
						objSnd.file = varOld.file;
						objSnd.dur = varOld.dur;
					}
				}
				else if (arrA_a[intI] && !(arrA_a[intI].toLowerCase() in OPTS))
				{
					var varM = noteToMidi(arrA_a[intI]);
					if (varM !== null)
					{
						objSnd.note = varM;
					}
					else if (!isNaN(Number(arrA_a[intI])))
					{
						objSnd.hz = num(arrA_a[intI], 'pitch Hz', 10, 20000);
					}
					else
					{
						fail('pitch must be a note like C4 or a frequency in Hz, got ' + arrA_a[intI]);
					}
					intI++;
				}
			}
			if (objSnd.duty === undefined)
			{
				objSnd.duty = 0.5;
			}
			if (objSnd.a === undefined)
			{
				objSnd.a = 0.003;
			}
			objSnd.cat = varOld ? varOld.cat : defaultCat(strName, varPname);
			objSnd.num = varOld ? varOld.num : 0;
			var varSelfE = this;
			applyOpts(objSnd, arrA_a, intI, function (varR_a)
			{
				return varSelfE.findSound(varR_a);
			});
			if (!objSnd.num)
			{
				objSnd.num = freeNum(this.song.sounds, objSnd.cat, varOld);
			}
			objSnd.id = varOld ? varOld.id : this.song.nextSoundId++;
			objSnd.name = strName;
			if (varOld)
			{
				this.song.sounds[this.song.sounds.indexOf(varOld)] = objSnd;
			}
			else
			{
				this.song.sounds.push(objSnd);
			}
			if (objSnd.wave === 'sample' && !objSnd.data)
			{
				this.emit({ type: 'sample', id: objSnd.id });
			}
			objC_a.out((varOld ? 'replaced ' : 'made ') + fmtSound(objSnd, this.song.sounds));
		});

	cmd('set', 'set <sound> <option> <value> ...', 'change a sound while it plays (same options as snd)', true, function (arrA_a, objC_a)
	{
		if (arrA_a.length < 3)
		{
			fail('set <sound> <option> <value> ...');
		}
		var varSnd = this.needSound(arrA_a[0]);
		var varSelfE = this;
		applyOpts(varSnd, arrA_a, 1, function (varR_a)
		{
			return varSelfE.findSound(varR_a);
		});
		if (!varSnd.num)
		{
			varSnd.num = freeNum(this.song.sounds, varSnd.cat, varSnd);
		}
		objC_a.out(fmtSound(varSnd, this.song.sounds));
	});
	cmd('rm', 'rm <sound> [sound ...]', 'remove sounds (their steps go too, and a sample sound loses its audio)', true, function (arrA_a, objC_a)
	{
		if (!arrA_a.length)
		{
			fail('rm <sound> [sound ...]');
		}
		var varSelf = this,
			arrSnds = arrA_a.map(function (varR_a)
			{
				return varSelf.needSound(varR_a);
			}),
			objIds = {};
		arrSnds.forEach(function (objSnd_a)
		{
			objIds[objSnd_a.id] = 1;
		});
		this.song.sounds = this.song.sounds.filter(function (objS_a)
		{
			return !objIds[objS_a.id];
		});
		this.song.sounds.forEach(function (objS_a)
		{
			if (objS_a.voc && objIds[objS_a.voc])
			{
				delete objS_a.voc;
				delete objS_a.bands;
				delete objS_a.hiss;
			}
		});
		this.song.pads.forEach(function (objP_a)
		{
			if (objP_a)
			{
				objP_a.channels.forEach(function (objCh_a)
				{
					Object.keys(objCh_a.steps).forEach(function (varK_a)
					{
						if (objIds[cellId(objCh_a.steps[varK_a])])
						{
							delete objCh_a.steps[varK_a];
						}
					});
				});
			}
		});
		objC_a.out('removed ' + arrSnds.map(function (objS_a)
		{
			return objS_a.name;
		}).join(' '));
	});
	cmd('sounds ls', 'sounds [letter]', 'list the sounds (A-Z categories, D1 = first sound in D); a letter lists just that category', false, function (arrA_a, objC_a)
	{
		if (!this.song.sounds.length)
		{
			objC_a.out('no sounds yet: snd kick');
		}
		else
		{
			var varOnly = arrA_a[0] ? arrA_a[0].toUpperCase() : null;
			if (varOnly && !/^[A-Z]$/.test(varOnly))
			{
				fail('sounds [letter A-Z]');
			}
			var arrList = sortedSounds(this.song.sounds).filter(function (objS_a)
			{
				return !varOnly || objS_a.cat === varOnly;
			});

			if (!arrList.length)
			{
				objC_a.out('nothing in category ' + varOnly);
			}
			else
			{
				var arrAll = this.song.sounds;
				arrList.forEach(function (varS_a)
				{
					objC_a.out(fmtSound(varS_a, arrAll));
				});
			}
		}
	});
	cmd('presets', 'presets', 'the ready-made sounds', false, function (varA_a, objC_a)
	{
		objC_a.out('presets: ' + Object.keys(PRESETS).join(' ') + '   (snd kick, or snd mykick kick)');
	});
	cmd('hit', 'hit <sound> [note] [vel]', 'play a sound now (recorded when recording)', false, function (arrA_a)
	{
		var varSnd = this.needSound(arrA_a[0]),
			varNote, varVel = DEFVEL,
			varPan, intI;
		for (intI = 1; intI < arrA_a.length; intI++)
		{
			if (/^@[1-5]$/.test(arrA_a[intI]))
			{
				varPan = Number(arrA_a[intI].slice(1));
			}
			else if (noteToMidi(arrA_a[intI]) !== null)
			{
				varNote = noteToMidi(arrA_a[intI]);
			}
			else
			{
				varVel = num(arrA_a[intI], 'velocity', 0, 1);
			}
		}
		this.emit({ type: 'hit', sound: varSnd, pan: varPan, note: varNote, vel: varVel, mod: this.voiceOf(varSnd) });
	}, true);

	// ---- channels
	function putCells(varSelf_a, varCh_a, varSnd_a, arrPositions_a, varNote_a, varVel_a, varPan_a)
	{
		arrPositions_a.forEach(function (varP_a)
		{
			varCh_a.steps[varP_a] = cellMake(varSnd_a.id, varNote_a, varVel_a, varPan_a);
		});
	}
	cmd('ch', 'ch <n> <sound> every <k> [first] [note N] [vel V] [pan 1-5] | at <step[:note][/vel][@pan]> ...', 'put a sound on a channel: every k steps, or on the listed steps. adds to what is there', true, function (arrA_a, objC_a)
	{
		if (arrA_a.length < 3)
		{
			fail('ch <n> <sound> every <k> [first]   or   ch <n> <sound> at 1 5 9');
		}
		var varCh = this.needChan(arrA_a[0]),
			varSnd = this.needSound(arrA_a[1]),
			strHow = arrA_a[2].toLowerCase(),
			arrPos = [],
			intI, varNote, varVel, varPan;
		if (strHow === 'every')
		{
			var varK = int(arrA_a[3], 'every', 1, MAXSTEPS),
				varFirst = 1;
			intI = 4;
			if (arrA_a[intI] !== undefined && /^\d+$/.test(arrA_a[intI]))
			{
				varFirst = int(arrA_a[intI], 'first step', 1, varCh.len);
				intI++;
			}
			while (intI < arrA_a.length)
			{
				var strO = arrA_a[intI].toLowerCase();
				if (strO === 'note')
				{
					varNote = noteArg(arrA_a[intI + 1]);
				}
				else if (strO === 'vel')
				{
					varVel = num(arrA_a[intI + 1], 'velocity', 0, 1);
				}
				else if (strO === 'pan')
				{
					varPan = panArg(arrA_a[intI + 1]);
				}
				else
				{
					fail('unexpected ' + arrA_a[intI]);
				}
				intI += 2;
			}
			for (var varP = varFirst; varP <= varCh.len; varP += varK)
			{
				arrPos.push(varP);
			}
			putCells(this, varCh, varSnd, arrPos, varNote, varVel, varPan);
			objC_a.out('channel ' + varCh.id + ': ' + varSnd.name + ' on ' + arrPos.length + ' steps');
		}
		else if (strHow === 'at')
		{
			if (arrA_a.length < 4)
			{
				fail('at needs steps, like: ch 1 kick at 1 5 9 13');
			}
			for (intI = 3; intI < arrA_a.length; intI++)
			{
				var arrM = /^(\d+)(?::([^/@]+))?(?:\/([\d.]+))?(?:@([1-5]))?$/.exec(arrA_a[intI]);
				if (!arrM)
				{
					fail('step must look like 5 or 5:E4 or 5/0.5 or 5@1 (@1-5 = pan) (got ' + arrA_a[intI] + ')');
				}
				var varSt = int(arrM[1], 'step', 1, MAXSTEPS);
				if (varSt > varCh.len)
				{
					fail('step ' + varSt + ' is past the channel length ' + varCh.len);
				}
				varCh.steps[varSt] = cellMake(varSnd.id, arrM[2] ? noteArg(arrM[2]) : undefined, arrM[3] ? num(arrM[3], 'velocity', 0, 1) : undefined, arrM[4] ? Number(arrM[4]) : undefined);
				arrPos.push(varSt);
			}
			objC_a.out('channel ' + varCh.id + ': ' + varSnd.name + ' on ' + arrPos.length + ' steps');
		}
		else
		{
			fail('after the sound say every or at');
		}
	});
	cmd('pat', 'pat <n> <sound> <x...x... | notes>', 'replace a channel with a pattern that repeats to fill it. x . X o, or one note per step: pat 4 bass C2 . C2 .', true, function (arrA_a, objC_a)
	{
		if (arrA_a.length < 3)
		{
			fail('pat <n> <sound> x...x...');
		}
		var varCh = this.needChan(arrA_a[0]),
			varSnd = this.needSound(arrA_a[1]),
			arrSeq = [],
			intI, intJ;
		for (intI = 2; intI < arrA_a.length; intI++)
		{
			var varT = arrA_a[intI];
			if (/^[xXo.\-_]+$/.test(varT))
			{
				for (intJ = 0; intJ < varT.length; intJ++)
				{
					var varChr = varT[intJ];
					arrSeq.push(VEL[varChr] !== undefined ? { v: VEL[varChr] } : null);
				}
			}
			else if (noteToMidi(varT) !== null)
			{
				arrSeq.push({ n: noteToMidi(varT), v: DEFVEL });
			}
			else
			{
				fail('pattern part ' + varT + ' is not x . X o or a note like C4');
			}
		}
		if (!arrSeq.length)
		{
			fail('empty pattern');
		}
		varCh.steps = {};
		var intHits = 0;
		for (var intP = 0; intP < varCh.len; intP++)
		{
			var varCell = arrSeq[intP % arrSeq.length];
			if (varCell)
			{
				varCh.steps[intP + 1] = cellMake(varSnd.id, varCell.n, varCell.v);
				intHits++;
			}
		}
		objC_a.out('channel ' + varCh.id + ': ' + intHits + ' hits over ' + varCh.len + ' steps');
	});
	cmd('put', 'put <n> <step> <sound> [note] [vel] [@1-5]', 'one step', true, function (arrA_a)
	{
		if (arrA_a.length < 3)
		{
			fail('put <channel> <step> <sound> [note] [vel]');
		}
		var varCh = this.needChan(arrA_a[0]),
			varSt = int(arrA_a[1], 'step', 1, MAXSTEPS),
			varSnd = this.needSound(arrA_a[2]),
			varNote, varVel, varPan, intI;
		if (varSt > varCh.len)
		{
			fail('step ' + varSt + ' is past the channel length ' + varCh.len);
		}
		for (intI = 3; intI < arrA_a.length; intI++)
		{
			if (/^@[1-5]$/.test(arrA_a[intI]))
			{
				varPan = Number(arrA_a[intI].slice(1));
			}
			else if (noteToMidi(arrA_a[intI]) !== null)
			{
				varNote = noteToMidi(arrA_a[intI]);
			}
			else
			{
				varVel = num(arrA_a[intI], 'velocity', 0, 1);
			}
		}
		varCh.steps[varSt] = cellMake(varSnd.id, varNote, varVel, varPan);
	});
	cmd('del', 'del <n> <step> ...', 'clear steps', true, function (arrA_a)
	{
		if (arrA_a.length < 2)
		{
			fail('del <channel> <step> ...');
		}
		var varCh = this.needChan(arrA_a[0]);
		for (var intI = 1; intI < arrA_a.length; intI++)
		{
			delete varCh.steps[int(arrA_a[intI], 'step', 1, MAXSTEPS)];
		}
	});
	cmd('clear', 'clear <n|all>', 'empty a channel', true, function (varA_a)
	{
		chanList(this, varA_a, 0).forEach(function (objCh_a)
		{
			objCh_a.steps = {};
		});
	});
	cmd('len', 'len <n> <1-64>', 'shorten a channel loop (64 is the most)', true, function (arrA_a)
	{
		if (arrA_a.length < 2)
		{
			fail('len <channel> <1-64>');
		}
		var varCh = this.needChan(arrA_a[0]);
		var varV = num(arrA_a[1], 'length', 1);
		if (varV > MAXSTEPS)
		{
			fail('a channel is at most ' + MAXSTEPS + ' steps');
		}
		if (varV !== Math.floor(varV))
		{
			fail('length must be a whole number');
		}
		varCh.len = varV;
	});
	cmd('pan', 'pan <channel|list|all> <1-5>', 'where a channel sits in the stereo field: 1 hard left, 2 left, 3 centre, 4 right, 5 hard right. A sound with its own pan (snd .. pan 1-5), or a note with @1-5, overrides it', true, function (arrA_a, objC_a)
	{
		if (arrA_a.length < 2)
		{
			fail('pan <channel|all> <1-5>');
		}
		var varP = panArg(arrA_a[arrA_a.length - 1]),
			arrList = chanList(this, arrA_a.slice(0, -1), 0);
		arrList.forEach(function (objCh_a)
		{
			objCh_a.pan = varP;
		});
		objC_a.out('pan ' + varP + ' (' + PANNAME[varP - 1] + '): channel ' + arrList.map(function (objCh_a)
		{
			return objCh_a.id;
		}).join(' '));
	});
	cmd('chip', 'chip [<channel> <voice|off> | all | off | set plus|standard]', 'chip voices: ay1a..ay3c, sid1..sid6, digi. A channel with one plays its chip sounds as that chip does: one note at a time, held until the next or a sound with wave off. ' +
		'chip all: channels 1-16 as the ZXN+ version has them. chip off: none. chip set plus: cwave 3 and 7 are a 303; standard: they are pulse and saw, and the SID filter works. chip: what the channels have. ' +
		'A chip sound (snd lead chip) is set with: ' + CHIPFIELDS.join(' '), true, function (arrA_a, objC_a)
	{
		var strA = (arrA_a[0] || '').toLowerCase(),
			strV = (arrA_a[1] || '').toLowerCase(),
			arrCh = this.song.channels,
			intI;

		if (strA === 'set')
		{
			if (strV !== 'plus' && strV !== 'standard')
			{
				fail('chip set plus|standard');
			}
			if (strV === 'plus')
			{
				delete this.song.chipset;
			}
			else
			{
				this.song.chipset = strV;
			}
		}
		else if (strA === 'all')
		{
			while (arrCh.length < CHIPVOICES.length)
			{
				arrCh.push(newChannel(arrCh.length + 1));
			}
			for (intI = 0; intI < arrCh.length; intI++)
			{
				delete arrCh[intI].chip;
				if (intI < CHIPVOICES.length)
				{
					arrCh[intI].chip = CHIPVOICES[intI];
					arrCh[intI].pan = intI > 2 && intI < 6 ? 5 : (intI > 5 && intI < 9 ? 1 : 3);
				}
			}
		}
		else if (strA === 'off')
		{
			arrCh.forEach(function (objCh_a)
			{
				delete objCh_a.chip;
			});
		}
		else if (strA !== '')
		{
			var objCh = this.needChan(arrA_a[0]);
			if (strV !== 'off' && CHIPVOICES.indexOf(strV) < 0)
			{
				fail('chip <channel> <voice>: ' + CHIPVOICES.join(' ') + ' or off');
			}
			arrCh.forEach(function (objO_a) // a voice plays one channel
			{
				if (objO_a.chip === strV)
				{
					delete objO_a.chip;
				}
			});
			if (strV === 'off')
			{
				delete objCh.chip;
			}
			else
			{
				objCh.chip = strV;
			}
		}
		objC_a.out('chip (' + (this.song.chipset || 'plus') + '): ' + (arrCh.filter(function (objCh_a)
		{
			return objCh_a.chip;
		}).map(function (objCh_a)
		{
			return objCh_a.id + ' ' + objCh_a.chip;
		}).join(', ') || 'no channel has a chip voice'));
	});
	cmd('mute', 'mute <n|list|all>', 'silence channels (they keep running)', true, function (varA_a)
	{
		chanList(this, varA_a, 0).forEach(function (objCh_a)
		{
			objCh_a.mute = true;
		});
	});
	cmd('unmute', 'unmute <n|list|all>', 'bring channels back', true, function (varA_a)
	{
		chanList(this, varA_a, 0).forEach(function (objCh_a)
		{
			objCh_a.mute = false;
		});
	});
	cmd('solo', 'solo <n|list>', 'only these channels sound', true, function (varA_a)
	{
		chanList(this, varA_a, 0).forEach(function (objCh_a)
		{
			objCh_a.solo = true;
		});
	});
	cmd('unsolo', 'unsolo <n|list|all>', 'end solo', true, function (varA_a)
	{
		chanList(this, varA_a, 0).forEach(function (objCh_a)
		{
			objCh_a.solo = false;
		});
	});
	cmd('show', 'show [n]', 'print a channel pattern as text', false, function (arrA_a, objC_a)
	{
		var varSelf = this,
			varList = arrA_a[0] ? [this.needChan(arrA_a[0])] : this.song.channels;
		var arrLines = [];
		varList.forEach(function (objCh_a)
		{
			var objIds = {},
				strK;
			for (strK in objCh_a.steps)
			{
				objIds[cellId(objCh_a.steps[strK])] = 1;
			}
			arrLines.push(('0' + objCh_a.id).slice(-2) + (objCh_a.mute ? ' M' : '  ') + (objCh_a.solo ? 'S ' : '  ') + soundNames(varSelf, Object.keys(objIds).map(Number)).join('+') + ' /' + objCh_a.len);
			arrLines.push('   ' + stepText(varSelf, objCh_a));
		});
		objC_a.page(arrLines);
	});

	// ---- pads: 64 sets of channels. The selected pad is what plays and what every channel command edits.
	// a pad number is 1 .. the length of the row of pads of the song it is for (each engine has its own)
	function padNum(intIntRow_a, strX_a, strWhat_a)
	{
		return int(strX_a, strWhat_a || 'pad', 1, intIntRow_a);
	}
	cmd('pad', 'pad [n | next | prev | clear [n..] | copy <from> <to..> | swap <a> <b> | name [n] <text> | ls]', 'the 64 pads: pad 3 selects pad 3 and it loops (this takes over from a playing song; song play starts the song again); pad copy 1 2 3 copies pad 1 onto pads 2 and 3; pad clear empties the selected pad', true, function (arrA_a, objC_a)
	{
		var objS = this.song,
			strSub = arrA_a[0] ? arrA_a[0].toLowerCase() : '',
			intI, varN;

		if (!strSub || strSub === 'ls')
		{
			var arrUsed = [],
				arrNames = [];
			for (intI = 1; intI <= objS.padCount; intI++)
			{
				if (padUsed(objS.pads[intI - 1]))
				{
					arrUsed.push(intI);
				}
				if (objS.pads[intI - 1] && objS.pads[intI - 1].name)
				{
					arrNames.push(intI + '=' + objS.pads[intI - 1].name);
				}
			}
			objC_a.out('pad ' + objS.pad + ' of ' + objS.padCount + (objS.pads[objS.pad - 1].name ? ' (' + objS.pads[objS.pad - 1].name + ')' : '') + '; with steps: ' + (arrUsed.length ? arrUsed.join(' ') : 'none') + (arrNames.length ? '; names: ' + arrNames.join(' ') : ''));
		}
		else
		{
			if (/^\d+$/.test(strSub))
			{
				this._selectPad(padNum(objS.padCount, strSub));
				if (!this.liveOn)
				{
					this.songMode = null;
					this.pinned = true;
				}
				objC_a.out('pad ' + objS.pad + (padUsed(objS.pads[objS.pad - 1]) ? '' : ' (empty)'));
			}
			else
			{
				if (strSub === 'next' || strSub === 'prev')
				{
					this._selectPad(((objS.pad - 1 + (strSub === 'next' ? 1 : objS.padCount - 1)) % objS.padCount) + 1);
					if (!this.liveOn)
					{
						this.songMode = null;
						this.pinned = true;
					}
					objC_a.out('pad ' + objS.pad);
				}
				else
				{
					if (strSub === 'clear')
					{
						var arrTargets = arrA_a.length > 1 ? arrA_a.slice(1).map(function (varX_a)
						{
							return padNum(objS.padCount, varX_a);
						}) : [objS.pad];
						arrTargets.forEach(function (intT_a)
						{
							var varOld = objS.pads[intT_a - 1],
								intCount = varOld ? varOld.channels.length : objS.channels.length;
							objS.pads[intT_a - 1] = padNew(intCount);
							if (varOld && varOld.name)
							{
								objS.pads[intT_a - 1].name = varOld.name;
							}
						});
						objC_a.out('cleared pad' + (arrTargets.length > 1 ? 's ' : ' ') + arrTargets.join(' '));
					}
					else
					{
						if (strSub === 'copy')
						{
							if (arrA_a.length < 3)
							{
								fail('pad copy <from> <to> [more pads]');
							}
							var varFrom = padNum(objS.padCount, arrA_a[1], 'from pad'),
								objSrc = objS.pads[varFrom - 1] || padNew(objS.channels.length),
								arrTos = arrA_a.slice(2).map(function (varX_a)
								{
									return padNum(objS.padCount, varX_a, 'to pad');
								});
							arrTos.forEach(function (intT_a)
							{
								if (intT_a !== varFrom)
								{
									var varNm = objS.pads[intT_a - 1] && objS.pads[intT_a - 1].name;
									objS.pads[intT_a - 1] = padCopy(objSrc);
									delete objS.pads[intT_a - 1].name;
									if (varNm)
									{
										objS.pads[intT_a - 1].name = varNm;
									}
								}
							});
							objC_a.out('copied pad ' + varFrom + ' to ' + arrTos.join(' '));
						}
						else
						{
							if (strSub === 'swap')
							{
								if (arrA_a.length < 3)
								{
									fail('pad swap <a> <b>');
								}
								var varX = padNum(objS.padCount, arrA_a[1]),
									varY = padNum(objS.padCount, arrA_a[2]),
									varPx = objS.pads[varX - 1],
									varPy = objS.pads[varY - 1];
								objS.pads[varX - 1] = varPy;
								objS.pads[varY - 1] = varPx;
								if (!objS.pads[objS.pad - 1])
								{
									objS.pads[objS.pad - 1] = padNew(8);
								}
								objC_a.out('swapped pads ' + varX + ' and ' + varY);
							}
							else
							{
								if (strSub === 'name')
								{
									varN = /^\d+$/.test(arrA_a[1] || '') ? padNum(objS.padCount, arrA_a[1]) : objS.pad;
									var strText = arrA_a.slice(/^\d+$/.test(arrA_a[1] || '') ? 2 : 1).join(' ').slice(0, 16);
									if (!objS.pads[varN - 1])
									{
										objS.pads[varN - 1] = padNew(objS.channels.length);
									}
									if (strText)
									{
										objS.pads[varN - 1].name = strText;
									}
									else
									{
										delete objS.pads[varN - 1].name;
									}
									objC_a.out('pad ' + varN + (strText ? ' is called ' + strText : ' has no name'));
								}
								else
								{
									fail('pad <n>, pad next, pad prev, pad clear [n..], pad copy <from> <to..>, pad swap <a> <b>, pad name [n] <text>, pad ls');
								}
							}
						}
					}
				}
			}
		}
	});

	// ---- song: a sequence of pads. add 1x2 2 3x4 = pad 1 for 2 loops, pad 2 once, pad 3 for 4 loops. A loop is 64 steps.
	function seqTokens(arrArgs_a, intIntRow_a)
	{
		return arrArgs_a.map(function (varT_a)
		{
			var arrM = /^(\d+)(?:x(\d+))?$/i.exec(varT_a);
			if (!arrM)
			{
				fail('song entries look like 3 (pad 3 once) or 3x4 (pad 3, four loops), got ' + varT_a);
			}
			return { pad: padNum(intIntRow_a, arrM[1]), loops: arrM[2] ? int(arrM[2], 'loops', 1, 64) : 1 };
		});
	}
	cmd('song', 'song [add 1x2 2 3x4 | ins <pos> <entries> | del <pos> | clear | play [once] | stop]', 'the song is a sequence of pads, each for some loops of 64 steps. song play runs it from the start', true, function (arrA_a, objC_a)
	{
		var objS = this.song,
			strSub = arrA_a[0] ? arrA_a[0].toLowerCase() : '',
			varPos;

		function text()
		{
			return objS.seq.length ? objS.seq.map(function (objEvent_a, varI_a)
			{
				return (varI_a + 1) + ':' + objEvent_a.pad + (objEvent_a.loops > 1 ? 'x' + objEvent_a.loops : '');
			}).join('  ') : 'empty (song add 1 2 3x2)';
		}

		if (!strSub || strSub === 'ls')
		{
			objC_a.out('song: ' + text() + (this.songMode ? '   [playing entry ' + (this.songMode.pos + 1) + ']' : ''));
		}
		else
		{
			if (strSub === 'add')
			{
				if (arrA_a.length < 2)
				{
					fail('song add 1x2 2 3x4');
				}
				var arrAdd = seqTokens(arrA_a.slice(1), objS.padCount);
				if (objS.seq.length + arrAdd.length > MAXSEQ)
				{
					fail('a song has at most ' + MAXSEQ + ' entries');
				}
				objS.seq = objS.seq.concat(arrAdd);
				objC_a.out('song: ' + text());
			}
			else
			{
				if (strSub === 'ins')
				{
					if (arrA_a.length < 3)
					{
						fail('song ins <position> <entries>');
					}
					varPos = int(arrA_a[1], 'position', 1, objS.seq.length + 1);
					var arrIns = seqTokens(arrA_a.slice(2), objS.padCount);
					if (objS.seq.length + arrIns.length > MAXSEQ)
					{
						fail('a song has at most ' + MAXSEQ + ' entries');
					}
					objS.seq = objS.seq.slice(0, varPos - 1).concat(arrIns, objS.seq.slice(varPos - 1));
					objC_a.out('song: ' + text());
				}
				else
				{
					if (strSub === 'del')
					{
						varPos = int(arrA_a[1], 'position', 1, objS.seq.length);
						objS.seq.splice(varPos - 1, 1);
						objC_a.out('song: ' + text());
					}
					else
					{
						if (strSub === 'clear')
						{
							objS.seq = [];
							this.songMode = null;
							objC_a.out('song cleared');
						}
						else
						{
							if (strSub === 'play')
							{
								if (this.liveOn)
								{
									this.songMode = { pos: objS.pad - 2, left: 0, once: false, live: true };
									this.pinned = false;
									this.stopGen++;
									this.tick = 0;
									this.playing = true;
									objC_a.out('live: playing from pad ' + objS.pad);
								}
								else
								{
									if (!objS.seq.length)
									{
										fail('the song is empty: song add 1 2 3');
									}
									this.pinned = false;
									this.tempoBase = null;
									this.stopGen++;
									this.songMode = { pos: -1, left: 0, once: !this.liveOn && (arrA_a[1] || '').toLowerCase() === 'once', live: this.liveOn };
									this.tick = 0;
									this.playing = true;
									objC_a.out('song playing from the start' + (this.songMode.once ? ' (once)' : ' (loops)'));
								}
							}
							else
							{
								if (strSub === 'stop')
								{
									this._tempoRestore();
									this.songMode = null;
									this.pinned = true;
									objC_a.out('song stopped; pad ' + objS.pad + ' keeps looping');
								}
								else
								{
									fail('song, song add 1x2 2 3x4, song ins <pos> <entries>, song del <pos>, song clear, song play [once], song stop');
								}
							}
						}
					}
				}
			}
		}
	});

	// ---- transport
	// ---- live mode: the sequence is a timeline of pads. Past items are history, the one playing is now, the rest are queued. Playback only ever moves on to the next item;
	// you can edit any item at any time (pick it), and queue copies of any item onto the end.
	function liveFreeSlot(objS_a)
	{
		var intResult;
		var varDone = false;
		var objInSeq = {},
			intI;
		objS_a.seq.forEach(function (objX_a)
		{
			objInSeq[objX_a.pad] = 1;
		});
		for (intI = 1; intI <= MAXSLOTS; intI++)
		{
			if (!objS_a.pads[intI - 1] || (!padUsed(objS_a.pads[intI - 1]) && !objInSeq[intI] && intI !== objS_a.pad))
			{
				intResult = intI;
				varDone = true;
				break;
			}
		}

		if (!varDone)
		{
			intResult = 0;
		}

		return intResult;
	}

	function liveNeed(objEng_a)
	{
		if (!objEng_a.liveOn)
		{
			fail('not in live mode: live on');
		}
	}

	function liveItem(objEng_a, varRef_a, varWhat_a)
	{
		var varN = int(varRef_a, varWhat_a || 'timeline item', 1, objEng_a.song.seq.length);
		return varN;
	}
	// live mode: the row of pads is the order. A pad's number is its place. queue / add / dup put a pad in and the pads after it shift down one, so the row grows by one.
	function rowInsert(objEng_a, intAt_a, varSrc_a) // at: 0-based place in the row; src: a pad to copy (or none for a blank one). The copy is selected.
	{
		var objS = objEng_a.song,
			varM = objEng_a.songMode;
		if (objS.padCount >= MAXPADS)
		{
			fail('the row holds at most ' + MAXPADS + ' pads');
		}
		intAt_a = Math.min(Math.max(0, intAt_a), objS.padCount);
		var objCp = varSrc_a ? padCopy(varSrc_a) : padNew(objS.channels.length);
		delete objCp.name;
		if (objS.pads.length < intAt_a)
		{
			objS.pads.length = intAt_a;
		}
		objS.pads.splice(intAt_a, 0, objCp);
		objS.padCount++;
		if (varM && varM.live && varM.pos >= intAt_a)
		{
			varM.pos++;
			objEng_a.playPad = varM.pos + 1;
		}
		objS.pad = intAt_a + 1;
		objEng_a.rev++;
		return intAt_a + 1;
	}

	function livePad(objEng_a, varRef_a) // a pad number from the argument, else the selected pad
	{
		var varResult;
		var objS = objEng_a.song;

		if (varRef_a === undefined)
		{
			varResult = objS.pad;
		}
		else
		{
			varResult = int(varRef_a, 'pad', 1, objS.padCount);
		}

		return varResult;
	}
	cmd('live', 'live [on | off | ls]', 'live mode: the 64 pads (01 02 03 ...) are the order, played one after another while you edit any pad ahead of the one playing. queue, add and dup each add one pad to the row and shift the later pads down', true, function (arrA_a, objC_a)
	{
		var objS = this.song,
			strSub = (arrA_a[0] || 'ls').toLowerCase(),
			varM = this.songMode;

		if (strSub === 'on')
		{
			if (this.liveOn)
			{
				objC_a.out('already live');
			}
			else
			{
				var varWasPlaying = this.playing;
				if (!objS.pads[objS.pad - 1])
				{
					objS.pads[objS.pad - 1] = padNew(8);
				}
				this.liveOn = true;
				this.pinned = false;
				if (this.playing)
				{
					this.songMode = { pos: objS.pad - (this.tick % MAXSTEPS === 0 ? 2 : 1), left: 0, once: false, live: true };
					this.playPad = objS.pad;
				} // at the very start of a pass the selected pad plays this pass; part way through it carries on and the next pass moves on   // carries on from the pad playing now
				else
				{
					this.songMode = { pos: objS.pad - 2, left: 0, once: false, live: true };
					this.stopGen++;
					this.tick = 0;
					this.playing = true;
				} // live on starts it: no need to press play
				this.rev++;
				objC_a.out('live: the pads play in order, 1 2 3 ... (' + objS.padCount + ' in the row; queue, add and dup each add one). ' + (varWasPlaying ? 'carrying on from pad ' + objS.pad : 'playing from pad ' + objS.pad) + '. Edit any pad ahead of it.');
			}
		}
		else
		{
			if (strSub === 'off')
			{
				if (!this.liveOn)
				{
					objC_a.out('not live');
				}
				else
				{
					this.liveOn = false;
					if (varM && this.playPad && objS.pads[this.playPad - 1])
					{
						objS.pad = this.playPad;
					}
					this.songMode = null;
					this.pinned = true;
					this.playing = false;
					this.stopGen++;
					this._tempoRestore(); // live off stops it: no need to press stop
					this.rev++;
					objC_a.out('live off: stopped at pad ' + objS.pad);
				}
			}
			else
			{
				if (strSub === 'ls')
				{
					var arrUsed = [],
						intK;
					for (intK = 1; intK <= objS.padCount; intK++)
					{
						if (padUsed(objS.pads[intK - 1]))
						{
							arrUsed.push(intK);
						}
					}
					objC_a.out((this.liveOn ? 'live' : 'not live') + ': ' + objS.padCount + ' pads in the row' + (this.liveOn && varM ? ', playing pad ' + (varM.pos + 1) : '') + ', selected pad ' + objS.pad + '; with notes: ' + (arrUsed.length ? arrUsed.join(' ') : 'none'));
				}
				else
				{
					fail('live on | live off | live ls');
				}
			}
		}
	});
	cmd('add', 'add', 'a new empty pad on the end of the row of pads (the row starts at 64 and grows by one for every add, queue or dup); it is selected', true, function (varA_a, objC_a)
	{
		var objS = this.song,
			intP = rowInsert(this, objS.padCount, null);
		objC_a.out('added empty pad ' + intP + ' (the row is now ' + objS.padCount + ' pads); it is selected');
	});
	cmd('next', 'next [pad]', 'live mode: choose what plays next. A copy of the selected pad (or of pad <n>) goes in right after the pad playing now, and the pads after it move down one. Like queue, but queued after the playing pad instead of at the end', true, function (arrA_a, objC_a)
	{
		liveNeed(this);
		var objS = this.song,
			varM = this.songMode,
			varN = livePad(this, arrA_a[0]),
			intAt = (varM && varM.live) ? varM.pos + 1 : 0;
		var intP = rowInsert(this, intAt, objS.pads[varN - 1]);
		objC_a.out('pad ' + varN + ' copied to pad ' + intP + ', ' + (varM && varM.live ? 'right after the one playing' : 'the first pad') + '; the pads after it moved down (the row is now ' + objS.padCount + ' pads); it is selected');
	});
	cmd('queue q', 'queue [pad]', 'live mode: put a copy of the selected pad (or of pad <n>), played already or not, on the end of the row of pads and select the copy to edit', true, function (arrA_a, objC_a)
	{
		liveNeed(this);
		var objS = this.song,
			varSrc, varFrom;

		if (true)
		{
			var varQn = livePad(this, arrA_a[0]),
				intQp = rowInsert(this, objS.padCount, objS.pads[varQn - 1]);
			objC_a.out('queued pad ' + intQp + ', a copy of pad ' + varQn + ' (the row is now ' + objS.padCount + ' pads); it is selected, edit away');
		}
		else
		{
			if (objS.seq.length >= MAXSEQ)
			{
				fail('the timeline holds at most ' + MAXSEQ + ' items');
			}
			var intSlot = liveFreeSlot(objS);
			if (!intSlot)
			{
				fail('all ' + MAXSLOTS + ' pad slots are in use');
			}
			var objCp = varSrc ? padCopy(varSrc) : padNew(objS.channels.length);
			delete objCp.name;
			objS.pads[intSlot - 1] = objCp;
			objS.seq.push({ pad: intSlot, loops: 1 });
			objS.pad = intSlot;
			this.rev++;
			objC_a.out('queued item ' + objS.seq.length + ' (pad ' + intSlot + ', a copy of ' + varFrom + '); it is selected, edit away');
		}
	});
	cmd('ahead', 'ahead <count> [pad]', 'live mode: add <count> copies (up to 64) of the selected pad (or of pad <n>) on the end of the row in one go, so you can click each one and edit it before the playhead gets there. The first new copy is selected', true, function (arrA_a, objC_a)
	{
		liveNeed(this);
		var objS = this.song,
			varK = int(arrA_a[0], 'count', 1, 64),
			strFrom, varSrc, intFirst = 0,
			intI;

		if (true)
		{
			var varAn = livePad(this, arrA_a[1]),
				intF1 = 0;
			for (intI = 0; intI < varK; intI++)
			{
				var intAp = rowInsert(this, objS.padCount, objS.pads[varAn - 1]);
				if (!intI)
				{
					intF1 = intAp;
				}
			}
			objS.pad = intF1;
			this.rev++;
			objC_a.out(varK + ' queued: pads ' + intF1 + ' to ' + (intF1 + varK - 1) + ', copies of pad ' + varAn + '; pad ' + intF1 + ' is selected (click a pad to edit another)');
		}
		else
		{
			if (arrA_a[1] !== undefined)
			{
				var varN = liveItem(this, arrA_a[1]);
				varSrc = objS.pads[objS.seq[varN - 1].pad - 1];
				strFrom = 'item ' + varN;
			}
			else
			{
				varSrc = objS.pads[objS.pad - 1];
				strFrom = 'pad ' + objS.pad;
			}
			if (objS.seq.length + varK > MAXSEQ)
			{
				fail('the timeline holds at most ' + MAXSEQ + ' items');
			}
			for (intI = 0; intI < varK; intI++)
			{
				var intSlot = liveFreeSlot(objS);
				if (!intSlot)
				{
					fail('all ' + MAXSLOTS + ' pad slots are in use (' + intI + ' queued)');
				}
				var objCp = varSrc ? padCopy(varSrc) : padNew(objS.channels.length);
				delete objCp.name;
				objS.pads[intSlot - 1] = objCp;
				objS.seq.push({ pad: intSlot, loops: 1 });
				if (!intI)
				{
					intFirst = intSlot;
				}
			}
			objS.pad = intFirst;
			this.rev++;
			objC_a.out(varK + ' queued: items ' + (objS.seq.length - varK + 1) + ' to ' + objS.seq.length + ', copies of ' + strFrom + '; item ' + (objS.seq.length - varK + 1) + ' is selected (click a tile or pick <n> to edit another)');
		}
	});
	cmd('pick', 'pick <item>', 'live mode: select timeline item <n> (past, playing or queued) so the channel commands edit it; it keeps playing as it is, and your edits apply at once', false, function (arrA_a, objC_a)
	{
		liveNeed(this);
		var varN = int(arrA_a[0], 'pad', 1, this.song.padCount);
		this._selectPad(varN);
		objC_a.out('editing pad ' + varN);
	});
	cmd('loops', 'loops <item> <1-64>', 'live mode: how many loops (passes of the 64 steps) timeline item <n> plays before the next one', true, function (arrA_a, objC_a)
	{
		liveNeed(this);
		fail('in live mode every pad plays once: dup it to play it again');
		var varN = liveItem(this, arrA_a[0]);
		this.song.seq[varN - 1].loops = int(arrA_a[1], 'loops', 1, 64);
		this.rev++;
		objC_a.out('item ' + varN + ' plays ' + this.song.seq[varN - 1].loops + ' loop' + (this.song.seq[varN - 1].loops === 1 ? '' : 's'));
	});
	// ---- editing the timeline (live or not): requeue / append / dup / remove / reverse. Items are positions in the song (1 = first).
	// The edit target is the item holding the selected pad unless you name one. A copy always goes into a free pad slot, so editing the copy never touches the original.
	function curItem(objEng_a)
	{
		var intResult;
		var varDone = false;
		var objS = objEng_a.song,
			varM = objEng_a.songMode,
			intI;

		if (varM && !varM.live && varM.pos >= 0 && objS.seq[varM.pos] && objS.seq[varM.pos].pad === objS.pad)
		{
			intResult = varM.pos + 1;
		}
		else
		{
			for (intI = 0; intI < objS.seq.length; intI++)
			{
				if (objS.seq[intI].pad === objS.pad)
				{
					intResult = intI + 1;
					varDone = true;
					break;
				}
			}

			if (!varDone)
			{
				intResult = 0;
			}
		}

		return intResult;
	}

	function itemArg(objEng_a, varRef_a)
	{
		var varResult;

		if (varRef_a !== undefined && /^\d+$/.test(varRef_a))
		{
			varResult = int(varRef_a, 'item', 1, objEng_a.song.seq.length);
		}
		else
		{
			var intN = curItem(objEng_a);
			if (!intN)
			{
				fail(objEng_a.song.seq.length ? 'name the item: ' + objEng_a.song.seq.length + ' items in the song' : 'the song is empty (song add 1 2 3)');
			}
			varResult = intN;
		}

		return varResult;
	}

	function copyIntoSlot(objEng_a, intSrcPad_a, intAt_a) // a copy of a pad, in a free slot, inserted into the sequence at index `at` (0-based); the copy is selected
	{
		var objS = objEng_a.song,
			intSlot = liveFreeSlot(objS);
		if (!intSlot)
		{
			fail('all ' + MAXSLOTS + ' pad slots are in use');
		}
		if (objS.seq.length >= MAXSEQ)
		{
			fail('the song holds at most ' + MAXSEQ + ' items');
		}
		var varSrc = objS.pads[intSrcPad_a - 1],
			objCp = varSrc ? padCopy(varSrc) : padNew(objS.channels.length);
		delete objCp.name;
		objS.pads[intSlot - 1] = objCp;
		intAt_a = Math.min(Math.max(0, intAt_a), objS.seq.length);
		var intLoops = 1;
		objS.seq.splice(intAt_a, 0, { pad: intSlot, loops: intLoops });
		var varM = objEng_a.songMode;
		if (varM && varM.pos >= intAt_a)
		{
			varM.pos++;
		}
		objS.pad = intSlot;
		objEng_a.rev++;
		return intSlot;
	}
	cmd('append', 'append [item]', 'add a copy of a pad (the selected one, or item <n>) at the end of the song and select the copy', true, function (arrA_a, objC_a)
	{
		var objS = this.song;

		if (this.liveOn)
		{
			var varAn = livePad(this, arrA_a[0]),
				intAp = rowInsert(this, objS.padCount, objS.pads[varAn - 1]);
			objC_a.out('added pad ' + intAp + ', a copy of pad ' + varAn + ' (the row is now ' + objS.padCount + ' pads); it is selected');
		}
		else
		{
			var varSrc = arrA_a[0] !== undefined ? objS.seq[itemArg(this, arrA_a[0]) - 1].pad : objS.pad;
			var intSlot = copyIntoSlot(this, varSrc, objS.seq.length);
			objC_a.out('appended as item ' + objS.seq.length + ' (pad ' + intSlot + ', a copy of pad ' + varSrc + '); it is selected');
		}
	});
	cmd('requeue', 'requeue [item]', 'live mode: add something already played (item <n>, default the one that just played) to the end, as a copy you can edit', true, function (arrA_a, objC_a)
	{
		liveNeed(this);

		if (true)
		{
			var objRs = this.song,
				varRn = arrA_a[0] !== undefined ? livePad(this, arrA_a[0]) : (this.playPad || objRs.pad),
				intRp = rowInsert(this, objRs.padCount, objRs.pads[varRn - 1]);
			objC_a.out('requeued pad ' + varRn + ' as pad ' + intRp + ' (the row is now ' + objRs.padCount + ' pads); it is selected');
		}
		else
		{
			var objS = this.song,
				varM = this.songMode,
				varN = arrA_a[0] !== undefined ? itemArg(this, arrA_a[0]) : (varM && varM.pos >= 0 ? varM.pos + 1 : itemArg(this));
			var intSlot = copyIntoSlot(this, objS.seq[varN - 1].pad, objS.seq.length);
			objC_a.out('requeued item ' + varN + ' as item ' + objS.seq.length + ' (pad ' + intSlot + '); it is selected');
		}
	});

	function dupCmd(intSkip_a)
	{
		var strName = intSkip_a ? 'dup+' + intSkip_a : 'dup';
		cmd(strName, strName + ' [item]', intSkip_a ? 'duplicate an item (the selected one, or item <n>) and put the copy ' + intSkip_a + ' item' + (intSkip_a > 1 ? 's' : '') + ' further on, skipping over the ones in between; everything after moves down' : 'duplicate an item (the selected one, or item <n>) right after itself; everything after moves down', true, function (arrA_a, objC_a)
		{
			var objS = this.song,
				varAdded = false;

			if (this.liveOn)
			{
				// the pads after it shift down; dup+N hops over N pads first
				var varDn = livePad(this, arrA_a[0]);
				if (!padUsed(objS.pads[varDn - 1]))
				{
					fail('pad ' + varDn + ' is empty: nothing to duplicate');
				}
				var intDp = rowInsert(this, Math.min(objS.padCount, varDn + intSkip_a), objS.pads[varDn - 1]);
				objC_a.out('pad ' + varDn + ' duplicated as pad ' + intDp + '; the pads after it moved down (the row is now ' + objS.padCount + ' pads); it is selected');
			}
			else
			{
				if (arrA_a[0] === undefined && !curItem(this))
				{ // the pad you clicked is not in the song yet: it goes in first, then it is duplicated
					if (!padUsed(objS.pads[objS.pad - 1]))
					{
						fail('pad ' + objS.pad + ' is empty: nothing to duplicate');
					}
					if (objS.seq.length >= MAXSEQ)
					{
						fail('the song holds at most ' + MAXSEQ + ' items');
					}
					objS.seq.push({ pad: objS.pad, loops: 1 });
					varAdded = true;
				}
				var varN = itemArg(this, arrA_a[0]),
					intAt = Math.min(objS.seq.length, varN + intSkip_a);
				var intSlot = copyIntoSlot(this, objS.seq[varN - 1].pad, intAt);
				objC_a.out((varAdded ? 'pad ' + objS.seq[varN - 1].pad + ' was not in the song, so it was added as item ' + varN + '; ' : '') + 'item ' + varN + ' duplicated as item ' + (intAt + 1) + ' (pad ' + intSlot + '); it is selected');
			}
		});
	}
	[0, 1, 2, 3, 4].forEach(dupCmd);
	cmd('remove delete', 'remove [item]', 'take an item out of the song (the selected one, or item <n>). In live mode it deletes a pad from the row (the selected one, or pad <n>) and the pads after it move up one; only pads that have not played yet', true, function (arrA_a, objC_a)
	{
		var objS = this.song,
			varM = this.songMode;

		if (this.liveOn)
		{
			var varRn = livePad(this, arrA_a[0]);
			if (varM && varRn - 1 <= varM.pos)
			{
				fail('pad ' + varRn + ' has already played (or is playing): only pads ahead can be removed in live mode');
			}
			objS.pads.splice(varRn - 1, 1);
			objS.padCount = Math.max(64, objS.padCount - 1);
			objS.pad = Math.min(varRn, objS.padCount);
			if (!objS.pads[objS.pad - 1])
			{
				objS.pads[objS.pad - 1] = padNew(8);
			}
			this.rev++;
			objC_a.out('pad ' + varRn + ' removed; the pads after it moved up (the row is now ' + objS.padCount + ' pads)');
		}
		else
		{
			var varN = itemArg(this, arrA_a[0]);
			if (this.liveOn && varM && varN - 1 <= varM.pos)
			{
				fail('item ' + varN + ' has already played (or is playing): only queued items can be removed in live mode');
			}
			objS.seq.splice(varN - 1, 1);
			if (varM && varM.pos >= varN - 1 && !this.liveOn)
			{
				varM.pos = Math.max(-1, varM.pos - 1);
			}
			this.rev++;
			objC_a.out('item ' + varN + ' removed; ' + objS.seq.length + ' left');
		}
	});
	cmd('reverse', 'reverse [item]', 'play a pad backwards: every channel of it (the selected pad, or item <n>) has its steps turned round. Do it on a copy (dup first) if you want to keep the original', true, function (arrA_a, objC_a)
	{
		var objS = this.song,
			varPad = this.liveOn ? livePad(this, arrA_a[0]) : (arrA_a[0] !== undefined ? objS.seq[itemArg(this, arrA_a[0]) - 1].pad : objS.pad),
			varP = objS.pads[varPad - 1];
		if (!varP)
		{
			fail('pad ' + varPad + ' is empty');
		}
		varP.channels.forEach(function (objCh_a)
		{
			var objOut = {},
				strK;
			for (strK in objCh_a.steps)
			{
				objOut[objCh_a.len + 1 - Number(strK)] = objCh_a.steps[strK];
			}
			objCh_a.steps = objOut;
		});
		objC_a.out('pad ' + varPad + ' reversed');
	});
	// ---- held notes and MIDI. Everything is a command line, so whatever plays (a MIDI keyboard, an object on a table, a script) says the same things:
	// press / letgo hold and end a note, mput writes a step on any pad, midi in is one message of a MIDI device.
	// A player is a device (1, 2 ...), one MIDI channel of it (1.10), or all: each has its own mode, sound, channels, step and name.
	function midiPlayer(objEng_a, strRef_a) // the player's settings, made (from those of all) the first time they are set
	{
		var objM = objEng_a.midi,
			arrR = strRef_a.split('.');
		if (strRef_a !== 'all')
		{
			int(arrR[0], 'device', 1, 99);
			if (arrR.length > 1)
			{
				int(arrR[1], 'MIDI channel', 1, 16);
			}
			if (arrR.length > 2)
			{
				fail('a player is all, a device (1) or a MIDI channel of one (1.10)');
			}
		}
		if (!objM.players[strRef_a])
		{
			var objA = objM.players.all;
			objM.players[strRef_a] = { ref: strRef_a, mode: objA.mode, sound: objA.sound, from: objA.from, to: objA.to, step: objA.step, first: 0, launch: [], user: objA.user, last: 0 };
		}
		return objM.players[strRef_a];
	}

	// 0-1 as the commands take it
	function midiLevel(intV_a)
	{
		return Math.max(0.01, Math.round(intV_a / 127 * 100) / 100);
	}

	function midiText(objEng_a, objP_a)
	{
		var varS = objP_a.sound ? objEng_a.findSound(String(objP_a.sound)) : null;
		return objP_a.ref + ': ' + objP_a.mode + ', sound ' + (varS ? varS.name : 'the selected one') + ', channel ' + (objP_a.from ? objP_a.from + (objP_a.to > objP_a.from ? '-' + objP_a.to : '') : 'the selected one') +
			(objP_a.first ? ', notes ' + objP_a.first + '-' + (objP_a.first + objP_a.launch.length - 1) + ' start pads' : '') + (objP_a.user ? ', plays as ' + objP_a.user : '');
	}

	// a command of a player's own; what goes wrong is the midi command's error
	function midiRun(objEng_a, objP_a, strLine_a)
	{
		var objR = objEng_a.exec(strLine_a, objP_a.user || undefined);
		if (!objR.ok)
		{
			fail(objR.out.join(' ').replace('error: ', ''));
		}
	}

	// the nearest step to now: { pad, step, tick }. In live mode the notes go to the selected pad, which may be ahead of the one playing
	function midiNow(objEng_a)
	{
		var objH = objEng_a.heard(),
			varNext = objH.frac >= 0.5 && (objH.next || (objH.tick + 1) % MAXSTEPS !== 0),
			intT = objH.tick + (varNext ? 1 : 0),
			intPad = varNext && objH.next ? objH.next.pad : objH.pad;
		return { pad: objEng_a.liveOn ? objEng_a.song.pad : intPad, playing: intPad, step: intT % MAXSTEPS + 1, tick: intT };
	}

	// the channel a new note takes: the next one of the player's that holds none, or the one that has held longest
	function midiChannel(objEng_a, objP_a)
	{
		var objHeld = objEng_a.midi.held,
			intFrom = objP_a.from || objEng_a.keys.ch,
			intTo = objP_a.from ? objP_a.to : intFrom,
			intI, intCh, strK, intBest = 0,
			intOld = Infinity,
			objBusy = {};
		for (strK in objHeld)
		{
			if (objHeld.hasOwnProperty(strK) && objHeld[strK].player === objP_a)
			{
				objBusy[objHeld[strK].ch] = objHeld[strK].order;
			}
		}
		for (intI = 1; intI <= intTo - intFrom + 1; intI++)
		{
			intCh = intFrom + (objP_a.last + intI) % (intTo - intFrom + 1);
			if (objBusy[intCh] === undefined && intOld !== -1)
			{
				intBest = intCh;
				intOld = -1;
			}
			else if (objBusy[intCh] < intOld)
			{
				intBest = intCh;
				intOld = objBusy[intCh];
			}
		}
		objP_a.last = intBest - intFrom;
		return intBest;
	}

	function midiNoteOn(objEng_a, objP_a, strKey_a, intNote_a, intVel_a)
	{
		var objS = objEng_a.song,
			objM = objEng_a.midi,
			intL = intNote_a - objP_a.first,
			varSnd, objHold, objN, strPlay, intPad;

		if (objP_a.first && intL >= 0 && intL < objP_a.launch.length)
		{
			// the pad this key was given, wherever it is in the row by now
			intPad = objP_a.launch[intL] ? objS.pads.indexOf(objP_a.launch[intL]) + 1 : 0;
			intPad = intPad || intL + 1;
			midiRun(objEng_a, objP_a, (objEng_a.liveOn ? 'next ' : 'pad ') + intPad);
		}
		else
		{
			varSnd = objP_a.sound ? objEng_a.findSound(String(objP_a.sound)) : objEng_a.keySound();
			if (!varSnd)
			{
				fail('make a sound first: snd lead saw');
			}
			if (objM.held[strKey_a])
			{
				midiNoteOff(objEng_a, strKey_a); // (the same key again with no note off between)
			}
			strPlay = soundCode(varSnd) + ' ' + intNote_a + ' ' + midiLevel(intVel_a);
			objHold = { player: objP_a, ch: midiChannel(objEng_a, objP_a), order: ++objM.count, pad: null, tick: 0, written: false };
			if (objP_a.mode === 'step')
			{
				midiRun(objEng_a, objP_a, 'mput ' + objS.pad + ' ' + objHold.ch + ' ' + (objP_a.from ? objP_a.step : objEng_a.keys.step) + ' ' + strPlay);
			}
			else if (objP_a.mode === 'rec' && objEng_a.playing)
			{
				objN = midiNow(objEng_a);
				midiRun(objEng_a, objP_a, 'mput ' + objN.pad + ' ' + objHold.ch + ' ' + objN.step + ' ' + strPlay);
				objHold.pad = objS.pads[objN.pad - 1];
				objHold.tick = objN.tick;
				objHold.written = varSnd.wave === 'chip';
				if (objN.tick >= objEng_a.tick && objN.pad === objN.playing)
				{
					objM.skip[objN.tick + ' ' + objHold.ch] = true; // it is heard now already: not a second time when the song gets there
				}
			}
			objM.held[strKey_a] = objHold;
			if (objP_a.mode !== 'step' || !objEng_a.liveOn)
			{
				midiRun(objEng_a, objP_a, 'press ' + strKey_a + ' ' + strPlay);
			}
		}
	}

	function midiNoteOff(objEng_a, strKey_a)
	{
		var objM = objEng_a.midi,
			objH = objM.held[strKey_a],
			objP, objN, intPad, objCh, intStep, strK, varMore;

		if (objH)
		{
			objP = objH.player;
			delete objM.held[strKey_a];
			midiRun(objEng_a, objP, 'letgo ' + strKey_a);

			if (objP.mode === 'step')
			{
				for (strK in objM.held)
				{
					if (objM.held.hasOwnProperty(strK) && objM.held[strK].player === objP)
					{
						varMore = true; // a chord: the step moves on when the last key is let go
					}
				}
				if (!varMore)
				{
					if (objP.from)
					{
						objP.step = objP.step % MAXSTEPS + 1;
					}
					else
					{
						objEng_a.keys.step = objEng_a.keys.step % MAXSTEPS + 1;
					}
					objEng_a.rev++;
				}
			}
			else if (objH.written && objEng_a.playing && objP.mode === 'rec')
			{
				// a chip channel holds its note until told: write the note off, if nothing is there
				objN = midiNow(objEng_a);
				intStep = objN.tick <= objH.tick ? objH.tick % MAXSTEPS + 2 : objN.step;
				intPad = objN.tick <= objH.tick || objEng_a.liveOn ? objEng_a.song.pads.indexOf(objH.pad) + 1 : objN.pad;
				objCh = intPad && intStep <= MAXSTEPS ? objEng_a.song.pads[intPad - 1].channels[objH.ch - 1] : null;
				if (objCh && objCh.chip && objCh.steps[intStep] === undefined)
				{
					midiRun(objEng_a, objP, 'mput ' + intPad + ' ' + objH.ch + ' ' + intStep + ' off');
				}
			}
		}
	}

	// one message: a device's number, the status byte and its two data bytes
	function midiIn(objEng_a, intDev_a, intStatus_a, intA_a, intB_a)
	{
		var objM = objEng_a.midi,
			intCh = (intStatus_a & 15) + 1,
			intKind = intStatus_a >> 4,
			objP = objM.players[intDev_a + '.' + intCh] || objM.players[String(intDev_a)] || objM.players.all,
			strBase = intDev_a + '.' + intCh + '.',
			arrS;

		if (intKind === 9 && intB_a > 0)
		{
			midiNoteOn(objEng_a, objP, strBase + intA_a, intA_a, intB_a);
		}
		else if (intKind === 8 || intKind === 9)
		{
			midiNoteOff(objEng_a, strBase + intA_a);
		}
		else if (intKind === 11 && (intA_a === 120 || intA_a === 123))
		{
			Object.keys(objM.held).forEach(function (strK_a) // all notes off
			{
				if (strK_a.indexOf(strBase) === 0)
				{
					midiNoteOff(objEng_a, strK_a);
				}
			});
		}
		else if (intKind === 12)
		{
			arrS = Engine.sortedSounds(objEng_a.song.sounds); // program change: the sound at that place in the list
			if (arrS[intA_a])
			{
				if (objP.ref === 'all')
				{
					objEng_a.keys.sound = arrS[intA_a].id;
				}
				else
				{
					objP.sound = arrS[intA_a].id;
				}
				objEng_a.rev++;
			}
		}
	}

	// is a player's (or the keys') place to write at this step of the selected pad?
	m_varP.isCursor = function (intCh_a, intStep_a)
	{
		var varK = this.keys,
			objPs = this.midi.players,
			varResult = varK.on && varK.ch === intCh_a && varK.step === intStep_a,
			strK, objP;
		if (this.midi.on)
		{
			for (strK in objPs)
			{
				if (objPs.hasOwnProperty(strK) && objPs[strK].mode === 'step')
				{
					objP = objPs[strK];
					varResult = varResult || (objP.from ? intCh_a >= objP.from && intCh_a <= objP.to && objP.step === intStep_a : varK.ch === intCh_a && varK.step === intStep_a);
				}
			}
		}
		return varResult;
	};
	// what is heard now: { tick, frac: how far into its step (0-1), pad, next: the step after it { tick, pad } or null }. The page sets its own, from the audio clock
	m_varP.heard = function ()
	{
		return { tick: Math.max(0, this.tick - 1), frac: 0, pad: this.playPadNum(), next: null };
	};

	cmd('letgo', 'letgo <key | all>', 'end a note that press started', false, function (arrA_a)
	{
		if (!arrA_a[0])
		{
			fail('letgo <key | all>');
		}
		this.emit({ type: 'letgo', key: arrA_a[0] });
	}, true);
	cmd('midi', 'midi [on | off | in <device> <status> <a> <b> | [player] jam|step|rec | <player> sound <sound|sel> | to <ch>[-<ch>]|sel | at <step> | pads <first note> [count] | pads off | name <user> | clear]',
		'MIDI devices play and write notes. midi on opens them, midi lists them. jam: heard only. step: each note goes in at the cursor, which moves on. rec: notes go in as the song plays, at the nearest step (in live mode on the selected pad). ' +
		'A player is all, a device (1) or one MIDI channel of it (1.10), each with its own settings: midi 1 sound bass, midi 1 to 13-15 (a chord is spread over the channels), midi 2 pads 36 (its keys start pads: in live mode the pad plays next)', false, function (arrA_a, objC_a)
	{
		var objM = this.midi,
			varSelf = this,
			strA = (arrA_a[0] || '').toLowerCase(),
			strB, strC, objP, arrT, intI, intN;

		if (strA === 'in')
		{
			midiIn(this, int(arrA_a[1], 'device', 1, 99), int(arrA_a[2], 'status', 128, 239), int(arrA_a[3], 'data', 0, 127), int(arrA_a[4] === undefined ? '0' : arrA_a[4], 'data', 0, 127));
		}
		else if (strA === 'on' || strA === 'off')
		{
			objM.on = strA === 'on';
			this.rev++;
			this.emit({ type: 'midi', on: objM.on });
			this.emit({ type: 'letgo', key: 'all' });
			objM.held = {};
			objC_a.out('midi ' + strA);
		}
		else if (strA === '')
		{
			objC_a.out('midi ' + (objM.on ? 'on' : 'off') + '. devices: ' + (objM.devices.map(function (strD_a, intI_a)
			{
				return (intI_a + 1) + ' ' + strD_a;
			}).join(', ') || 'none'));
			Object.keys(objM.players).forEach(function (strK_a)
			{
				objC_a.out(midiText(varSelf, objM.players[strK_a]));
			});
		}
		else
		{
			if (['jam', 'step', 'rec'].indexOf(strA) >= 0)
			{
				arrA_a = ['all'].concat(arrA_a); // midi rec = midi all rec
			}
			strB = (arrA_a[1] || '').toLowerCase();
			strC = (arrA_a[2] || '').toLowerCase();
			if (['jam', 'step', 'rec', 'sound', 'to', 'at', 'pads', 'name', 'clear', ''].indexOf(strB) < 0)
			{
				fail('midi <player> jam|step|rec|sound|to|at|pads|name|clear');
			}
			objP = midiPlayer(this, arrA_a[0].toLowerCase());

			if (strB === 'jam' || strB === 'step' || strB === 'rec')
			{
				objP.mode = strB;
			}
			else if (strB === 'sound')
			{
				objP.sound = strC === 'sel' ? 0 : this.needSound(arrA_a[2]).id;
			}
			else if (strB === 'to')
			{
				if (strC === 'sel')
				{
					objP.from = 0;
				}
				else
				{
					arrT = strC.split('-');
					intI = int(arrT[0], 'channel', 1, MAXCH);
					objP.to = arrT[1] === undefined ? intI : int(arrT[1], 'channel', intI, MAXCH);
					objP.from = intI;
					objP.last = objP.to - intI; // the first note takes the first channel
				}
			}
			else if (strB === 'at')
			{
				objP.step = int(arrA_a[2], 'step', 1, MAXSTEPS);
				if (!objP.from)
				{
					this.keys.step = objP.step;
				}
			}
			else if (strB === 'pads')
			{
				objP.first = 0;
				objP.launch = [];
				if (strC !== 'off')
				{
					objP.first = int(arrA_a[2], 'first note', 1, 127);
					intN = arrA_a[3] === undefined ? 16 : int(arrA_a[3], 'count', 1, 64);
					for (intI = 0; intI < intN; intI++)
					{
						objP.launch.push(this.song.pads[intI] || null);
					}
				}
			}
			else if (strB === 'name')
			{
				objP.user = arrA_a[2] || '';
			}
			else if (strB === 'clear')
			{
				delete objM.players[objP.ref];
				if (objP.ref === 'all')
				{
					objM.players.all = objP = midiNew();
				}
			}
			this.rev++;
			objC_a.out(strB === 'clear' && objP.ref !== 'all' ? objP.ref + ': as all' : midiText(this, objP));
		}
	});
	cmd('mput', 'mput <pad> <channel> <step> <sound|off> [note] [vel]', 'one step on any pad, selected or not. off is a note off (one is made if the song has none). A channel the pad does not have yet is added', true, function (arrA_a)
	{
		var objS = this.song,
			intPad = int(arrA_a[0], 'pad', 1, objS.padCount),
			intCh = int(arrA_a[1], 'channel', 1, MAXCH),
			intStep = int(arrA_a[2], 'step', 1, MAXSTEPS),
			varSnd = arrA_a[3] === 'off' ? null : this.needSound(arrA_a[3]),
			arrCh, intI;

		if (arrA_a[3] === 'off')
		{
			for (intI = 0; intI < objS.sounds.length && !varSnd; intI++)
			{
				varSnd = objS.sounds[intI].wave === 'off' ? objS.sounds[intI] : null;
			}
			if (!varSnd)
			{
				this.exec('snd ' + (this.findSound('off') ? 'noteoff' : 'off') + ' off');
				varSnd = objS.sounds[objS.sounds.length - 1];
			}
		}
		if (!objS.pads[intPad - 1])
		{
			objS.pads[intPad - 1] = padNew(objS.channels.length);
		}
		arrCh = objS.pads[intPad - 1].channels;
		while (arrCh.length < intCh)
		{
			arrCh.push(newChannel(arrCh.length + 1));
		}
		if (intStep <= arrCh[intCh - 1].len)
		{
			arrCh[intCh - 1].steps[intStep] = cellMake(varSnd.id, arrA_a[4] === undefined ? undefined : noteArg(arrA_a[4]), arrA_a[5] === undefined ? undefined : num(arrA_a[5], 'velocity', 0, 1));
		}
		else
		{
			fail('step ' + intStep + ' is past the channel length ' + arrCh[intCh - 1].len);
		}
	});
	cmd('press', 'press <key> <sound> [note] [vel]', 'play a sound and hold it: a chip sound sounds until letgo <key>, the others play as hit does. The key is any word: each finger, object or player has its own', false, function (arrA_a)
	{
		if (arrA_a.length < 2)
		{
			fail('press <key> <sound> [note] [vel]');
		}
		var varSnd = this.needSound(arrA_a[1]);
		this.emit({ type: 'press', key: arrA_a[0], sound: varSnd, note: arrA_a[2] === undefined ? undefined : noteArg(arrA_a[2]), vel: arrA_a[3] === undefined ? DEFVEL : num(arrA_a[3], 'velocity', 0, 1), pan: panOf(undefined, varSnd, null), mod: this.voiceOf(varSnd) });
	}, true);

	// ---- keys: type notes from the keyboard into the selected instrument. 1-9 pick the octave, a-g play and enter a note (shift = sharp) at the cursor (channel, step), then the cursor moves on one step.
	// space = rest (skip a step), backspace = step back and clear, delete = clear here, arrows move the cursor, esc leaves.
	var KEYSEMI = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 },
		NOTENAME = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
	m_varP.lastTake = function ()
	{
		var varBest = null;
		this.song.sounds.forEach(function (objS_a)
		{
			if (objS_a.wave === 'sample' && /^mic take/i.test(objS_a.file || '') && (!varBest || objS_a.id > varBest.id))
			{
				varBest = objS_a;
			}
		});
		return varBest;
	};
	m_varP.keySound = function ()
	{
		var varResult;
		var varDone = false;
		var varK = this.keys,
			arrS = this.song.sounds,
			intI;
		for (intI = 0; intI < arrS.length; intI++)
		{
			if (arrS[intI].id === varK.sound)
			{
				varResult = arrS[intI];
				varDone = true;
				break;
			}
		}

		if (!varDone)
		{
			if (!arrS.length)
			{
				varResult = null;
			}
			else
			{
				varK.sound = Engine.sortedSounds(arrS)[0].id;
				varResult = Engine.sortedSounds(arrS)[0];
			}
		}

		return varResult;
	};
	// the keyboard only ever sends command lines (run() also tells the screen, so each one shows in the console): a-g = keys note, arrows / space / home = keys step | ch, backspace = keys back, delete = keys del
	m_varP.run = function (strLine_a)
	{
		var arrR = this.exec(strLine_a);
		if (this.onRun)
		{
			this.onRun(strLine_a, arrR);
		}
		return arrR;
	};
	m_varP.keyPress = function (strKey_a, varShift_a)
	{
		var varResult;
		var varK = this.keys,
			varCh = this.song.channels[varK.ch - 1],
			strLower = String(strKey_a).toLowerCase();

		if (!varK.on)
		{
			varResult = false;
		}
		else
		{
			if (!varCh)
			{
				varK.ch = 1;
				varCh = this.song.channels[0];
			}
			var varStep = varK.step > varCh.len ? 1 : varK.step;

			function wrap(intS_a)
			{
				return intS_a > varCh.len ? 1 : (intS_a < 1 ? varCh.len : intS_a);
			}

			if (/^[1-9]$/.test(strKey_a))
			{
				this.run('keys oct ' + strKey_a);
				varResult = true;
			}
			else
			{
				if (KEYSEMI[strLower] !== undefined && String(strKey_a).length === 1)
				{
					this.run('keys note ' + ((varK.oct + 1) * 12 + KEYSEMI[strLower] + (varShift_a ? 1 : 0)));
					varResult = true;
				}
				else
				{
					if (strKey_a === ' ' || strKey_a === 'ArrowRight')
					{
						this.run('keys step ' + wrap(varStep + 1));
						varResult = true;
					}
					else
					{
						if (strKey_a === 'ArrowLeft')
						{
							this.run('keys step ' + wrap(varStep - 1));
							varResult = true;
						}
						else
						{
							if (strKey_a === 'Backspace')
							{
								this.run('keys back');
								varResult = true;
							}
							else
							{
								if (strKey_a === 'Delete')
								{
									this.run('keys del');
									varResult = true;
								}
								else
								{
									if (strKey_a === 'ArrowUp')
									{
										this.run('keys ch ' + Math.max(1, varK.ch - 1));
										varResult = true;
									}
									else
									{
										if (strKey_a === 'ArrowDown')
										{
											this.run('keys ch ' + Math.min(this.song.channels.length, varK.ch + 1));
											varResult = true;
										}
										else
										{
											if (strKey_a === 'Home')
											{
												this.run('keys step 1');
												varResult = true;
											}
											else
											{
												varResult = false;
											}
										}
									}
								}
							}
						}
					}
				}
			}
		}

		return varResult;
	};
	cmd('keys', 'keys [on [sound] | off | <sound> | sound <sound> | oct <1-9> | ch <n> [step] | step <n> | note <note> | back | del]', 'note entry from the keyboard for one instrument: keys on kick (or the KEYS button) then 1-9 sets the octave, a-g enters a note at the cursor on the selected channel and step (shift = sharp), space rests, backspace steps back and clears, arrows move the cursor, esc leaves. These are all commands: note enters a note (C4, F#3 or 0-127) and moves on, back and del clear, sound picks the instrument without turning keys on. keys with nothing toggles it. Placing a note plays it once, but not in live mode (live on): live editing makes no noise in a performance', false, function (arrA_a, objC_a)
	{
		var varK = this.keys,
			strSub = arrA_a[0] ? arrA_a[0].toLowerCase() : '',
			varSelf = this;

		function status()
		{
			var varS = varSelf.keySound();
			return 'keys ' + (varK.on ? 'on' : 'off') + ': ' + (varS ? Engine.soundCode(varS) + ' ' + varS.name : 'no sound') + ', octave ' + varK.oct + ', channel ' + varK.ch + ', step ' + varK.step;
		}

		function chan()
		{
			var varCh = varSelf.song.channels[varK.ch - 1];
			if (!varCh)
			{
				varK.ch = 1;
				varCh = varSelf.song.channels[0];
			}
			if (varK.step > varCh.len)
			{
				varK.step = 1;
			}
			return varCh;
		}

		if (!strSub)
		{
			varK.on = !varK.on;
			if (varK.on && !this.keySound())
			{
				varK.on = false;
				fail('make a sound first: snd kick');
			}
			objC_a.out(status() + (varK.on ? '  (esc or keys to leave)' : ''));
			this.rev++;
		}
		else
		{
			if (strSub === 'off')
			{
				varK.on = false;
				this.rev++;
				objC_a.out('keys off');
			}
			else
			{
				if (strSub === 'oct')
				{
					varK.oct = int(arrA_a[1], 'octave', 1, 9);
					this.rev++;
					objC_a.out(status());
				}
				else
				{
					if (strSub === 'ch')
					{
						varK.ch = int(arrA_a[1], 'channel', 1, this.song.channels.length);
						if (arrA_a[2] !== undefined)
						{
							varK.step = int(arrA_a[2], 'step', 1, this.song.channels[varK.ch - 1].len);
						}
						this.rev++;
						objC_a.out(status());
					}
					else
					{
						if (strSub === 'step')
						{
							varK.step = int(arrA_a[1], 'step', 1, this.song.channels[varK.ch - 1].len);
							this.rev++;
							objC_a.out(status());
						}
						else
						{
							if (strSub === 'sound')
							{
								varK.sound = this.needSound(arrA_a[1]).id;
								this.rev++;
								objC_a.out(status());
							}
							else
							{
								if (strSub === 'back')
								{
									var varCb = chan();
									varK.step = varK.step > 1 ? varK.step - 1 : varCb.len;
									this.exec('del ' + varCb.id + ' ' + varK.step);
									this.rev++;
									objC_a.out(status());
								}
								else
								{
									if (strSub === 'del')
									{
										var varCd = chan();
										this.exec('del ' + varCd.id + ' ' + varK.step);
										this.rev++;
										objC_a.out(status());
									}
									else
									{
										if (strSub === 'note')
										{
											var varSnd = this.keySound();
											if (!varSnd)
											{
												fail('make a sound first: snd kick');
											}
											var varCn = chan(),
												varMidi = noteArg(arrA_a[1]),
												arrR = this.exec('ch ' + varCn.id + ' ' + soundCode(varSnd) + ' at ' + varK.step + ':' + varMidi);
											if (!arrR.ok)
											{
												fail(arrR.out.join(' '));
											}
											if (!this.liveOn)
											{
												this.emit({ type: 'hit', sound: varSnd, note: varMidi, vel: 0.8, mod: this.voiceOf(varSnd), pan: panOf(undefined, varSnd, varCn) });
											} // placing a note plays it once, except in live mode (live editing makes no noise in a performance)
											objC_a.out(midiToNote(varMidi) + ' at channel ' + varCn.id + ' step ' + varK.step);
											varK.step = varK.step + 1 > varCn.len ? 1 : varK.step + 1;
											this.rev++;
										}
										else
										{
											var varName = strSub === 'on' ? arrA_a[1] : arrA_a[0];
											if (varName)
											{
												varK.sound = this.needSound(varName).id;
											}
											if (!this.keySound())
											{
												fail('make a sound first: snd kick');
											}
											varK.on = true;
											this.rev++;
											objC_a.out(status() + '  (esc or keys to leave)');
										}
									}
								}
							}
						}
					}
				}
			}
		}
	}, false);
	cmd('take', 'take <sound> <pad> [channel]', 'put a sound on step 1 of a channel of any pad (the pad does not have to be the one you are editing): where a recorded piece of voice lands', true, function (arrA_a, objC_a)
	{
		if (arrA_a.length < 2)
		{
			fail('take <sound> <pad> [channel]');
		}
		var varSnd = this.needSound(arrA_a[0]),
			varPad = int(arrA_a[1], 'pad', 1, this.song.padCount),
			varChn = arrA_a[2] ? int(arrA_a[2], 'channel', 1, MAXCH) : this.keys.ch,
			objP = this.song.pads[varPad - 1];
		if (!objP)
		{
			objP = this.song.pads[varPad - 1] = padNew(this.song.channels.length);
		}
		while (objP.channels.length < varChn)
		{
			objP.channels.push(newChannel(objP.channels.length + 1));
		}
		objP.channels[varChn - 1].steps[1] = cellMake(varSnd.id);
		objC_a.out(soundCode(varSnd) + ' on pad ' + varPad + ' channel ' + varChn + ' step 1');
	});
	cmd('mic', 'mic [on | off | rec | stop | test | replay | play | devices | device <n> | gain <0.1-8> | monitor <0-8> | pan <1-5> | status]', 'the live microphone: mic on opens it (the browser asks once); a sound with  voc mic  is then shaped by what you say or sing into it, live; mic rec / mic stop record a take that becomes a new sample sound; mic monitor 0.5 plays the live input through the mix (1 is the mic as it comes in, up to 8 for a quiet mic; use headphones)', false, function (arrA_a, objC_a)
	{
		var strSub = (arrA_a[0] || 'status').toLowerCase(),
			objM = this.mic;

		if (strSub === 'status')
		{
			objC_a.out('mic: ' + (objM.on ? 'on' : 'off') + (objM.rec ? ', recording' : '') + ', level ' + Math.round((objM.level || 0) * 100) + '%, gain ' + objM.gain + ', monitor ' + objM.monitor + ', pan ' + objM.pan);
		}
		else
		{
			if (strSub === 'on' || strSub === 'off')
			{
				this.emit({ type: 'mic', op: strSub });
				objC_a.out('mic ' + strSub + (strSub === 'on' ? ' (allow the microphone if the browser asks)' : ''));
			}
			else
			{
				if (strSub === 'rec')
				{
					if (objM.rec)
					{
						fail('already recording: mic stop');
					}

					if (!objM.on)
					{
						objM.sync = !!this.songMode;
						this._recPad = null;
						this.emit({ type: 'mic', op: 'on', then: 'rec' });
						objC_a.out('opening the microphone, then recording ... mic stop to finish (it switches itself off after)');
					}
					else
					{
						objM.sync = !!this.songMode;
						this._recPad = null;
						this.emit({ type: 'mic', op: 'rec' });
						objC_a.out(objM.sync ? 'recording with the song: each pad gets its own piece of your voice (it starts at the next pad; mic stop to finish)' : 'recording ... mic stop to finish');
					}
				}
				else
				{
					if (strSub === 'play')
					{
						var varTake = this.lastTake();
						if (!varTake)
						{
							fail('no recording yet: mic rec, talk, mic stop');
						}
						this.emit({ type: 'hit', sound: varTake, note: undefined, vel: 0.9, mod: this.voiceOf(varTake) });
						objC_a.out('playing ' + soundCode(varTake) + ' ' + varTake.name);
					}
					else
					{
						if (strSub === 'stop')
						{
							if (!objM.rec)
							{
								fail('not recording');
							}
							this.emit({ type: 'mic', op: 'stop', pad: this._recPad });
							this._recPad = null;
							objC_a.out(objM.sync ? 'stopped; the last piece goes on its pad' : 'stopped; the take becomes a sample sound');
						}
						else
						{
							if (strSub === 'devices')
							{
								this.emit({ type: 'mic', op: 'devices' });
								objC_a.out('listing microphones ...');
							}
							else
							{
								if (strSub === 'device')
								{
									var varDn = int(arrA_a[1], 'device number (mic devices lists them)', 1, 99);
									this.emit({ type: 'mic', op: 'device', value: varDn });
									objC_a.out('using microphone ' + varDn);
								}
								else
								{
									if (strSub === 'test')
									{
										if (!objM.testing)
										{
											objM.testing = true;
											objM._prevMon = objM.monitor;
											objM.monitor = Math.max(objM.monitor, 1);
											this.emit({ type: 'mic', op: 'monitor', value: objM.monitor });
											this.emit({ type: 'mic', op: 'test', start: true });
											objC_a.out('mic test: talk, you should hear yourself (mic test again to stop, then mic replay plays it back)');
										}
										else
										{
											objM.testing = false;
											objM.monitor = objM._prevMon || 0;
											this.emit({ type: 'mic', op: 'monitor', value: objM.monitor });
											this.emit({ type: 'mic', op: 'test', start: false });
											objC_a.out('mic test stopped (mic replay plays it back)');
										}
									}
									else
									{
										if (strSub === 'replay')
										{
											this.emit({ type: 'mic', op: 'replay' });
											objC_a.out('replaying the mic test');
										}
										else
										{
											if (strSub === 'gain')
											{
												var varGv = num(arrA_a[1], 'mic gain', 0.1, 8);
												this.mic.gain = varGv;
												this.emit({ type: 'mic', op: 'gain', value: varGv });
												objC_a.out('mic gain ' + varGv + ' (boosts the microphone itself: what you hear, the vocoder and recorded takes)');
											}
											else
											{
												if (strSub === 'pan')
												{
													var varPv = panArg(arrA_a[1]);
													this.mic.pan = varPv;
													this.emit({ type: 'mic', op: 'pan', value: varPv });
													objC_a.out('mic pan ' + varPv + ' (' + PANNAME[varPv - 1] + ')');
												}
												else
												{
													if (strSub === 'monitor')
													{
														var varV = num(arrA_a[1], 'monitor level', 0, 8);
														this.mic.monitor = varV;
														this.emit({ type: 'mic', op: 'monitor', value: varV });
														objC_a.out('mic monitor ' + varV + (varV > 0 ? ' (headphones, or it will feed back)' : ''));
													}
													else
													{
														fail('mic on | off | rec | stop | test | replay | play | devices | device <n> | gain <0.1-8> | monitor <0-8> | pan <1-5> | status');
													}
												}
											}
										}
									}
								}
							}
						}
					}
				}
			}
		}
	});
	cmd('play', 'play', 'run the tick; if the song has a sequence it plays the song from the start (pad <n> or song stop pins one pad to loop instead)', false, function (varA_a, varC_a)
	{
		if (this.liveOn && !this.songMode)
		{
			this.songMode = { pos: this.song.pad - 2, left: 0, once: false, live: true };
			this.pinned = false;
			this.stopGen++;
			this.tick = 0;
			this.playing = true;
		}
		else
		{
			if (!this.songMode && (this.liveOn || !this.pinned) && this.song.seq.length)
			{
				this.exec('song play');
			}
			else
			{
				this.playing = true;
			}
		}
	});
	cmd('stop', 'stop', 'halt the tick (position stays)', false, function ()
	{
		this.playing = false;
		this.stopGen++;
		this._tempoRestore();
	});
	cmd('rewind', 'rewind', 'back to step 1', false, function ()
	{
		this.tick = 0;
		this.stopGen++;
	});

	// ---- record / script / replay
	cmd('rec', 'rec [stop]', 'record the commands you type, with their tick, into the song script', false, function (arrA_a, objC_a)
	{
		if (arrA_a[0] === 'stop')
		{
			if (!this.rec)
			{
				fail('not recording');
			}
			this.rec = null;
			objC_a.out('recording stopped: ' + this.song.script.length + ' script lines');
		}
		else
		{
			if (this.rec)
			{
				fail('already recording (rec stop)');
			}
			this.rec = { start: this.tick };
			objC_a.out('recording: commands are captured at their tick (script shows them, rec stop ends)');
		}
	}, false);
	cmd('script sc', 'script [del n | set n tick cmd | add tick cmd | clear]', 'show or edit the recorded script', false, function (arrA_a, objC_a)
	{
		var arrSc = this.song.script,
			strSub = arrA_a[0] ? arrA_a[0].toLowerCase() : '';

		if (!strSub)
		{
			var arrLines = ['script: ' + arrSc.length + ' lines (tick = steps since the recording began)', ''];
			arrSc.forEach(function (objEvent_a, varI_a)
			{
				arrLines.push(('   ' + (varI_a + 1)).slice(-3) + '  ' + ('     ' + objEvent_a.tick).slice(-5) + '  ' + objEvent_a.user + ': ' + objEvent_a.cmd);
			});
			objC_a.page(arrLines);
		}
		else
		{
			if (strSub === 'clear')
			{
				arrSc.length = 0;
				objC_a.out('script cleared');
			}
			else if (strSub === 'del')
			{
				var varN = int(arrA_a[1], 'line', 1, arrSc.length);
				arrSc.splice(varN - 1, 1);
				objC_a.out('line ' + varN + ' deleted');
			}
			else if (strSub === 'set')
			{
				var varN2 = int(arrA_a[1], 'line', 1, arrSc.length),
					varT = int(arrA_a[2], 'tick', 0);
				if (arrA_a.length < 4)
				{
					fail('script set <line> <tick> <command>');
				}
				arrSc[varN2 - 1].tick = varT;
				arrSc[varN2 - 1].cmd = arrA_a.slice(3).join(' ');
			}
			else if (strSub === 'add')
			{
				var varT2 = int(arrA_a[1], 'tick', 0);
				if (arrA_a.length < 3)
				{
					fail('script add <tick> <command>');
				}
				arrSc.push({ tick: varT2, user: this.user, cmd: arrA_a.slice(2).join(' ') });
			}
			else
			{
				fail('script, script del n, script set n tick cmd, script add tick cmd, script clear');
			}
			this.rev++;
		}
	}, false);
	cmd('replay', 'replay [loop | stop]', 'run the script again on the tick (loop repeats it)', false, function (arrA_a, objC_a)
	{
		if (arrA_a[0] === 'stop')
		{
			this.pending = [];
			this.replayLoop = null;
			objC_a.out('replay stopped');
		}
		else
		{
			if (!this.song.script.length)
			{
				fail('the script is empty (rec first)');
			}
			this.replayLoop = arrA_a[0] === 'loop' ? { base: this.tick, length: MAXSTEPS } : null;
			this._queueReplay(this.tick);
			this.playing = true;
			objC_a.out('replaying ' + this.song.script.length + ' lines' + (this.replayLoop ? ' (looping)' : ''));
		}
	}, false);

	// ---- save / load / export
	function songKey(varN_a)
	{
		return 'jsmm.song.' + varN_a;
	}

	function libKey(strN_a)
	{
		return 'jsmm.snd.' + strN_a;
	}

	function fileName(strN_a)
	{
		if (!/^[a-zA-Z0-9_\-]{1,24}$/.test(strN_a || ''))
		{
			fail('name: letters, digits, - _ up to 24');
		}
		return strN_a.toLowerCase();
	}
	// the song lives in memory while the page is open. save writes it to a file on disk (samples included); load opens one. Nothing is kept in the browser behind your back
	cmd('save export', 'save [name]', 'save the song to a file on your computer (one JSON file, samples included). export is the same', false, function (arrA_a, objC_a)
	{
		var strF = (fileName(arrA_a[0] || this.song.name.replace(/[^a-z0-9_\-]/gi, '_') || 'song')) + '.jsmm.json';
		this.emit({ type: 'download', name: strF, data: this.exportData() });
		this.emit({ type: 'saved' });
		objC_a.out('saved ' + strF);
	}, false);
	cmd('load import', 'load', 'open a song file from your computer (a .json made by save, or a .CYS of the CPC and Next versions; then its .KIT, if it has one). The song in memory is replaced. You can also drop the file on the screen. import file <name> is what the picker and a drop send, with the file text riding along', true, function (arrA_a, objC_a)
	{
		if ((arrA_a[0] || '').toLowerCase() === 'file')
		{
			var varP = this._payload;
			if (!varP || (typeof varP.text !== 'string' && !varP.bytes))
			{
				fail('load needs a file: use  load  to pick one, or drop it on the screen');
			}
			if (varP.bytes && cysIsKit(varP.bytes))
			{
				var intKit = cysPutKit(this.song, varP.bytes);
				if (!intKit)
				{
					fail('that kit has no sample this song plays: load its .CYS first');
				}
				objC_a.out('kit loaded (' + intKit + ' samples)');
			}
			else
			{
				var objO;
				if (varP.bytes)
				{
					if (!cysIsSong(varP.bytes))
					{
						fail('that file is not a .CYS song or a .KIT');
					}
					objO = cysSong(varP.bytes);
				}
				else
				{
					try
					{
						objO = JSON.parse(varP.text);
					}
					catch (objErr)
					{
						fail('that file is not valid JSON (' + objErr.message + ')');
					}
				}
				this.fromJSON(objO);
				this.tick = 0;
				this.rev++;
				this.emit({ type: 'saved' });
				if (this.playing)
				{
					this.exec('play'); // a loaded song starts from its beginning: the song list, or live mode from the selected pad
				}
				objC_a.out('loaded ' + this.song.name + ' (' + this.song.sounds.length + ' sounds)');
			}
		}
		else
		{
			this.emit({ type: 'import' });
			objC_a.out('choose a .json or .CYS song file');
		}
	}, false);
	cmd('lib', 'lib save <sound> [name] | load <name> | ls | rm <name>', 'the sound library: sounds kept across songs', true, function (arrA_a, objC_a)
	{
		var strSub = (arrA_a[0] || '').toLowerCase();

		if (strSub === 'ls')
		{
			var arrK = this.storage.keys().filter(function (varX_a)
			{
				return varX_a.indexOf('jsmm.snd.') === 0;
			}).map(function (varX_a)
			{
				return varX_a.slice(9);
			});
			objC_a.out(arrK.length ? 'library: ' + arrK.sort().join(' ') : 'library is empty (lib save <sound>)');
		}
		else
		{
			if (strSub === 'save')
			{
				var varSnd = this.needSound(arrA_a[1]),
					strN = fileName(arrA_a[2] || varSnd.name);
				this.storage.set(libKey(strN), JSON.stringify(varSnd));
				objC_a.out('library: saved ' + strN);
			}
			else
			{
				if (strSub === 'rm')
				{
					this.storage.del(libKey(fileName(arrA_a[1])));
					objC_a.out('library: removed');
				}
				else
				{
					if (strSub === 'load')
					{
						var strNm = fileName(arrA_a[1]),
							varRaw = this.storage.get(libKey(strNm));
						if (varRaw === null)
						{
							fail('no library sound ' + strNm);
						}
						var objS = JSON.parse(varRaw),
							varOld = this.findSound(validName(arrA_a[2] || objS.name));
						delete objS.voc;
						objS.name = validName(arrA_a[2] || objS.name);
						objS.id = varOld ? varOld.id : this.song.nextSoundId++;
						if (!/^[A-Z]$/.test(String(objS.cat)))
						{
							objS.cat = defaultCat(objS.name);
						}
						objS.num = varOld ? varOld.num : freeNum(this.song.sounds, objS.cat, null);
						if (varOld)
						{
							this.song.sounds[this.song.sounds.indexOf(varOld)] = objS;
						}
						else
						{
							this.song.sounds.push(objS);
						}
						objC_a.out('library: loaded ' + fmtSound(objS));
					}
					else
					{
						fail('lib save <sound> [name] | lib load <name> [as] | lib ls | lib rm <name>');
					}
				}
			}
		}
	}, false);
	cmd('wav', 'wav [passes | song]', 'render the selected pad to a WAV file (passes of 64 steps, default 2), or with  song  the pad sequence once through', false, function (arrA_a, objC_a)
	{
		var varN;
		if (arrA_a[0] === 'song')
		{
			varN = this.song.seq.reduce(function (intT_a, objE_a)
			{
				return intT_a + objE_a.loops;
			}, 0);
			if (!varN)
			{
				fail('the song has no pads yet (song add 1 2 3)');
			}
			this.emit({ type: 'wav', passes: varN, song: true });
			objC_a.out('rendering the song (' + varN + ' passes)...');
		}
		else
		{
			varN = arrA_a[0] ? int(arrA_a[0], 'passes', 1, 64) : 2;
			this.emit({ type: 'wav', passes: varN });
			objC_a.out('rendering ' + varN + ' passes...');
		}
	}, false);
	cmd('user', 'user <name>', 'who is typing (stamped on recorded commands)', false, function (arrA_a, objC_a)
	{
		if (!/^[a-zA-Z0-9_]{1,12}$/.test(arrA_a[0] || ''))
		{
			fail('user <name> (letters and digits)');
		}
		this.user = arrA_a[0];
		objC_a.out('user ' + this.user);
	}, false);

	Engine.COMMANDS = COMMANDS;
	Engine.commandNames = function ()
	{
		return Object.keys(COMMANDS);
	};
	return Engine;
});
