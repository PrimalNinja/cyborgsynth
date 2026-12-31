// JSound - sound effects and tunes, the way 8-bit sound chips make them (WebAudio, nothing to load):
// a few channels, each playing one sound at a time - a square wave tone or noise - whose pitch
// slides and whose volume fades to nothing over its length. Pitches are given as an AY / YM chip's
// periods (higher = lower note), so sounds from 8-bit games carry over as they are.
//
//   var objSound = new JSound({ channels:3 });
//   objSound.addSoundsToLibrary([ { name:'drop', period:60, slide:4, volume:13, frames:6, noise:true } ]);
//   objSound.addTunesToLibrary([ { name:'theme', channel:0, volume:10, loop:true, notes:[ [166, 18], [0, 9], ... ] } ]);
//   objSound.playSoundByName('drop', 2);  objSound.playTune('theme');
//   objSound.update();      <- once a game iteration (the slides, fades and tunes move on a step)
//
// Samples (recorded sound, such as a game's voice): 8-bit unsigned mono (128 = silence) at any
// rate, given as base64 text so they load from a .js file (a page opened from disk can't fetch
// files). One sample plays at a time, on its own, beside the channels:
//   objSound.addSamplesToLibrary([ { name:'taken', rate:13671, data:'gICA...' } ]);
//   objSound.playSample('taken', 1);   objSound.isSamplePlaying();   objSound.stopSample();
//
// Browsers only start sound after the player has touched, clicked or pressed a key: JSound
// starts itself on the first of those.
//
// When the page goes out of the foreground (another tab, minimised, phone locked) the sound
// pauses, and carries on from where it was when the page comes back (option pauseifhidden:false
// to keep it going).
//
// Voices: for a player that keeps its own time (a tracker). A voice is a chip's channel with its
// parts open to be set ahead on the audio clock: a square, saw, triangle, pulse of any width and
// noise, each with a level, then a resonant four pole filter, a second filter, a volume and a pan:
//   var objSound = new JSound({ channels:0, audio:objAudio, output:objNode });   <- plays into audio you have
//   objSound.openVoice(0, 'square noise');
//   objSound.setVoice(0, 'frequency', 440, t0, 440, t0 + 0.02);   <- from a value to a value, from a time to a time
//   objSound.flushVoices();      <- what has been set so far, to the audio
//   objSound.cutVoice(0, t);  objSound.cutVoices(t);       <- everything set after t is dropped: silence
//
// Standalone: it carries its own helpers and needs nothing else on the page; destroy() lets go of
// everything it listens to and closes its audio (a window closing, a game ending).
//
// (c) 2026 Cyborg Unicorn Pty Ltd - MIT License
function JSound(objOptions_a)
{
	// its own helpers (as PotentJS's utils.js), so it needs nothing else on the page
	function isFunction(fn_a)
	{
		var getType = {};
		return (fn_a && (getType.toString.call(fn_a) === '[object Function]'));
	}

	function processArray(arr_a, cb_a)
	{
		var intRowNum = 1;
		var intI = 0;
		var blnAbort = false;

		if (arr_a !== null)
		{
			while ((!blnAbort) && (intI < arr_a.length))
			{
				if (arr_a[intI] !== undefined)
				{
					if (isFunction(cb_a))
					{
						blnAbort = cb_a(arr_a[intI], intRowNum, intI);
					}
				}
				intRowNum++;
				intI++;
			}
		}
	}

	var DEF_CHANNELS = 3;
	var DEF_CLOCK = 1750000;			// the sound chip's clock: a tone's frequency is clock / (16 * period)
	var DEF_VOLUME = 0.25;				// the loudest a channel gets (of 1)

	var m_objThis = this;
	var m_objOptions = objOptions_a;
	var m_objAudio = null;
	var m_objMaster = null;
	var m_arrChannels = [];
	var m_arrSoundLibrary = [];
	var m_arrTuneLibrary = [];
	var m_objTune = null;
	var m_blnEnabled = true;
	var m_objNoise = null;
	var m_arrSampleLibrary = [];		// { name, rate, data (base64), buffer (made once the sound has started) }
	var m_objSample = null;				// the sample playing: its source node
	var m_objSampleGain = null;

	if (m_objOptions === undefined) { m_objOptions = {}; }
	if (m_objOptions.channels === undefined) { m_objOptions.channels = DEF_CHANNELS; }
	if (m_objOptions.clock === undefined) { m_objOptions.clock = DEF_CLOCK; }
	if (m_objOptions.volume === undefined) { m_objOptions.volume = DEF_VOLUME; }
	if (m_objOptions.pauseifhidden === undefined) { m_objOptions.pauseifhidden = true; }
	if (m_objOptions.samplevolume === undefined) { m_objOptions.samplevolume = 1; }
	if (m_objOptions.audio === undefined) { m_objOptions.audio = null; }		// an AudioContext to use (the page's own: JSound does not start, pause or close it)
	if (m_objOptions.output === undefined) { m_objOptions.output = null; }		// the node to play into (with audio)

	var m_arrVoices = [];				// the voices opened (openVoice)
	var m_objPulseCurve = null;			// turns a saw into a pulse
	var m_objDriveCurve = null;			// the four pole filter's overdrive

	for (var intI = 0; intI < m_objOptions.channels; intI++)
	{
		m_arrChannels.push({ osc:null, oscgain:null, noise:null, noisegain:null, period:0, slide:0, volume:0, total:0, left:0, isnoise:false });
	}

	// ====================================================================================================
	// STARTING (on the first touch, click or key)

	function start()
	{
		if (m_objAudio === null)
		{
			var AudioContext = window.AudioContext || window.webkitAudioContext;
			if ((m_objOptions.audio !== null) || (AudioContext !== undefined))
			{
				m_objAudio = (m_objOptions.audio !== null) ? m_objOptions.audio : new AudioContext();
				var objOutput = (m_objOptions.output !== null) ? m_objOptions.output : m_objAudio.destination;
				m_objMaster = m_objAudio.createGain();
				m_objMaster.gain.value = m_objOptions.volume;
				m_objMaster.connect(objOutput);
				m_objSampleGain = m_objAudio.createGain();
				m_objSampleGain.gain.value = m_objOptions.samplevolume;
				m_objSampleGain.connect(objOutput);

				// a second of white noise, played faster or slower for the noise's pitch
				m_objNoise = m_objAudio.createBuffer(1, m_objAudio.sampleRate, m_objAudio.sampleRate);
				var arrData = m_objNoise.getChannelData(0);
				for (var intI = 0; intI < arrData.length; intI++)
				{
					arrData[intI] = Math.random() * 2 - 1;
				}

				for (var intC = 0; intC < m_arrChannels.length; intC++)
				{
					var objChannel = m_arrChannels[intC];
					objChannel.oscgain = m_objAudio.createGain();
					objChannel.oscgain.gain.value = 0;
					objChannel.oscgain.connect(m_objMaster);
					objChannel.osc = m_objAudio.createOscillator();
					objChannel.osc.type = 'square';
					objChannel.osc.connect(objChannel.oscgain);
					objChannel.osc.start();
					objChannel.noisegain = m_objAudio.createGain();
					objChannel.noisegain.gain.value = 0;
					objChannel.noisegain.connect(m_objMaster);
					objChannel.noise = m_objAudio.createBufferSource();
					objChannel.noise.buffer = m_objNoise;
					objChannel.noise.loop = true;
					objChannel.noise.connect(objChannel.noisegain);
					objChannel.noise.start();
				}
			}
		}
		if ((m_objOptions.audio === null) && (m_objAudio !== null) && (m_objAudio.state === 'suspended'))
		{
			m_objAudio.resume();
		}
	}

	// out of the foreground: the sound held where it is; back: it carries on
	function isHidden()
	{
		return (document.hidden === true) || (document.webkitHidden === true);
	}

	function visibilityChanged()
	{
		if (m_objOptions.pauseifhidden && (m_objAudio !== null))
		{
			if (isHidden())
			{
				if (m_objAudio.state === 'running') { m_objAudio.suspend(); }
			}
			else
			{
				if (m_objAudio.state === 'suspended') { m_objAudio.resume(); }
			}
		}
	}

	if (m_objOptions.audio === null)
	{
		document.addEventListener('visibilitychange', visibilityChanged, false);
		document.addEventListener('webkitvisibilitychange', visibilityChanged, false);

		window.addEventListener('keydown', start, false);
		window.addEventListener('mousedown', start, false);
		window.addEventListener('touchstart', start, false);
		window.addEventListener('touchend', start, false);
	}
	else
	{
		start();			// audio that is there already: nothing to wait for
	}

	// lets go of everything: the listeners, the sound, the audio itself
	this.destroy = function()
	{
		document.removeEventListener('visibilitychange', visibilityChanged, false);
		document.removeEventListener('webkitvisibilitychange', visibilityChanged, false);
		window.removeEventListener('keydown', start, false);
		window.removeEventListener('mousedown', start, false);
		window.removeEventListener('touchstart', start, false);
		window.removeEventListener('touchend', start, false);
		if (m_objAudio !== null)
		{
			if ((m_objOptions.audio === null) && (typeof m_objAudio.close === 'function'))
			{
				m_objAudio.close();
			}
			m_objAudio = null;
		}
	};

	// ====================================================================================================
	// PLAYING

	// a chip volume (0-15) as a gain: each step about 3dB, as the chips do
	function gainOf(intVolume_a)
	{
		var fltResult = 0;
		if (intVolume_a > 0)
		{
			fltResult = Math.pow(2, (intVolume_a - 15) / 2);
		}
		return fltResult;
	}

	// a channel's sound as it is now, to the WebAudio nodes
	function sendChannel(objChannel_a)
	{
		if (m_objAudio !== null)
		{
			var fltTime = m_objAudio.currentTime;
			var intVolume = 0;
			if ((objChannel_a.left > 0) && (objChannel_a.period > 0) && m_blnEnabled)
			{
				intVolume = Math.ceil(objChannel_a.volume * objChannel_a.left / objChannel_a.total);
			}

			if (objChannel_a.isnoise)
			{
				// the chip's noise: clock / (16 * period) changes a second, the buffer has sampleRate
				var fltRate = (m_objOptions.clock / (16 * Math.max(1, objChannel_a.period))) / m_objAudio.sampleRate;
				fltRate = Math.max(0.02, Math.min(1, fltRate));
				objChannel_a.noise.playbackRate.setValueAtTime(fltRate, fltTime);
				objChannel_a.noisegain.gain.setValueAtTime(gainOf(intVolume), fltTime);
				objChannel_a.oscgain.gain.setValueAtTime(0, fltTime);
			}
			else
			{
				var fltFrequency = m_objOptions.clock / (16 * Math.max(1, objChannel_a.period));
				fltFrequency = Math.max(20, Math.min(20000, fltFrequency));
				objChannel_a.osc.frequency.setValueAtTime(fltFrequency, fltTime);
				objChannel_a.oscgain.gain.setValueAtTime(gainOf(intVolume), fltTime);
				objChannel_a.noisegain.gain.setValueAtTime(0, fltTime);
			}
		}
	}

	// play a sound on a channel (it replaces what the channel was playing):
	// period (the pitch: an AY period, 1-4095; noise 1-31), slide (added to the period each
	// iteration), volume (0-15: where it starts; it fades to 0), frames (its length in iterations)
	this.play = function(intChannel_a, intPeriod_a, intSlide_a, intVolume_a, intFrames_a, blnNoise_a)
	{
		if ((intChannel_a >= 0) && (intChannel_a < m_arrChannels.length) && (intFrames_a > 0))
		{
			var objChannel = m_arrChannels[intChannel_a];
			objChannel.period = intPeriod_a;
			objChannel.slide = intSlide_a;
			objChannel.volume = intVolume_a;
			objChannel.total = intFrames_a;
			objChannel.left = intFrames_a;
			objChannel.isnoise = (blnNoise_a === true);
			sendChannel(objChannel);
		}
	};

	// is a channel playing?
	// a sample's AudioBuffer: its 8-bit bytes (base64) as -1 .. 1, at its own rate (made the first
	// time it's played)
	function sampleBuffer(objSample_a)
	{
		var strBytes, arrData, intI;
		if ((objSample_a.buffer === null) && (m_objAudio !== null))
		{
			strBytes = window.atob(objSample_a.data);
			objSample_a.buffer = m_objAudio.createBuffer(1, Math.max(1, strBytes.length), objSample_a.rate);
			arrData = objSample_a.buffer.getChannelData(0);
			for (intI = 0; intI < strBytes.length; intI++)
			{
				arrData[intI] = (strBytes.charCodeAt(intI) - 128) / 128;
			}
		}
		return objSample_a.buffer;
	}

	this.addSamplesToLibrary = function(arrSamples_a)
	{
		processArray(arrSamples_a, function(objSample_a)
		{
			m_arrSampleLibrary.push({ name:objSample_a.name, rate:objSample_a.rate, data:objSample_a.data, buffer:null });
		});
	};

	// play a sample (it replaces one playing): fltVolume_a 0-1 (default 1); false if there's no
	// such sample or the sound hasn't started yet (no touch, click or key so far)
	this.playSample = function(strName_a, fltVolume_a)
	{
		var blnResult = false;
		var objFound = null;
		processArray(m_arrSampleLibrary, function(objSample_a)
		{
			if (objSample_a.name === strName_a) { objFound = objSample_a; }
			return objFound !== null;
		});
		if ((objFound !== null) && (m_objAudio !== null) && m_blnEnabled)
		{
			m_objThis.stopSample();
			var objGain = m_objAudio.createGain();
			objGain.gain.value = (fltVolume_a === undefined) ? 1 : fltVolume_a;
			objGain.connect(m_objSampleGain);
			m_objSample = m_objAudio.createBufferSource();
			m_objSample.buffer = sampleBuffer(objFound);
			m_objSample.connect(objGain);
			m_objSample.onended = function()
			{
				m_objSample = null;
			};
			m_objSample.start();
			blnResult = true;
		}
		return blnResult;
	};

	this.stopSample = function()
	{
		if (m_objSample !== null)
		{
			m_objSample.onended = null;
			m_objSample.stop();
			m_objSample = null;
		}
	};

	this.isSamplePlaying = function()
	{
		return m_objSample !== null;
	};

	this.isBusy = function(intChannel_a)
	{
		return (m_arrChannels[intChannel_a].left > 0);
	};

	// every channel silent, the tune stopped
	this.quiet = function()
	{
		m_objTune = null;
		for (var intC = 0; intC < m_arrChannels.length; intC++)
		{
			m_arrChannels[intC].left = 0;
			sendChannel(m_arrChannels[intC]);
		}
	};

	// sound on / off (off: everything plays silently, so turning it on again carries on)
	this.setEnabled = function(blnEnabled_a)
	{
		m_blnEnabled = blnEnabled_a;
		if (!m_blnEnabled) { m_objThis.stopSample(); }
		for (var intC = 0; intC < m_arrChannels.length; intC++)
		{
			sendChannel(m_arrChannels[intC]);
		}
	};

	this.isEnabled = function()
	{
		return m_blnEnabled;
	};

	// ====================================================================================================
	// LIBRARIES: sounds and tunes by name

	// sounds: { name, period, slide, volume, frames, noise }
	this.addSoundsToLibrary = function(arrSounds_a)
	{
		processArray(arrSounds_a, function(objSound_a)
		{
			m_arrSoundLibrary.push(objSound_a);
		});
	};

	this.playSoundByName = function(strName_a, intChannel_a)
	{
		processArray(m_arrSoundLibrary, function(objSound_a)
		{
			var blnFound = (objSound_a.name === strName_a);
			if (blnFound)
			{
				m_objThis.play(intChannel_a, objSound_a.period, objSound_a.slide, objSound_a.volume, objSound_a.frames, objSound_a.noise);
			}
			return blnFound;
		});
	};

	// tunes: { name, channel, volume, loop, notes:[ [period, frames], ... ] } (period 0: a rest)
	this.addTunesToLibrary = function(arrTunes_a)
	{
		processArray(arrTunes_a, function(objTune_a)
		{
			m_arrTuneLibrary.push(objTune_a);
		});
	};

	this.playTune = function(strName_a)
	{
		m_objTune = null;
		processArray(m_arrTuneLibrary, function(objTune_a)
		{
			var blnFound = (objTune_a.name === strName_a);
			if (blnFound)
			{
				m_objTune = { tune:objTune_a, note:0, wait:0 };
			}
			return blnFound;
		});
	};

	this.stopTune = function()
	{
		if (m_objTune !== null)
		{
			m_arrChannels[m_objTune.tune.channel].left = 0;
			sendChannel(m_arrChannels[m_objTune.tune.channel]);
		}
		m_objTune = null;
	};

	this.isTunePlaying = function()
	{
		return (m_objTune !== null);
	};

	// ====================================================================================================
	// ONCE AN ITERATION: the tune's next note when it's due, every channel's slide and fade

	this.update = function()
	{
		if (m_objTune !== null)
		{
			m_objTune.wait--;
			if (m_objTune.wait <= 0)
			{
				var arrNotes = m_objTune.tune.notes;
				if (m_objTune.note >= arrNotes.length)
				{
					if (m_objTune.tune.loop)
					{
						m_objTune.note = 0;
					}
				}
				if (m_objTune.note < arrNotes.length)
				{
					var arrNote = arrNotes[m_objTune.note];
					if (arrNote[0] > 0)
					{
						m_objThis.play(m_objTune.tune.channel, arrNote[0], 0, m_objTune.tune.volume, Math.max(1, arrNote[1] - 1), false);
					}
					m_objTune.wait = arrNote[1];
					m_objTune.note++;
				}
				else
				{
					m_objTune = null;
				}
			}
		}

		for (var intC = 0; intC < m_arrChannels.length; intC++)
		{
			var objChannel = m_arrChannels[intC];
			if (objChannel.left > 0)
			{
				objChannel.left--;
				objChannel.period += objChannel.slide;
				if (objChannel.period < 1) { objChannel.period = 1; }
				if (objChannel.isnoise && (objChannel.period > 31)) { objChannel.period = 31; }
				sendChannel(objChannel);
			}
		}
	};

	// ====================================================================================================
	// VOICES: a chip's channels with their parts open, set ahead on the audio clock

	// a gain node, silent, on its way to another
	function levelTo(objTo_a)
	{
		var objResult = m_objAudio.createGain();
		objResult.gain.value = 0;
		objResult.connect(objTo_a);
		return objResult;
	}

	// a filter (WebAudio's low pass takes its Q in dB)
	function filterOf(strType_a, fltQ_a)
	{
		var objResult = m_objAudio.createBiquadFilter();
		objResult.type = strType_a;
		objResult.Q.value = fltQ_a;
		return objResult;
	}

	// the pulse: a saw and a constant go in, halved; above the middle 1, below it -1, a narrow slope between
	function pulseCurve()
	{
		var intI;
		if (m_objPulseCurve === null)
		{
			m_objPulseCurve = new Float32Array(2049);
			for (intI = 0; intI < 2049; intI++)
			{
				m_objPulseCurve[intI] = Math.max(-1, Math.min(1, (intI - 1024) / 6));
			}
		}
		return m_objPulseCurve;
	}

	function driveCurve()
	{
		var intI;
		if (m_objDriveCurve === null)
		{
			m_objDriveCurve = new Float32Array(2049);
			for (intI = 0; intI < 2049; intI++)
			{
				m_objDriveCurve[intI] = Math.tanh((intI - 1024) / 256);
			}
		}
		return m_objDriveCurve;
	}

	// open a voice with the parts it will use (space between): 'square', 'saw', 'triangle', 'pulse',
	// 'noise', 'ladder' (the resonant four pole low pass, fed by the saw and the pulse), 'filter'.
	// What setVoice can set, all 0 to begin with:
	//   frequency (Hz), square, saw, triangle, pulse, noise (the level of each, 0-1), width (the pulse's, 0-1),
	//   noiserate (how often a second the noise changes), sawladder, pulseladder (the level into the four
	//   pole filter), cutoff (its Hz), dry, filtered (past the other filter, or through it), filterfrequency,
	//   filterq (dB), volume (0-1), pan (-1 left to 1 right)
	this.openVoice = function(intVoice_a, strParts_a)
	{
		var strParts = ' ' + strParts_a + ' ';
		var objVoice = { params:{}, last:{}, pending:{}, ends:{}, sources:[], filter:null };
		var objParams = objVoice.params;
		var objVolume, objPan, objSum, objNode, objOsc, objShaper, objOffset, objBack, objMid;

		function has(strPart_a)
		{
			return (strParts.indexOf(' ' + strPart_a + ' ') >= 0);
		}

		function oscillator(strType_a)
		{
			var objResult = m_objAudio.createOscillator();
			objResult.type = strType_a;
			objParams.frequency.push([objResult.frequency, 1]);
			objResult.start();
			objVoice.sources.push(objResult);
			return objResult;
		}

		objVolume = levelTo(m_objMaster);
		if (m_objAudio.createStereoPanner !== undefined)
		{
			objPan = m_objAudio.createStereoPanner();
			objVolume.disconnect();
			objVolume.connect(objPan);
			objPan.connect(m_objMaster);
			objParams.pan = [[objPan.pan, 1]];
		}
		objParams.volume = [[objVolume.gain, 1]];
		objParams.frequency = [];
		objSum = objVolume;

		if (has('filter'))
		{
			objSum = m_objAudio.createGain();
			objNode = levelTo(objVolume);
			objParams.dry = [[objNode.gain, 1]];
			objSum.connect(objNode);
			objNode = levelTo(objVolume);
			objParams.filtered = [[objNode.gain, 1]];
			objVoice.filter = filterOf('lowpass', 0);
			objParams.filterfrequency = [[objVoice.filter.frequency, 1]];
			objParams.filterq = [[objVoice.filter.Q, 1]];
			objSum.connect(objVoice.filter);
			objVoice.filter.connect(objNode);
		}

		if (has('square'))
		{
			objNode = levelTo(objSum);
			objParams.square = [[objNode.gain, 1]];
			oscillator('square').connect(objNode);
		}

		if (has('triangle'))
		{
			objNode = levelTo(objSum);
			objParams.triangle = [[objNode.gain, 1]];
			oscillator('triangle').connect(objNode);
		}

		if (has('noise'))
		{
			objNode = levelTo(objSum);
			objParams.noise = [[objNode.gain, 1]];
			objOsc = m_objAudio.createBufferSource();
			objOsc.buffer = m_objNoise;
			objOsc.loop = true;
			objParams.noiserate = [[objOsc.playbackRate, 1 / m_objAudio.sampleRate]];
			objOsc.connect(objNode);
			objOsc.start(0, Math.random());
			objVoice.sources.push(objOsc);
		}

		if (has('ladder'))
		{
			// 1 / ((1 + s)^4 + 3.8), in two halves: one nearly whistling just under the cutoff, one damped
			// above it. Then the overdrive
			objMid = filterOf('lowpass', 31.6);
			objNode = filterOf('lowpass', -5.07);
			objParams.cutoff = [[objMid.frequency, 0.987], [objNode.frequency, 2.219]];
			objShaper = m_objAudio.createWaveShaper();
			objShaper.curve = driveCurve();
			objMid.connect(objNode);
			objNode.connect(objShaper);
			objShaper.connect(objSum);
		}

		if (has('saw') || has('pulse'))
		{
			objOsc = oscillator('sawtooth');
			objNode = levelTo(objSum);
			objParams.saw = [[objNode.gain, 1]];
			objOsc.connect(objNode);
			if (has('ladder'))
			{
				objNode = levelTo(objMid);
				objParams.sawladder = [[objNode.gain, 0.2145]];		// (the overdrive's curve reaches 4 either way)
				objOsc.connect(objNode);
			}
		}

		if (has('pulse'))
		{
			// saw + (2 width - 1) is above 0 for the width's part of the cycle; the same constant taken off
			// again after, so the pulse is centred whatever its width
			objOffset = m_objAudio.createConstantSource();
			objOffset.offset.value = 0;
			objOffset.start();
			objVoice.sources.push(objOffset);
			objShaper = m_objAudio.createWaveShaper();
			objShaper.curve = pulseCurve();
			objShaper.oversample = '4x';
			objNode = m_objAudio.createGain();
			objNode.gain.value = 0.5;
			objNode.connect(objShaper);
			objOsc.connect(objNode);
			objOffset.connect(objNode);
			objBack = m_objAudio.createGain();
			objBack.gain.value = -1;
			objOffset.connect(objBack);
			objVoice.offset = objOffset;
			objParams.width = [[objOffset.offset, 2, -1]];
			objNode = levelTo(objSum);
			objParams.pulse = [[objNode.gain, 1]];
			objShaper.connect(objNode);
			objBack.connect(objNode);
			if (has('ladder'))
			{
				objNode = levelTo(objMid);
				objParams.pulseladder = [[objNode.gain, 0.10725]];
				objShaper.connect(objNode);
				objBack.connect(objNode);
			}
		}

		m_arrVoices[intVoice_a] = objVoice;
	};

	this.isVoiceOpen = function(intVoice_a)
	{
		return (m_arrVoices[intVoice_a] !== undefined);
	};

	// the second filter's kind: 'lowpass', 'bandpass', 'highpass' (at once: it can't be set ahead)
	this.setVoiceFilter = function(intVoice_a, strType_a)
	{
		if (m_arrVoices[intVoice_a].filter.type !== strType_a) { m_arrVoices[intVoice_a].filter.type = strType_a; }
	};

	function sendPending(objVoice_a, strWhat_a)
	{
		var objP = objVoice_a.pending[strWhat_a];
		var intI, arrTo, fltAdd;
		if ((objP !== undefined) && (objP !== null))
		{
			for (intI = 0; intI < objVoice_a.params[strWhat_a].length; intI++)
			{
				arrTo = objVoice_a.params[strWhat_a][intI];
				fltAdd = (arrTo[2] === undefined) ? 0 : arrTo[2];
				if (!objP.sent)
				{
					arrTo[0].setValueAtTime(objP.from * arrTo[1] + fltAdd, objP.start);
				}
				if (objP.to !== objP.from)
				{
					arrTo[0].linearRampToValueAtTime(objP.to * arrTo[1] + fltAdd, objP.end);
				}
			}
			objP.sent = true;
			if (objP.to !== objP.from)
			{
				objVoice_a.ends[strWhat_a] = objP.end;
				objVoice_a.pending[strWhat_a] = null;
			}
		}
	}

	// a part of a voice goes from a value at a time to a value at a time (the same twice: it is held).
	// Call it in order of time. Pieces that make one straight line are sent as one
	this.setVoice = function(intVoice_a, strWhat_a, fltFrom_a, fltStart_a, fltTo_a, fltEnd_a)
	{
		var objVoice = m_arrVoices[intVoice_a];
		var objP = objVoice.pending[strWhat_a];
		var fltWas = objVoice.last[strWhat_a];
		var fltSlope = (fltTo_a - fltFrom_a) / (fltEnd_a - fltStart_a);
		var fltOld;
		if ((objVoice.params[strWhat_a] !== undefined) && !((fltFrom_a === fltTo_a) && (fltWas === fltFrom_a) && ((objP === undefined) || (objP === null) || (objP.from === objP.to))))
		{
			fltOld = ((objP === undefined) || (objP === null) || (objP.from === objP.to)) ? 0 : (objP.to - objP.from) / (objP.end - objP.start);
			if ((fltOld !== 0) && (fltFrom_a !== fltTo_a) && (objP.to === fltFrom_a) && (Math.abs(objP.end - fltStart_a) < 0.0001) && (Math.abs(fltOld - fltSlope) <= Math.abs(fltOld) * 0.02))
			{
				objP.to = fltTo_a;			// the same line, further
				objP.end = fltEnd_a;
			}
			else
			{
				sendPending(objVoice, strWhat_a);
				if (Math.abs(fltStart_a - objVoice.ends[strWhat_a]) < 0.0001)
				{
					fltStart_a = objVoice.ends[strWhat_a];		// (rounding: it must not come before the ramp it follows)
				}
				objVoice.pending[strWhat_a] = { from:fltFrom_a, start:fltStart_a, to:fltTo_a, end:fltEnd_a, sent:false };
			}
		}
		objVoice.last[strWhat_a] = fltTo_a;
	};

	// what has been set so far, to the audio (once a step, say)
	this.flushVoices = function()
	{
		var intI, strWhat;
		for (intI = 0; intI < m_arrVoices.length; intI++)
		{
			if (m_arrVoices[intI] !== undefined)
			{
				for (strWhat in m_arrVoices[intI].pending)
				{
					if (m_arrVoices[intI].pending.hasOwnProperty(strWhat)) { sendPending(m_arrVoices[intI], strWhat); }
				}
			}
		}
	};

	// everything set for a voice after a time dropped, and it is silent from then
	this.cutVoice = function(intVoice_a, fltTime_a)
	{
		var objVoice = m_arrVoices[intVoice_a];
		var intI, strWhat, arrParams;
		if (objVoice !== undefined)
		{
			for (strWhat in objVoice.params)
			{
				if (objVoice.params.hasOwnProperty(strWhat))
				{
					arrParams = objVoice.params[strWhat];
					for (intI = 0; intI < arrParams.length; intI++)
					{
						arrParams[intI][0].cancelScheduledValues(fltTime_a);
						if (strWhat === 'volume') { arrParams[intI][0].setTargetAtTime(0, fltTime_a, 0.004); }
					}
				}
			}
			objVoice.pending = {};
			objVoice.last = {};
			objVoice.ends = {};
		}
	};

	this.cutVoices = function(fltTime_a)
	{
		var intI;
		for (intI = 0; intI < m_arrVoices.length; intI++)
		{
			m_objThis.cutVoice(intI, fltTime_a);
		}
	};

	this.closeVoices = function()
	{
		var intI, intJ;
		for (intI = 0; intI < m_arrVoices.length; intI++)
		{
			if (m_arrVoices[intI] !== undefined)
			{
				for (intJ = 0; intJ < m_arrVoices[intI].sources.length; intJ++) { m_arrVoices[intI].sources[intJ].stop(); }
			}
		}
		m_arrVoices = [];
	};
}
