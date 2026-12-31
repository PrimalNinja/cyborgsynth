// chips.js - Cyborg Synthesizer: the sound chips' voices (three AYs and two SIDs, through jsound.js) and the CPC / Next versions' .CYS songs.
// A sound with  wave chip  is a tracker instrument: 16 numbers (engine.js: CHIPFIELDS). A channel with a chip voice plays them as the chip does: one
// note at a time, held until the next one or a sound with  wave off ; the envelope, arpeggio, vibrato and slides move 50 times a second.
// (c) 2026 Cyborg Unicorn Pty Ltd

// the three AYs and the SIDs, playing into a node. One for each audio context
function CyborgChips(objAudio_a, objOutput_a)
{
	var FRAME = 0.02,
		SPARE = 15, // from here on: voices for sounds played on their own (4 AY, 4 SID)
		HANDS = 23, // from here on: voices for held notes (8 AY, 8 SID)
		AYLEVEL = 0.36,
		SIDLEVEL = 0.1,
		RATE = [4096, 2048, 819, 409, 240, 157, 110, 81, 63, 49, 40, 33, 28, 24, 20, 18], // how much an AY's envelope moves a frame
		SIDRATE = [65535, 26666, 13544, 8982, 5727, 3878, 3196, 2726, 2176, 873, 436, 272, 218, 72, 43, 27], // a SID's, a 300th of a second
		ACIDRATE = [128, 80, 56, 40, 28, 20, 14, 10, 7, 5, 4, 3, 2, 2, 1, 1], // the 303's filter envelope: the part of itself it loses, of 256
		DRUMS = [null, // the SID drums, frame by frame: [the SID's control byte, the pitch's high byte]
			[[129, 48], [17, 14], [17, 10], [17, 7], [17, 5], [16, 4], [16, 3]], // kick
			[[129, 52], [17, 16], [129, 40], [129, 36], [128, 34], [128, 32], [128, 32]], // snare
			[[129, 248], [128, 248], [128, 248]], // hat
			[[129, 19], [129, 19], [129, 4], [128, 19], [128, 19]], // clap
			[[129, 208], [129, 224], [129, 232], [128, 232], [128, 232], [128, 232], [128, 232]], // crash
			[[129, 88], [17, 60], [16, 60]], // rim
			[[17, 30], [17, 26], [17, 22], [17, 19], [16, 16], [16, 14]]]; // tom

	var m_objSound = new JSound({ channels: 0, volume: 1, audio: objAudio_a, output: objOutput_a }),
		m_arrVoices = [],
		m_arrFilters = [{ cut: 0, res: 0 }, { cut: 0, res: 0 }], // each SID has one filter, set by the last note that uses it
		m_intSpare = 0,
		m_intOrder = 0, // held notes, counted
		m_varPlus = true; // the ZXN+ version's rules (waves 3 and 7 are the 303, no filter), or the standard version's

	// one frame of an AY voice
	function ayFrame(objV_a, varT_a)
	{
		var arrIns = objV_a.ins,
			intP = Math.min(4095, Math.round(1750000 / 16 / noteHz(arpeggio(objV_a)))),
			intTime = slideTime(arrIns[15], objV_a.time),
			intSlide = arrIns[15] & 15,
			objVib = vibrato(objV_a),
			intNoise, varAmp;

		if (arrIns[15] < 32 && arrIns[15] > 0 && intTime < 16)
		{
			intP -= ((intP >> 4) * intSlide * (16 - intTime)) >> 4;
		}
		intP += objVib.sign * (((intP >> 6) * objVib.size) >> 6);
		intP = Math.max(1, Math.min(4095, intP));
		varAmp = objV_a.stage === 0 ? 0 : volumeOf(objV_a.level >> 8, objV_a.vol);
		held(objV_a, 'frequency', 1750000 / 16 / intP, varT_a);
		held(objV_a, 'square', (arrIns[0] & 7) ? 1 : 0, varT_a);
		held(objV_a, 'noise', (arrIns[0] & 8) ? 1.2 : 0, varT_a);
		if (arrIns[0] & 8)
		{
			intNoise = Math.max(1, Math.min(31, arrIns[11] + ((Math.min(16, intTime) * (arrIns[15] < 32 ? intSlide : arrIns[15])) >> 3)));
			m_arrVoices.forEach(function (objO_a) // the three voices of a chip share its noise
			{
				if (objO_a && !objO_a.sid && objO_a.chip === objV_a.chip && objO_a.stage)
				{
					held(objO_a, 'noiserate', 1750000 / 16 / intNoise, varT_a);
				}
			});
		}
		held(objV_a, 'volume', varAmp > 0 ? Math.pow(2, (varAmp - 15) / 2) * AYLEVEL * objV_a.gain : 0, varT_a);
	}

	// the note after the arpeggio's step (a note number, 60 = C4)
	function arpeggio(objV_a)
	{
		var intN = objV_a.note;

		if (objV_a.ins[9] || objV_a.ins[10])
		{
			intN += objV_a.arp === 1 ? objV_a.ins[9] : (objV_a.arp === 2 ? objV_a.ins[10] : 0);
			objV_a.arp = (objV_a.arp + 1) % 3;
		}
		return Math.min(107, intN);
	}

	// the envelope of an AY voice (a SID voice has its own too, but its gate closes with this one): 0 silent, 1 attack, 2 decay, 3 hold, 4 release
	function envelope(objV_a)
	{
		var arrIns = objV_a.ins,
			intSustain = arrIns[3] * 256 + 255;

		if (objV_a.stage === 1)
		{
			objV_a.level += RATE[arrIns[1]];
			if (objV_a.level >= 4096)
			{
				objV_a.level = 4095;
				objV_a.stage = 2;
			}
		}
		else if (objV_a.stage === 2)
		{
			objV_a.level -= RATE[arrIns[2]];
			if (objV_a.level <= intSustain)
			{
				objV_a.level = intSustain;
				objV_a.stage = 3;
			}
		}
		else if (objV_a.stage === 4)
		{
			objV_a.level -= RATE[arrIns[4]];
			if (objV_a.level <= 0)
			{
				objV_a.level = 0;
				objV_a.stage = 0;
			}
		}
	}

	// one 50th of a second of a voice
	function frame(objV_a, varT_a)
	{
		if (objV_a.stage)
		{
			envelope(objV_a);
			if (objV_a.sid)
			{
				sidFrame(objV_a, varT_a);
			}
			else
			{
				ayFrame(objV_a, varT_a);
			}
			objV_a.time = Math.min(255, objV_a.time + 1);
		}
		else if (objV_a.sid)
		{
			sidEnvelope(objV_a, varT_a); // its own release can be longer
		}
		else
		{
			held(objV_a, 'volume', 0, varT_a);
		}
	}

	// a part of a voice held at a value from a time on
	function held(objV_a, strWhat_a, varV_a, varT_a)
	{
		m_objSound.setVoice(objV_a.at, strWhat_a, varV_a, varT_a, varV_a, varT_a + FRAME);
	}

	// a chip in the middle is as loud in each speaker as one at the side is in its own (a panner takes 3 dB off it)
	function middle(intPan_a)
	{
		return [1, 1.2, 1.4142, 1.2, 1][intPan_a - 1];
	}

	// a part of a voice going to a value over a frame
	function moved(objV_a, strWhat_a, varFrom_a, varTo_a, varT_a, varLen_a)
	{
		m_objSound.setVoice(objV_a.at, strWhat_a, varFrom_a, varT_a, varTo_a, varT_a + varLen_a);
	}

	function noteHz(intN_a)
	{
		return 440 * Math.pow(2, (intN_a - 69) / 12);
	}

	function noteOff(objV_a)
	{
		if (objV_a.stage)
		{
			objV_a.stage = 4;
		}
	}

	function noteOn(objV_a, arrIns_a, intNote_a, intVol_a)
	{
		var varAcid = m_varPlus && (arrIns_a[0] & 11) === 3,
			varGlide = m_varPlus && arrIns_a[15] >= 33;
		objV_a.ins = arrIns_a;
		objV_a.note = intNote_a;
		objV_a.vol = intVol_a;
		objV_a.time = 0;
		objV_a.phase = 0;
		objV_a.arp = 0;
		if (!varAcid || arrIns_a[6] === 8) // a 303 whose cutoff sweeps: the knob goes on from where it is
		{
			objV_a.width = arrIns_a[5] * 256;
		}
		objV_a.level = arrIns_a[1] ? 0 : 4095;
		objV_a.stage = arrIns_a[1] ? 1 : 2;

		if (objV_a.sid)
		{
			objV_a.sustain = volumeOf(arrIns_a[3], intVol_a);
			if (!varGlide || !objV_a.gate)
			{
				objV_a.gate = false; // it opens again at the next frame
			}
			if (!m_varPlus && arrIns_a[14])
			{
				m_arrFilters[objV_a.chip].cut = arrIns_a[12] + (arrIns_a[12] >> 2);
				m_arrFilters[objV_a.chip].res = arrIns_a[13];
			}
		}
	}

	// the 303: the saw (or the square) through the four pole filter; the envelope opens it further for a louder note
	function sidAcid(objV_a, varHz_a, varT_a)
	{
		var varWas = objV_a.cutoff,
			intTop = varHz_a < 155 ? 31 : (varHz_a < 275 ? 26 : (varHz_a < 519 ? 21 : 14)),
			varRow;
		objV_a.acid *= Math.pow(1 - ACIDRATE[objV_a.ins[2]] / 256, 6);
		varRow = Math.min(intTop, objV_a.width / 128 + objV_a.acid * objV_a.sustain / 256);
		objV_a.cutoff = varHz_a * 1.3 * Math.pow(40 / 1.3, varRow / 31);
		moved(objV_a, 'cutoff', objV_a.time ? varWas : objV_a.cutoff, objV_a.cutoff, varT_a, FRAME);
		held(objV_a, 'width', 0.5, varT_a);
	}

	// the SID's envelope for a frame, in 300ths of a second as the Next's software SID has it: 0-255
	function sidEnvelope(objV_a, varT_a)
	{
		var arrIns = objV_a.ins,
			varTick = FRAME / 6,
			intI, varWas, varStep, varLoud;

		for (intI = 0; intI < 6 && objV_a.sidStage; intI++)
		{
			varWas = objV_a.env;
			varStep = SIDRATE[objV_a.sidStage === 1 ? arrIns[1] : (objV_a.sidStage === 4 ? arrIns[4] : arrIns[2])] / 256;

			if (objV_a.sidStage === 1)
			{
				objV_a.env = Math.min(255, objV_a.env + varStep);
				if (objV_a.env === 255)
				{
					objV_a.sidStage = 2;
				}
			}
			else
			{
				varStep /= objV_a.env >= 93 ? 1 : (objV_a.env >= 54 ? 2 : (objV_a.env >= 26 ? 4 : (objV_a.env >= 14 ? 8 : (objV_a.env >= 6 ? 16 : 32))));
				if (objV_a.sidStage === 4)
				{
					objV_a.env = Math.max(0, objV_a.env - varStep);
					if (objV_a.env === 0)
					{
						objV_a.sidStage = 0;
					}
				}
				else
				{
					objV_a.env = objV_a.env > objV_a.sustain * 17 ? Math.max(objV_a.sustain * 17, objV_a.env - varStep) : objV_a.env;
				}
			}
			varLoud = SIDLEVEL * objV_a.gain * (m_varPlus ? 1 : 1.6) / 255;
			moved(objV_a, 'volume', varWas * varLoud, objV_a.env * varLoud, varT_a + intI * varTick, varTick);
		}

		if (!objV_a.sidStage)
		{
			held(objV_a, 'volume', 0, varT_a);
		}
	}

	// the standard version's filter: a voice through its SID's low, band or high pass, or past it
	function sidFilter(objV_a, varT_a)
	{
		var objF = m_arrFilters[objV_a.chip],
			intMode = m_varPlus ? 0 : objV_a.ins[14],
			intF = 3 + ((objF.cut * 8 * 153) >> 8);
		held(objV_a, 'dry', intMode ? 0 : 1, varT_a);
		held(objV_a, 'filtered', intMode ? 1 : 0, varT_a);
		if (intMode)
		{
			m_objSound.setVoiceFilter(objV_a.at, ['lowpass', 'bandpass', 'highpass'][intMode - 1]);
			held(objV_a, 'filterfrequency', 7812.5 / Math.PI * Math.asin(Math.min(1, intF / 256)), varT_a);
			held(objV_a, 'filterq', 20 * Math.log(128 / (180 - 10 * objF.res)) / Math.LN10, varT_a);
		}
	}

	// one frame of a SID voice
	function sidFrame(objV_a, varT_a)
	{
		var arrIns = objV_a.ins,
			intF = Math.min(65535, Math.round(noteHz(arpeggio(objV_a)) * 16.7763)),
			intTime = slideTime(arrIns[15], objV_a.time),
			objVib = vibrato(objV_a),
			varGate = objV_a.stage !== 4 && objV_a.stage !== 0,
			intWave = arrIns[0],
			varWas = objV_a.hz,
			arrDrum = (intWave === 0 && arrIns[11] >= 1 && arrIns[11] <= 7) ? DRUMS[arrIns[11]] : null,
			varAcid, varWidth, varPart;

		if (arrIns[15] < 32 && arrIns[15] > 0 && intTime < 16)
		{
			intF += (intF >> 8) * (arrIns[15] & 15) * (16 - intTime) * (arrIns[15] & 16 ? 2 : 1);
		}
		intF += objVib.sign * (((intF >> 8) * objVib.size) >> 4);

		if (arrDrum)
		{
			if (objV_a.time < arrDrum.length)
			{
				intWave = ((arrDrum[objV_a.time][0] >> 4) & 7) === 1 ? 4 : 8;
				intF = arrDrum[objV_a.time][1] * 256;
				varGate = varGate && (arrDrum[objV_a.time][0] & 1) === 1;
			}
			else
			{
				varGate = false;
				intWave = 0;
			}
		}
		objV_a.hz = Math.max(1, Math.min(65535, intF)) / 16.7763;

		if (m_varPlus && arrIns[15] >= 33 && varWas)
		{
			varPart = 1 - Math.pow(1 - (2 * (arrIns[15] - 32) + 1) / 256, 6);
			objV_a.hz = varWas + (objV_a.hz - varWas) * varPart;
			if (Math.abs(objV_a.hz - varWas) < 0.02)
			{
				held(objV_a, 'frequency', objV_a.hz, varT_a);
			}
			else
			{
				moved(objV_a, 'frequency', varWas, objV_a.hz, varT_a, FRAME);
			}
		}
		else
		{
			held(objV_a, 'frequency', objV_a.hz, varT_a);
		}

		// the pulse width (the 303's cutoff knob) sweeps
		varWidth = objV_a.width;
		if (arrIns[6] !== 8)
		{
			objV_a.width = Math.max(128, Math.min(3968, objV_a.width + (arrIns[6] - 8) * 4));
		}
		varAcid = m_varPlus && !arrDrum && (intWave & 11) === 3;
		if (varAcid)
		{
			if (varGate && !objV_a.gate)
			{
				objV_a.acid = 255;
			}
			sidAcid(objV_a, objV_a.hz, varT_a);
		}
		else if (intWave & 1)
		{
			moved(objV_a, 'width', varWidth / 4096, objV_a.width / 4096, varT_a, FRAME);
		}
		sidWaves(objV_a, intWave, varAcid, varT_a);
		sidFilter(objV_a, varT_a);

		if (varGate && !objV_a.gate)
		{
			objV_a.sidStage = 1;
		}
		else if (!varGate && objV_a.gate)
		{
			objV_a.sidStage = 4;
		}
		objV_a.gate = varGate;
		sidEnvelope(objV_a, varT_a);
	}

	// which of the waves are heard
	function sidWaves(objV_a, intWave_a, varAcid_a, varT_a)
	{
		var varNoise = (intWave_a & 8) !== 0,
			intTones = varNoise || varAcid_a ? 0 : (intWave_a & 1) + ((intWave_a >> 1) & 1) + ((intWave_a >> 2) & 1),
			varEach = intTones > 1 ? 0.6 : 1;
		held(objV_a, 'noise', varNoise ? 1.3 : 0, varT_a);
		held(objV_a, 'pulse', intTones && (intWave_a & 1) ? varEach : 0, varT_a);
		held(objV_a, 'saw', intTones && (intWave_a & 2) ? varEach : 0, varT_a);
		held(objV_a, 'triangle', intTones && (intWave_a & 4) ? varEach : 0, varT_a);
		held(objV_a, 'sawladder', varAcid_a && intWave_a !== 7 ? 1 : 0, varT_a);
		held(objV_a, 'pulseladder', varAcid_a && intWave_a === 7 ? 1 : 0, varT_a);
		if (varNoise)
		{
			held(objV_a, 'noiserate', objV_a.hz * 16, varT_a);
		}
	}

	// how far a slide is, 0-16: over 16 frames, or 4 for the fast ones
	function slideTime(intSlide_a, intTime_a)
	{
		return (intSlide_a & 16) ? Math.min(16, intTime_a * 4) : Math.min(16, intTime_a);
	}

	function vibrato(objV_a)
	{
		var intP = objV_a.phase,
			intTri = intP < 16 ? intP : (intP < 48 ? 32 - intP : intP - 64);
		if (objV_a.ins[7])
		{
			objV_a.phase = (objV_a.phase + objV_a.ins[8]) & 63;
		}
		return { size: objV_a.ins[7] ? Math.abs(intTri) * objV_a.ins[7] : 0, sign: intTri < 0 ? -1 : 1 };
	}

	// a voice, opened the first time it is used
	function voice(intAt_a, varSid_a, intChip_a)
	{
		if (!m_arrVoices[intAt_a])
		{
			m_objSound.openVoice(intAt_a, varSid_a ? 'saw pulse triangle noise ladder filter' : 'square noise');
			m_arrVoices[intAt_a] = { at: intAt_a, sid: varSid_a, chip: intChip_a, ins: JSMMEngine.CHIPNEW, note: 60, vol: 0, stage: 0, level: 0, time: 0, phase: 0, arp: 0, width: 0, gain: 1,
				live: false, order: 0, key: '', next: 0, hz: 0, sidStage: 0, env: 0, sustain: 0, gate: false, acid: 0, cutoff: 1000 };
		}
		return m_arrVoices[intAt_a];
	}

	// (level x (volume + 1)) / 16: 0-15
	function volumeOf(intLevel_a, intVol_a)
	{
		return (intLevel_a * (intVol_a + 1)) >> 4;
	}

	// a chip sound on its own (hit, a key, a channel with no chip voice): a quarter of a second, then its release
	this.hit = function (arrIns_a, strKind_a, intNote_a, intVol_a, varGain_a, intPan_a, varWhen_a, varPlus_a)
	{
		var varSid = strKind_a !== 'ay',
			objV, intI;
		m_varPlus = varPlus_a;
		m_intSpare = (m_intSpare + 1) % 4;
		objV = voice(SPARE + (varSid ? 4 : 0) + m_intSpare, varSid, 2 + m_intSpare);
		m_arrFilters[objV.chip] = m_arrFilters[objV.chip] || { cut: 0, res: 0 };
		m_objSound.cutVoice(objV.at, varWhen_a);
		objV.gain = varGain_a * middle(intPan_a);
		objV.hz = 0;
		objV.env = 0;
		objV.gate = false;
		held(objV, 'pan', (intPan_a - 3) / 2, varWhen_a);
		noteOn(objV, arrIns_a, intNote_a, intVol_a);
		for (intI = 0; intI < 60 && (objV.stage || objV.sidStage); intI++)
		{
			if (intI === 13)
			{
				noteOff(objV);
			}
			frame(objV, varWhen_a + intI * FRAME);
		}
		objV.stage = 0;
		objV.sidStage = 0;
		held(objV, 'volume', 0, varWhen_a + intI * FRAME);
		m_objSound.flushVoices();
	};

	// a step of the song: its notes, then the frames it lasts. The channels: { voice name: { gain, pan } }; a voice that is not there is let go
	this.step = function (arrNotes_a, objChannels_a, varPlus_a, varWhen_a, varLen_a)
	{
		var intI, intF, objCh, objV;
		m_varPlus = varPlus_a;
		for (intI = 0; intI < SPARE; intI++)
		{
			objCh = objChannels_a[JSMMEngine.CHIPVOICES[intI]];
			if (objCh)
			{
				objV = voice(intI, intI > 8, intI > 8 ? (intI > 11 ? 1 : 0) : 10 + Math.floor(intI / 3));
				objV.gain = objCh.gain * middle(objCh.pan);
				held(objV, 'pan', (objCh.pan - 3) / 2, varWhen_a);
			}
			else if (m_arrVoices[intI])
			{
				noteOff(m_arrVoices[intI]);
			}
		}
		arrNotes_a.forEach(function (objN_a)
		{
			objV = m_arrVoices[JSMMEngine.CHIPVOICES.indexOf(objN_a.voice)];
			if (objN_a.ins)
			{
				noteOn(objV, objN_a.ins, objN_a.note, objN_a.vol);
			}
			else
			{
				noteOff(objV);
			}
		});
		for (intF = 0; intF * FRAME < varLen_a - 0.0005; intF++)
		{
			for (intI = 0; intI < SPARE; intI++)
			{
				if (m_arrVoices[intI])
				{
					frame(m_arrVoices[intI], varWhen_a + intF * FRAME);
				}
			}
		}
		m_objSound.flushVoices();
	};

	// a held note let go: its release starts with the next frame
	this.letGo = function (strKey_a)
	{
		var intI;
		for (intI = HANDS; intI < HANDS + 16; intI++)
		{
			if (m_arrVoices[intI] && m_arrVoices[intI].live && (strKey_a === 'all' || m_arrVoices[intI].key === strKey_a))
			{
				noteOff(m_arrVoices[intI]);
			}
		}
	};

	// a note held until letGo. A voice that is free, or the one that has sounded longest
	this.press = function (strKey_a, arrIns_a, strKind_a, intNote_a, intVol_a, varGain_a, intPan_a, varWhen_a, varPlus_a)
	{
		var varSid = strKind_a !== 'ay',
			objBest = null,
			intI, objV;
		this.letGo(strKey_a);
		for (intI = HANDS + (varSid ? 8 : 0); intI < HANDS + (varSid ? 16 : 8); intI++)
		{
			objV = voice(intI, varSid, intI);
			if (!objBest || (objBest.live && !objV.live) || (objBest.live === objV.live && objV.order < objBest.order))
			{
				objBest = objV;
			}
		}
		objV = objBest;
		m_intOrder++;
		m_varPlus = varPlus_a;
		m_arrFilters[objV.chip] = m_arrFilters[objV.chip] || { cut: 0, res: 0 };
		m_objSound.cutVoice(objV.at, varWhen_a);
		objV.key = strKey_a;
		objV.order = m_intOrder;
		objV.live = true;
		objV.next = varWhen_a;
		objV.gain = varGain_a * middle(intPan_a);
		objV.hz = 0;
		objV.env = 0;
		objV.gate = false;
		held(objV, 'pan', (intPan_a - 3) / 2, varWhen_a);
		noteOn(objV, arrIns_a, intNote_a, intVol_a);
	};

	// the held notes' frames up to a time. Called often, a little ahead of now
	this.run = function (varNow_a, varUntil_a, varPlus_a)
	{
		var varAny = false,
			intI, objV;
		m_varPlus = varPlus_a;
		for (intI = HANDS; intI < HANDS + 16; intI++)
		{
			objV = m_arrVoices[intI];
			if (objV && objV.live)
			{
				varAny = true;
				objV.next = Math.max(objV.next, varNow_a);
				while (objV.live && objV.next < varUntil_a)
				{
					frame(objV, objV.next);
					objV.next += FRAME;
					if (!objV.stage && !objV.sidStage)
					{
						held(objV, 'volume', 0, objV.next);
						objV.live = false;
					}
				}
			}
		}
		if (varAny)
		{
			m_objSound.flushVoices();
		}
	};

	// silence from a time on: the song's voices, and the held notes too if varHands_a
	this.stop = function (varWhen_a, varHands_a)
	{
		m_arrVoices.forEach(function (objV_a)
		{
			if (varHands_a || objV_a.at < HANDS)
			{
				m_objSound.cutVoice(objV_a.at, varWhen_a);
				objV_a.stage = 0;
				objV_a.sidStage = 0;
				objV_a.live = false;
				objV_a.gate = false;
				objV_a.env = 0;
				objV_a.hz = 0;
				objV_a.width = 0;
			}
		});
	};
}

