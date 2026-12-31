// synth.js - Cyborg Synthesizer voices (Web Audio) and the offline WAV render.
// One function plays one hit of one sound at a time on any AudioContext, live or offline.
// (c) 2026 Cyborg Unicorn Pty Ltd
(function (objRoot_a, varFactory_a)
{
	if (typeof module === 'object' && module.exports)
	{
		module.exports = varFactory_a();
	}
	else
	{
		objRoot_a.JSMMSynth = varFactory_a();
	}
})(typeof self !== 'undefined' ? self : this, function ()
{
	'use strict';

	function midiToHz(intM_a)
	{
		return 440 * Math.pow(2, (intM_a - 69) / 12);
	}

	// a pulse wave of any duty as a PeriodicWave (cached per context)
	function pulseWave(objCtx_a, intDuty_a)
	{
		var varResult;
		var intKey = Math.round(intDuty_a * 100);
		objCtx_a._jsmmPulse = objCtx_a._jsmmPulse || {};

		if (objCtx_a._jsmmPulse[intKey])
		{
			varResult = objCtx_a._jsmmPulse[intKey];
		}
		else
		{
			var intN = 96,
				arrReal = new Float32Array(intN + 1),
				arrImag = new Float32Array(intN + 1);
			for (var intN2 = 1; intN2 <= intN; intN2++)
			{
				arrReal[intN2] = 2 * Math.sin(2 * Math.PI * intN2 * intDuty_a) / (Math.PI * intN2);
				arrImag[intN2] = 2 * (1 - Math.cos(2 * Math.PI * intN2 * intDuty_a)) / (Math.PI * intN2);
			}
			varResult = (objCtx_a._jsmmPulse[intKey] = objCtx_a.createPeriodicWave(arrReal, arrImag));
		}

		return varResult;
	}

	function noiseBuffer(objCtx_a)
	{
		var varResult;

		if (objCtx_a._jsmmNoise)
		{
			varResult = objCtx_a._jsmmNoise;
		}
		else
		{
			var varLen = objCtx_a.sampleRate * 2,
				varB = objCtx_a.createBuffer(1, varLen, objCtx_a.sampleRate),
				varD = varB.getChannelData(0),
				intSeed = 12345;
			for (var intI = 0; intI < varLen; intI++)
			{
				intSeed = (intSeed * 1664525 + 1013904223) >>> 0;
				varD[intI] = (intSeed / 2147483648) - 1;
			}
			varResult = (objCtx_a._jsmmNoise = varB);
		}

		return varResult;
	}

	// ---- samples: the song keeps the original file bytes (base64); decoded once per sample rate and cached here
	var m_objBufs = {},
		m_objDecoding = {};

	function sampleKey(objSnd_a, objCtx_a)
	{
		var varD = objSnd_a.data;
		return varD.length + ':' + varD.slice(0, 48) + varD.slice(-48) + ':' + objCtx_a.sampleRate;
	}

	function b64bytes(varB64_a)
	{
		var strBin = atob(varB64_a),
			intN = strBin.length,
			arrU8 = new Uint8Array(intN),
			intI;
		for (intI = 0; intI < intN; intI++)
		{
			arrU8[intI] = strBin.charCodeAt(intI);
		}
		return arrU8.buffer;
	}
	// decode one sample sound for this context's rate -> done(AudioBuffer or null), cached; callers waiting on the same decode share it
	function decodeSample(objCtx_a, objSnd_a, varDone_a)
	{
		varDone_a = varDone_a || function () {};

		if (!objSnd_a.data)
		{
			varDone_a(null);
		}
		else
		{
			var strKey = sampleKey(objSnd_a, objCtx_a);

			if (m_objBufs[strKey])
			{
				varDone_a(m_objBufs[strKey]);
			}
			else
			{
				if (m_objDecoding[strKey])
				{
					m_objDecoding[strKey].push(varDone_a);
				}
				else
				{
					m_objDecoding[strKey] = [varDone_a];

					function finish(varB_a)
					{
						var varQ = m_objDecoding[strKey];
						delete m_objDecoding[strKey];
						if (varB_a)
						{
							m_objBufs[strKey] = varB_a;
						}
						for (var intI = 0; intI < varQ.length; intI++)
						{
							varQ[intI](varB_a || null);
						}
					}
					objCtx_a.decodeAudioData(b64bytes(objSnd_a.data), function (varB_a)
					{
						finish(varB_a);
					}, function ()
					{
						finish(null);
					});
				}
			}
		}
	}
	// make sure every sample of the song is decoded for this context (call before playing or rendering); done() when all are
	function prepare(objCtx_a, objSong_a, varDone_a)
	{
		var arrList = objSong_a.sounds.filter(function (objS_a)
			{
				return objS_a.wave === 'sample' && objS_a.data;
			}),
			intLeft = arrList.length,
			intI;

		if (!intLeft)
		{
			if (varDone_a)
			{
				varDone_a();
			}
		}
		else
		{
			for (intI = 0; intI < arrList.length; intI++)
			{
				decodeSample(objCtx_a, arrList[intI], function ()
				{
					intLeft--;
					if (!intLeft && varDone_a)
					{
						varDone_a();
					}
				});
			}
		}
	}
	// true while any sample of the song is still decoding (starts the decode); the player waits so no first hit is lost
	function waiting(varCtx_a, objSong_a)
	{
		var varW = false;
		for (var intI = 0; intI < objSong_a.sounds.length; intI++)
		{
			var varX = objSong_a.sounds[intI];
			if (varX.wave === 'sample' && varX.data && !m_objBufs[sampleKey(varX, varCtx_a)])
			{
				decodeSample(varCtx_a, varX);
				varW = true;
			}
		}
		return varW;
	}

	function sampleBuffer(objCtx_a, objSnd_a)
	{
		var varResult;
		var varB = m_objBufs[sampleKey(objSnd_a, objCtx_a)];

		if (!varB)
		{
			decodeSample(objCtx_a, objSnd_a);
			varResult = null;
		}
		else
		{
			if (!objSnd_a.rev)
			{
				varResult = varB;
			}
			else
			{
				var strRk = sampleKey(objSnd_a, objCtx_a) + ':r';
				if (!m_objBufs[strRk])
				{
					var varR = objCtx_a.createBuffer(varB.numberOfChannels, varB.length, varB.sampleRate),
						intC, varD, varS, intI;
					for (intC = 0; intC < varB.numberOfChannels; intC++)
					{
						varS = varB.getChannelData(intC);
						varD = varR.getChannelData(intC);
						for (intI = 0; intI < varS.length; intI++)
						{
							varD[intI] = varS[varS.length - 1 - intI];
						}
					}
					m_objBufs[strRk] = varR;
				}
				varResult = m_objBufs[strRk];
			}
		}

		return varResult;
	}

	// ---- vocoder: the voice sample (modulator) shapes the carrier band by band.
	// modulator -> bandpass -> abs -> lowpass = the level of that band over time; carrier -> same bandpass -> gain driven by that level.
	// hiss: the modulator's highpassed level gates highpassed noise, so s / t / f sounds stay clear.
	var m_varAbsCurve = null;

	function vocoder(objCtx_a, objCarrier_a, objMsrc_a, intWhen_a, varLen_a, intBands_a, intHiss_a, arrNodes_a, arrTaps_a)
	{
		var varOut = objCtx_a.createGain(),
			intN = intBands_a,
			intLo = 140,
			intHi = 7000,
			varR = Math.pow(intHi / intLo, 1 / (intN - 1)),
			varQ = 1 / (Math.sqrt(varR) - 1 / Math.sqrt(varR));
		if (!m_varAbsCurve)
		{
			m_varAbsCurve = new Float32Array([1, 0, 1]);
		}
		arrNodes_a.push(varOut);

		function follower(objInput_a, varGainParam_a, varScale_a)
		{
			var varWs = objCtx_a.createWaveShaper();
			varWs.curve = m_varAbsCurve;
			var varLp = objCtx_a.createBiquadFilter();
			varLp.type = 'lowpass';
			varLp.frequency.value = 45;
			varLp.Q.value = 0.6;
			var varMk = objCtx_a.createGain();
			varMk.gain.value = varScale_a;
			objInput_a.connect(varWs);
			varWs.connect(varLp);
			varLp.connect(varMk);
			varMk.connect(varGainParam_a);
			arrNodes_a.push(varWs, varLp, varMk);
		}
		for (var intI = 0; intI < intN; intI++)
		{
			var varF = intLo * Math.pow(varR, intI);
			var varMb = objCtx_a.createBiquadFilter();
			varMb.type = 'bandpass';
			varMb.frequency.value = varF;
			varMb.Q.value = varQ;
			var varCb = objCtx_a.createBiquadFilter();
			varCb.type = 'bandpass';
			varCb.frequency.value = varF;
			varCb.Q.value = varQ;
			var varBg = objCtx_a.createGain();
			varBg.gain.value = 0;
			objMsrc_a.connect(varMb);
			arrTaps_a.push(varMb);
			follower(varMb, varBg.gain, 3.2);
			var varCb2 = objCtx_a.createBiquadFilter();
			varCb2.type = 'bandpass';
			varCb2.frequency.value = varF;
			varCb2.Q.value = varQ; // two in a row: steeper sides, so a strong low carrier does not leak into the high bands
			objCarrier_a.connect(varCb);
			varCb.connect(varCb2);
			varCb2.connect(varBg);
			varBg.connect(varOut);
			arrNodes_a.push(varMb, varCb, varCb2, varBg);
		}
		varOut.gain.value = 6.5 * Math.sqrt(16 / intN);
		if (intHiss_a > 0)
		{
			var varMh = objCtx_a.createBiquadFilter();
			varMh.type = 'highpass';
			varMh.frequency.value = 5500;
			objMsrc_a.connect(varMh);
			arrTaps_a.push(varMh);
			var varNs = objCtx_a.createBufferSource();
			varNs.buffer = noiseBuffer(objCtx_a);
			varNs.loop = true;
			varNs.start(intWhen_a, 0);
			varNs.stop(intWhen_a + varLen_a + 0.1);
			var varNh = objCtx_a.createBiquadFilter();
			varNh.type = 'highpass';
			varNh.frequency.value = 5500;
			var varHg = objCtx_a.createGain();
			varHg.gain.value = 0;
			var varHo = objCtx_a.createGain();
			varHo.gain.value = intHiss_a * 1.6;
			follower(varMh, varHg.gain, 4);
			varNs.connect(varNh);
			varNh.connect(varHg);
			varHg.connect(varHo);
			varHo.connect(varOut);
			arrNodes_a.push(varMh, varNs, varNh, varHg, varHo);
		}
		return varOut;
	}
	// play one hit: snd is the sound from the song JSON, o = { note: midi, vel: 0-1 }
	// cut every long sample still playing (stop, rewind, pad change): a short fade, then the source is stopped
	function stopLong(objCtx_a)
	{
		var arrL = objCtx_a._long || [],
			varNow = objCtx_a.currentTime;
		for (var intI = 0; intI < arrL.length; intI++)
		{
			if (!(arrL[intI].end < varNow))
			{
				try
				{
					arrL[intI].g.gain.cancelScheduledValues(varNow);
					arrL[intI].g.gain.setValueAtTime(arrL[intI].g.gain.value, varNow);
					arrL[intI].g.gain.linearRampToValueAtTime(0, varNow + 0.03);
					arrL[intI].src.stop(varNow + 0.04);
				}
				catch (objErr) {}
			}
		}
		objCtx_a._long = [];
	}

	// the chip voices of a context (made when a song first needs them)
	function chipsOf(objCtx_a, varDest_a)
	{
		if (!objCtx_a._jsmmChips)
		{
			objCtx_a._jsmmChips = new CyborgChips(objCtx_a, varDest_a);
		}
		return objCtx_a._jsmmChips;
	}

	// the chips silent from now (the song stopped); notes held by hand only if varHands_a
	function chipsStop(objCtx_a, varHands_a)
	{
		if (objCtx_a._jsmmChips)
		{
			objCtx_a._jsmmChips.stop(objCtx_a.currentTime, varHands_a);
			choke(objCtx_a, objCtx_a.currentTime);
		}
	}

	// the digidrum channel plays one sample at a time: the one before stops
	function choke(objCtx_a, intWhen_a)
	{
		var objD = objCtx_a._jsmmDigi;
		if (objD)
		{
			objD.gain.cancelScheduledValues(intWhen_a);
			objD.gain.setValueAtTime(1, intWhen_a);
			objD.gain.linearRampToValueAtTime(0, intWhen_a + 0.002);
			objCtx_a._jsmmDigi = null;
		}
	}

	// one step of the song: a stepTick's result, when it sounds and how long it lasts
	function step(objCtx_a, varDest_a, objTick_a, intWhen_a, varLen_a, varLive_a)
	{
		var arrNotes = [],
			intI, objEv, varTo;
		for (intI = 0; intI < objTick_a.events.length; intI++)
		{
			objEv = objTick_a.events[intI];
			varTo = varDest_a;

			if (objEv.chip === 'digi')
			{
				choke(objCtx_a, intWhen_a);
				if (objEv.sound.wave !== 'off')
				{
					varTo = objCtx_a._jsmmDigi = objCtx_a.createGain();
					varTo.connect(varDest_a);
				}
			}

			if (objEv.chip && objEv.chip !== 'digi' && (objEv.sound.wave === 'chip' || objEv.sound.wave === 'off'))
			{
				arrNotes.push({ voice: objEv.chip, ins: objEv.sound.wave === 'chip' ? objEv.sound.chip : null, note: objEv.note === undefined ? objEv.sound.note : objEv.note, vol: Math.round(objEv.v * objEv.sound.vol * 15) });
			}
			else
			{
				hit(objCtx_a, varTo, objEv.sound, intWhen_a, { note: objEv.note, vel: objEv.vel, mod: objEv.mod, pan: objEv.pan, live: varLive_a, plus: objTick_a.plus });
			}
		}

		if (objCtx_a._jsmmChips || Object.keys(objTick_a.chips).length)
		{
			chipsOf(objCtx_a, varDest_a).step(arrNotes, objTick_a.chips, objTick_a.plus, intWhen_a, varLen_a);
		}
	}

	// a note held until letGo: a chip sound; any other plays as hit does
	function press(objCtx_a, varDest_a, strKey_a, objSnd_a, intWhen_a, objO_a)
	{
		if (objSnd_a.wave === 'chip')
		{
			chipsOf(objCtx_a, varDest_a).press(strKey_a, objSnd_a.chip, objSnd_a.on, objO_a.note === undefined ? objSnd_a.note : objO_a.note, Math.round(objO_a.vel * 15), objSnd_a.vol, objO_a.pan || 3, intWhen_a, objO_a.plus);
			chipsRun(objCtx_a, objO_a.plus);
		}
		else
		{
			hit(objCtx_a, varDest_a, objSnd_a, intWhen_a, objO_a);
		}
	}

	function letGo(objCtx_a, strKey_a)
	{
		if (objCtx_a._jsmmChips)
		{
			objCtx_a._jsmmChips.letGo(strKey_a);
		}
	}

	// the held notes go on (the player calls it every time round)
	function chipsRun(objCtx_a, varPlus_a)
	{
		if (objCtx_a._jsmmChips)
		{
			objCtx_a._jsmmChips.run(objCtx_a.currentTime + 0.004, objCtx_a.currentTime + 0.06, varPlus_a);
		}
	}

	function hit(objCtx_a, varDest_a, objSnd_a, intWhen_a, objO_a)
	{
		objO_a = objO_a || {};
		if (objSnd_a.wave === 'chip')
		{
			chipsOf(objCtx_a, varDest_a).hit(objSnd_a.chip, objSnd_a.on, objO_a.note === undefined ? objSnd_a.note : objO_a.note, Math.round((objO_a.vel === undefined ? 0.8 : objO_a.vel) * 15), objSnd_a.vol, objO_a.pan || 3, intWhen_a, objO_a.plus !== false);
		}
		else if (objSnd_a.wave !== 'off')
		{
			hitWeb(objCtx_a, varDest_a, objSnd_a, intWhen_a, objO_a);
		}
	}

	function hitWeb(objCtx_a, varDest_a, objSnd_a, intWhen_a, objO_a)
	{
		var varDone = false;
		var varVel = (objO_a.vel === undefined ? 0.8 : objO_a.vel) * objSnd_a.vol;
		var varVw = (objSnd_a.vw && objSnd_a.vw.length) ? objSnd_a.vw : null,
			varPw = (objSnd_a.pw && objSnd_a.pw.length) ? objSnd_a.pw : null,
			intK;
		var varIsSample = objSnd_a.wave === 'sample',
			varSbuf = null,
			varRatio = 1,
			varSFrom = 0,
			varSLen = 0;
		if (varIsSample)
		{
			varSbuf = sampleBuffer(objCtx_a, objSnd_a);
			if (!varSbuf)
			{
				varDone = true;
			}

			if (!varDone)
			{
				var intSn = objO_a.note !== undefined ? objO_a.note : (objSnd_a.root === undefined ? 60 : objSnd_a.root);
				varRatio = Math.pow(2, (intSn - (objSnd_a.root === undefined ? 60 : objSnd_a.root)) / 12);
				var varSdur = varSbuf.duration,
					varS0 = Math.min(objSnd_a.start || 0, varSdur - 0.001),
					varS1 = Math.min(objSnd_a.end || varSdur, varSdur);
				varSLen = Math.max(0.001, varS1 - varS0);
				varSFrom = objSnd_a.rev ? varSdur - varS1 : varS0;
			}
		}

		if (!varDone)
		{
			var varMbuf = null,
				varMFrom = 0,
				varMLen = 0;
			var varLive = null;
			if (objSnd_a.voc === 'mic')
			{
				if (objO_a.mod !== 'mic' || !objO_a.live)
				{
					varDone = true;
				}

				if (!varDone)
				{
					varLive = objO_a.live;
				}
			}
			else
			{
				if (objSnd_a.voc)
				{
					if (!objO_a.mod || objO_a.mod === 'mic' || objO_a.mod.wave !== 'sample')
					{
						varDone = true;
					}

					if (!varDone)
					{
						varMbuf = sampleBuffer(objCtx_a, objO_a.mod);
						if (!varMbuf)
						{
							varDone = true;
						}

						if (!varDone)
						{
							var varMd = varMbuf.duration,
								varM0 = Math.min(objO_a.mod.start || 0, varMd - 0.001),
								varM1 = Math.min(objO_a.mod.end || varMd, varMd);
							varMLen = Math.max(0.001, varM1 - varM0);
							varMFrom = objO_a.mod.rev ? varMd - varM1 : varM0;
						}
					}
				}
			}

			if (!varDone)
			{
				var varPlain = (varIsSample && !objSnd_a.loop && !(objSnd_a.vw && objSnd_a.vw.length)) || (varMbuf && !varVw); // a one-shot sample (or a vocoded sound) holds its level to the end   // a one-shot sample plays at full level to its end
				var varTotal = varVw ? varVw[varVw.length - 1][0] + 0.01 : (varMbuf ? varMLen + 0.06 : (varPlain ? varSLen / varRatio : objSnd_a.a + objSnd_a.h + objSnd_a.d));
				var varG = objCtx_a.createGain(),
					varSrc, arrNodes = [varG],
					varLast;
				if (varVw)
				{
					// volume wave: [seconds, 0-1] points, straight lines between them
					varG.gain.setValueAtTime(Math.max(varVel * varVw[0][1], 0.0001), intWhen_a);
					if (varVw[0][0] > 0)
					{
						varG.gain.setValueAtTime(Math.max(varVel * varVw[0][1], 0.0001), intWhen_a + varVw[0][0]);
					}
					for (intK = 1; intK < varVw.length; intK++)
					{
						varG.gain.linearRampToValueAtTime(Math.max(varVel * varVw[intK][1], 0.0001), intWhen_a + varVw[intK][0]);
					}
					varG.gain.linearRampToValueAtTime(0.0001, intWhen_a + varTotal);
				}
				else if (varPlain)
				{
					varG.gain.setValueAtTime(Math.max(varVel, 0.0002), intWhen_a);
					varG.gain.setValueAtTime(Math.max(varVel, 0.0002), intWhen_a + Math.max(0, varTotal - 0.008));
					varG.gain.linearRampToValueAtTime(0.0001, intWhen_a + varTotal);
				}
				else
				{
					varG.gain.setValueAtTime(0.0001, intWhen_a);
					if (objSnd_a.a > 0.0005)
					{
						varG.gain.linearRampToValueAtTime(Math.max(varVel, 0.0002), intWhen_a + objSnd_a.a);
					}
					else
					{
						varG.gain.setValueAtTime(Math.max(varVel, 0.0002), intWhen_a);
					}
					varG.gain.setValueAtTime(Math.max(varVel, 0.0002), intWhen_a + objSnd_a.a + objSnd_a.h);
					varG.gain.exponentialRampToValueAtTime(0.0001, intWhen_a + varTotal);
				}

				if (varIsSample)
				{
					varSrc = objCtx_a.createBufferSource();
					varSrc.buffer = varSbuf;
					varSrc.playbackRate.value = varRatio;
					if (objSnd_a.loop)
					{
						varSrc.loop = true;
						varSrc.loopStart = varSFrom;
						varSrc.loopEnd = varSFrom + varSLen;
						varSrc.start(intWhen_a, varSFrom);
					}
					else
					{
						varSrc.start(intWhen_a, varSFrom, varSLen);
					}
				}
				else if (objSnd_a.wave === 'noise')
				{
					varSrc = objCtx_a.createBufferSource();
					varSrc.buffer = noiseBuffer(objCtx_a);
					varSrc.loop = true;
					varSrc.start(intWhen_a, (Math.abs(Math.sin(intWhen_a * 997)) * 1.5));
				}
				else
				{
					varSrc = objCtx_a.createOscillator();
					if (objSnd_a.wave === 'pulse')
					{
						varSrc.setPeriodicWave(pulseWave(objCtx_a, objSnd_a.duty || 0.5));
					}
					else
					{
						varSrc.type = objSnd_a.wave === 'saw' ? 'sawtooth' : (objSnd_a.wave === 'tri' ? 'triangle' : 'sine');
					}
					var varNote = objO_a.note !== undefined ? objO_a.note : objSnd_a.note;
					var varF = (objO_a.note === undefined && objSnd_a.hz) ? objSnd_a.hz : midiToHz(varNote === undefined ? 60 : varNote);
					if (objSnd_a.sweep)
					{
						varSrc.frequency.setValueAtTime(objSnd_a.sweep[0], intWhen_a);
						varSrc.frequency.exponentialRampToValueAtTime(Math.max(objSnd_a.sweep[1], 1), intWhen_a + varTotal);
					}
					else if (objSnd_a.arp && objSnd_a.arp.length)
					{
						var intRate = objSnd_a.arpHz || 30,
							varT = 0,
							intI = 0;
						while (varT < varTotal)
						{
							varSrc.frequency.setValueAtTime(varF * Math.pow(2, objSnd_a.arp[intI % objSnd_a.arp.length] / 12), intWhen_a + varT);
							intI++;
							varT = intI / intRate;
						}
					}
					else
					{
						varSrc.frequency.setValueAtTime(varF, intWhen_a);
					}
					if (objSnd_a.vib)
					{
						var varLfo = objCtx_a.createOscillator(),
							varLg = objCtx_a.createGain();
						varLfo.frequency.value = objSnd_a.vib[0];
						varLg.gain.value = objSnd_a.vib[1];
						varLfo.connect(varLg);
						varLg.connect(varSrc.detune);
						varLfo.start(intWhen_a);
						varLfo.stop(intWhen_a + varTotal + 0.06);
						arrNodes.push(varLfo, varLg);
					}
					varSrc.start(intWhen_a);
				}
				if (varPw)
				{
					// pitch wave: [seconds, semitones from the note] points, straight lines between them (applied as detune, so it adds to sweep / arp / vib)
					varSrc.detune.setValueAtTime(varPw[0][1] * 100, intWhen_a);
					if (varPw[0][0] > 0)
					{
						varSrc.detune.setValueAtTime(varPw[0][1] * 100, intWhen_a + varPw[0][0]);
					}
					for (intK = 1; intK < varPw.length; intK++)
					{
						varSrc.detune.linearRampToValueAtTime(varPw[intK][1] * 100, intWhen_a + varPw[intK][0]);
					}
				}
				varLast = varSrc;
				if (objSnd_a.hp)
				{
					var varHp = objCtx_a.createBiquadFilter();
					varHp.type = 'highpass';
					varHp.frequency.value = objSnd_a.hp;
					varHp.Q.value = objSnd_a.q || 0.7;
					varLast.connect(varHp);
					varLast = varHp;
					arrNodes.push(varHp);
				}
				if (objSnd_a.cut)
				{
					var varLp = objCtx_a.createBiquadFilter();
					varLp.type = 'lowpass';
					varLp.frequency.value = objSnd_a.cut;
					varLp.Q.value = objSnd_a.q || 0.7;
					varLast.connect(varLp);
					varLast = varLp;
					arrNodes.push(varLp);
				}
				var arrTaps = [];
				if (varMbuf || varLive)
				{
					var varMsrc = varLive;
					if (varMbuf)
					{
						varMsrc = objCtx_a.createBufferSource();
						varMsrc.buffer = varMbuf;
						varMsrc.start(intWhen_a, varMFrom, varMLen);
						varMsrc.stop(intWhen_a + varMLen + 0.1);
						arrNodes.push(varMsrc);
					}
					varLast = vocoder(objCtx_a, varLast, varMsrc, intWhen_a, varMbuf ? varMLen : varTotal, objSnd_a.bands || 16, objSnd_a.hiss === undefined ? 0.4 : objSnd_a.hiss, arrNodes, arrTaps);
				}
				varLast.connect(varG);
				if (objO_a.pan !== undefined && objO_a.pan !== 3 && objCtx_a.createStereoPanner)
				{
					var varPn = objCtx_a.createStereoPanner();
					varPn.pan.value = [-1, -0.5, 0, 0.5, 1][Math.min(5, Math.max(1, objO_a.pan)) - 1];
					varG.connect(varPn);
					varPn.connect(varDest_a);
					arrNodes.push(varPn);
				}
				else
				{
					varG.connect(varDest_a);
				} // 1 hard left .. 5 hard right
				varSrc.stop(intWhen_a + varTotal + 0.05);
				if (varIsSample && varTotal > 1.5)
				{
					(objCtx_a._long = (objCtx_a._long || []).filter(function (objV_a)
					{
						return objV_a.end > objCtx_a.currentTime;
					})).push({ src: varSrc, g: varG, end: intWhen_a + varTotal + 0.05 });
				}
				varSrc.onended = function ()
				{
					if (varLive)
					{
						arrTaps.forEach(function (varT_a)
						{
							try
							{
								varLive.disconnect(varT_a);
							}
							catch (objErr) {}
						});
					}
					arrNodes.forEach(function (objN_a)
					{
						try
						{
							objN_a.disconnect();
						}
						catch (objErr) {}
					});
					try
					{
						varSrc.disconnect();
					}
					catch (objErr) {}
				};
			}
		}
	}

	// the output chain every context shares: master gain -> compressor (so many voices don't clip) -> analyser -> out
	function chain(objCtx_a, varMaster_a)
	{
		var varM = objCtx_a.createGain();
		varM.gain.value = varMaster_a;
		var varComp = objCtx_a.createDynamicsCompressor();
		varComp.threshold.value = -10;
		varComp.knee.value = 12;
		varComp.ratio.value = 6;
		varComp.attack.value = 0.003;
		varComp.release.value = 0.12;
		varM.connect(varComp);
		return { input: varM, output: varComp, master: varM };
	}

	// render the song (a JSMM song object) to samples: passes of 64 steps
	// keepScript: play the song's script (timed commands) and its pad sequence (the song) once from the start, instead of dropping them
	function renderSong(objEngine_a, varSong_a, intPasses_a, intRate_a, varKeepScript_a, varDone_a) // done(null, {samples, right, rate}) or done(error)
	{
		intRate_a = intRate_a || 44100;
		var objEng = new objEngine_a();
		objEng.fromJSON(JSON.parse(JSON.stringify(varSong_a)));
		if (!varKeepScript_a)
		{
			objEng.song.script = [];
		}
		objEng.tick = 0;
		objEng.playing = true;
		if (varKeepScript_a && objEng.song.script.length)
		{
			objEng.exec('replay');
		}
		if (varKeepScript_a && objEng.song.seq.length)
		{
			objEng.exec('song play once');
		} // the pad sequence, once through
		var varSd = objEng.stepDuration(),
			varSteps = intPasses_a * objEngine_a.MAXSTEPS,
			intTail = 2;
		var intFrames = Math.ceil((varSteps * varSd + intTail) * intRate_a);
		var objCtx = new OfflineAudioContext(2, intFrames, intRate_a);
		var objC = chain(objCtx, objEng.song.master);
		objC.output.connect(objCtx.destination);
		prepare(objCtx, objEng.song, function ()
		{
			try
			{
				for (var intI = 0; intI < varSteps; intI++)
				{
					var varR = objEng.stepTick();
					step(objCtx, objC.input, varR, intI * varSd, varSd, null);
				}
				objCtx.oncomplete = function (objEvent_a)
				{
					var varBuf = objEvent_a.renderedBuffer;
					varDone_a(null, { samples: varBuf.getChannelData(0), right: varBuf.getChannelData(1), rate: intRate_a });
				}; // samples = left; right is there for a stereo file
				objCtx.startRendering();
			}
			catch (objErr)
			{
				varDone_a(objErr);
			}
		});
	}

	function wavEncode(arrSamples_a, intRate_a, arrRight_a) // mono, or stereo when a right channel is given
	{
		var intCh = arrRight_a ? 2 : 1,
			intN = arrSamples_a.length,
			objBuf = new ArrayBuffer(44 + intN * 2 * intCh),
			objV = new DataView(objBuf),
			intI;

		function str(intO_a, strS_a)
		{
			for (var intK = 0; intK < strS_a.length; intK++)
			{
				objV.setUint8(intO_a + intK, strS_a.charCodeAt(intK));
			}
		}

		function pcm(varX_a)
		{
			var intQ = Math.max(-1, Math.min(1, varX_a));
			return intQ < 0 ? intQ * 32768 : intQ * 32767;
		}
		str(0, 'RIFF');
		objV.setUint32(4, 36 + intN * 2 * intCh, true);
		str(8, 'WAVE');
		str(12, 'fmt ');
		objV.setUint32(16, 16, true);
		objV.setUint16(20, 1, true);
		objV.setUint16(22, intCh, true);
		objV.setUint32(24, intRate_a, true);
		objV.setUint32(28, intRate_a * 2 * intCh, true);
		objV.setUint16(32, 2 * intCh, true);
		objV.setUint16(34, 16, true);
		str(36, 'data');
		objV.setUint32(40, intN * 2 * intCh, true);
		for (intI = 0; intI < intN; intI++)
		{
			objV.setInt16(44 + intI * 2 * intCh, pcm(arrSamples_a[intI]), true);
			if (arrRight_a)
			{
				objV.setInt16(46 + intI * 4, pcm(arrRight_a[intI]), true);
			}
		}
		return objBuf;
	}

	return { prepare: prepare, waiting: waiting, stopLong: stopLong, chipsStop: chipsStop, chipsRun: chipsRun, step: step, press: press, letGo: letGo, decodeSample: decodeSample, hit: hit, chain: chain, renderSong: renderSong, wavEncode: wavEncode, midiToHz: midiToHz };
});