// ---------------------------------------------------------------- the .CYS and .KIT files

// bytes as base64 text (a sample's data in the song)
function cysBase64(arrBytes_a)
{
	var strS = '',
		intI;
	for (intI = 0; intI < arrBytes_a.length; intI++)
	{
		strS += String.fromCharCode(arrBytes_a[intI]);
	}
	return btoa(strS);
}

function cysBytes(strBase64_a)
{
	var strS = atob(strBase64_a),
		arrOut = new Uint8Array(strS.length),
		intI;
	for (intI = 0; intI < strS.length; intI++)
	{
		arrOut[intI] = strS.charCodeAt(intI);
	}
	return arrOut;
}

// is it a digidrum kit file (a .KIT)?
function cysIsKit(arrBytes_a)
{
	return arrBytes_a.length > 256 && String.fromCharCode(arrBytes_a[64], arrBytes_a[65], arrBytes_a[66], arrBytes_a[67]) === 'CYKT';
}

// is it a song file of the CPC or Next version?
function cysIsSong(arrBytes_a)
{
	return arrBytes_a.length > 352 && String.fromCharCode(arrBytes_a[0], arrBytes_a[1], arrBytes_a[2], arrBytes_a[3]) === 'CYSY';
}

// a kit's sample 0-15 as a WAV file's bytes (8 bit, 14113 Hz), null if it has none. A kit: a table of 4 bytes a sample (its 8K page, the high
// byte of its address in it, its length in 256s), then the samples; its first page is the file's start
function cysKitSample(arrKit_a, intN_a)
{
	var intFirst = 18, // the built in one's
		arrKit = arrKit_a,
		arrResult = null,
		intI, intAt, intLen;

	for (intI = 0; intI < 16; intI++)
	{
		if (arrKit_a[intI * 4 + 2] && arrKit_a[intI * 4] >= 32)
		{
			intFirst = 32; // a song's own kit
		}
	}
	if (intFirst === 32 && arrKit_a[intN_a * 4] < 32)
	{
		arrKit = cysBytes(g_strCysKit); // a sample it takes from the built in kit
		intFirst = 18;
	}
	intLen = arrKit_a[intN_a * 4 + 2] * 256;
	intAt = (arrKit_a[intN_a * 4] - intFirst) * 8192 + (arrKit_a[intN_a * 4 + 1] - 224) * 256;

	if (intLen && intAt >= 0 && intAt + intLen <= arrKit.length)
	{
		arrResult = new Uint8Array(44 + intLen);
		[82, 73, 70, 70, 0, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 33, 55, 0, 0, 33, 55, 0, 0, 1, 0, 8, 0, 100, 97, 116, 97].forEach(function (intB_a, intJ_a)
		{
			arrResult[intJ_a] = intB_a;
		});
		for (intI = 0; intI < 4; intI++)
		{
			arrResult[4 + intI] = ((intLen + 36) >> (8 * intI)) & 255;
			arrResult[40 + intI] = (intLen >> (8 * intI)) & 255;
		}
		for (intI = 0; intI < intLen; intI++)
		{
			arrResult[44 + intI] = arrKit[intAt + intI];
		}
	}
	return arrResult;
}

// a kit's samples into a song's digidrum sounds. How many it changed
function cysPutKit(objSong_a, arrKit_a)
{
	var intCount = 0;
	objSong_a.sounds.forEach(function (objS_a)
	{
		var arrWav = objS_a.kit === undefined ? null : cysKitSample(arrKit_a, objS_a.kit);
		if (arrWav)
		{
			objS_a.data = cysBase64(arrWav);
			objS_a.dur = (arrWav.length - 44) / 14113;
			intCount++;
		}
	});
	return intCount;
}

// a .CYS file as a song of this version: two patterns (32 rows) to a pad (64 steps), a channel for each track
function cysSong(arrBytes_a)
{
	var arrDrumNames = ['kick', 'kick_hard', 'snare', 'snare_hard', 'side_stick', 'clap_1', 'clap_2', 'hat_closed', 'hat_open', 'crash', 'tom_1', 'tom_2', 'tom_3', 'tom_4', 'tom_5', 'sample'],
		arrWaveNames = ['drum', 'pulse', 'saw', 'saw_pulse', 'tri', 'tri_pulse', 'tri_saw', 'all'],
		intVersion = arrBytes_a[4],
		intTracks = intVersion === 1 ? 12 : (arrBytes_a[353] || 12),
		intSize = 32 * intTracks,
		varPlus = intTracks > 12,
		arrOrder = [],
		strTitle = '',
		objSong, objPads = {}, objUsed = {}, objKinds = {},
		intI, intGrid;

	// a cell: [note 1-96 (97 = off), instrument, volume], or null
	function cell(intPattern_a, intRow_a, intTrack_a)
	{
		var intBase = intVersion === 1 ? 352 + intPattern_a * intSize : 368 + intPattern_a * intSize * 2,
			intNext = intVersion === 1 ? 16 * intSize : intSize,
			intAt = intBase + intRow_a * intTracks + intTrack_a,
			intN = arrBytes_a[intAt],
			intX = arrBytes_a[intAt + intNext];
		return intN ? [intN, intX >> 4, intX & 15] : null;
	}

	// a pad from two patterns (the second -1: silence)
	function pad(intA_a, intB_a)
	{
		var arrChannels = [],
			intT, intR, arrC, objCh, intId;
		for (intT = 0; intT < intTracks; intT++)
		{
			objCh = { id: intT + 1, len: 64, vol: 1, pan: intT < 3 || intT > 8 ? 3 : (intT < 6 ? 5 : 1), chip: JSMMEngine.CHIPVOICES[intT], steps: {} };
			for (intR = 0; intR < 64; intR++)
			{
				arrC = intR < 32 ? cell(intA_a, intR, intT) : (intB_a < 0 ? (intR === 32 ? [97, 0, 0] : null) : cell(intB_a, intR - 32, intT));

				if (arrC && arrC[0] === 97)
				{
					objCh.steps[intR + 1] = 100;
				}
				else if (arrC)
				{
					intId = (intT === 15 ? 20 : 1) + arrC[1];
					objUsed[intId] = true;
					if (intT < 15)
					{
						objKinds[intId] = objKinds[intId] || (intT > 8 ? 'sid' : 'ay');
					}
					objCh.steps[intR + 1] = { s: intId, n: arrC[0] + 11, v: arrC[2] / 15 };
				}
			}
			arrChannels.push(objCh);
		}
		return { channels: arrChannels };
	}

	for (intI = 0; intI < arrBytes_a[7]; intI++)
	{
		strTitle += String.fromCharCode(arrBytes_a[8 + intI]);
	}
	for (intI = 0; intI < arrBytes_a[5]; intI++)
	{
		arrOrder.push(arrBytes_a[32 + intI]);
	}
	// a row lasts so many 50ths of a second; the tempo that makes a step as long
	intGrid = 750 / arrBytes_a[6] > 300 ? 8 : (750 / arrBytes_a[6] < 30 ? 2 : 4);
	objSong = { format: 'jsmm', version: 1, name: strTitle, tempo: Math.round(3000 / arrBytes_a[6] / intGrid * 1000) / 1000, stepsPerBeat: intGrid, master: 0.8, chipset: varPlus ? 'plus' : 'standard', sounds: [], pads: [], seq: [], pad: 1 };

	for (intI = 0; intI < arrOrder.length; intI += 2)
	{
		var intB = intI + 1 < arrOrder.length ? arrOrder[intI + 1] : -1,
			strKey = arrOrder[intI] + ' ' + intB;
		if (!objPads[strKey])
		{
			objSong.pads.push(pad(arrOrder[intI], intB));
			objPads[strKey] = objSong.pads.length;
		}
		objSong.seq.push({ pad: objPads[strKey], loops: 1 });
	}

	for (intI = 0; intI < 16; intI++)
	{
		var arrIns = Array.prototype.slice.call(arrBytes_a, 96 + intI * 16, 112 + intI * 16);
		if (objUsed[intI + 1])
		{
			objSong.sounds.push({ id: intI + 1, name: arrWaveNames[arrIns[0] & 7].replace('drum', arrIns[0] & 8 ? 'noise' : 'drum') + '_' + intI, cat: 'I', num: intI + 1, wave: 'chip', chip: arrIns, on: objKinds[intI + 1], note: 60, a: 0, h: 0.05, d: 0.2, vol: 1 });
		}
		if (objUsed[intI + 20])
		{
			objSong.sounds.push({ id: intI + 20, name: arrDrumNames[intI], cat: 'D', num: intI + 1, wave: 'sample', kit: intI, note: 60, root: 60, a: 0, h: 0, d: 0.2, start: 0, dur: 0, vol: 0.36, data: '', file: arrDrumNames[intI] + '.wav' });
		}
	}
	objSong.sounds.push({ id: 100, name: 'off', cat: 'O', num: 1, wave: 'off', note: 60, a: 0, h: 0, d: 0.02, vol: 1 });
	objSong.nextSoundId = 101;
	cysPutKit(objSong, cysBytes(g_strCysKit));
	return objSong;
}
