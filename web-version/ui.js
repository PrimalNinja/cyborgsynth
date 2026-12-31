// ui.js - Cyborg Synthesizer screen: spectrum analyser, 64-step lanes, sound list, 5-line console.
// The screen only ever shows the song JSON and sends command lines to the engine.
// One class, ES5. Give it the id of the element it lives in and call start():   var JSMM = new CyborgSynthUI('synth1'); JSMM.start();
// It builds its own screen inside that element, finds everything through element(m_strFormID, selector) and keeps its own state,
// so any number of copies can run on one page. Styles are in ui.css.
// (c) 2026 Cyborg Unicorn Pty Ltd

// LOCALDB: false = nothing is written to the browser or the disk (library and history stay in memory); true = keep them in the browser's local database (IndexedDB)
var LOCALDB = false;

function CyborgSynthUI(strFormID_a)
{
	// strFormID_a is the id of the element this copy lives in: 'synth1' or '#synth1'
	if (typeof strFormID_a !== 'string' || !/^#?[A-Za-z][A-Za-z0-9_-]*$/.test(strFormID_a))
	{
		throw new Error('new CyborgSynthUI(strFormID_a): the id of the element it lives in, e.g. new CyborgSynthUI(\'synth1\')');
	}
	var m_strFormID = (strFormID_a.charAt(0) === '#') ? strFormID_a : '#' + strFormID_a; // every element(m_strFormID, '.geX') lookup starts from here
	var m_varEngine = window.JSMMEngine,
		m_varSynth = window.JSMMSynth;

	// ---------------------------------------------------------------- private state
	// LOCALDB (top of this file) decides where the sound library (lib) and the command history live:
	//   false = plain memory, nothing is written anywhere (no IndexedDB, no localStorage, no cookies); gone when the page closes
	//   true  = IndexedDB 'cyborg-synthesizer' in the browser profile (localStorage as the fallback), kept between visits
	// The song itself is never stored either way: only the files you save leave the page.
	var m_objMem = {},
		m_varDb = null;
	var m_objStorage = {
		get: function (strK_a)
		{
			return Object.prototype.hasOwnProperty.call(m_objMem, strK_a) ? m_objMem[strK_a] : null;
		},
		set: function (strK_a, varV_a)
		{
			m_objMem[strK_a] = String(varV_a);

			if (LOCALDB)
			{
				if (m_varDb)
				{
					try
					{
						var varTx = m_varDb.transaction('kv', 'readwrite');
						varTx.objectStore('kv').put(m_objMem[strK_a], strK_a);
						varTx.onerror = function ()
						{
							log('storage: could not save (disk full?)', 'err');
						};
					}
					catch (objErr)
					{
						log('storage: ' + objErr, 'err');
					}
				}
				else
				{
					try
					{
						localStorage.setItem(strK_a, m_objMem[strK_a]);
					}
					catch (objErr) {}
				}
			}
		},
		del: function (varK_a)
		{
			delete m_objMem[varK_a];

			if (LOCALDB)
			{
				if (m_varDb)
				{
					try
					{
						m_varDb.transaction('kv', 'readwrite').objectStore('kv').delete(varK_a);
					}
					catch (objErr) {}
				}
				else
				{
					try
					{
						localStorage.removeItem(varK_a);
					}
					catch (objErr) {}
				}
			}
		},
		keys: function ()
		{
			return Object.keys(m_objMem);
		}
	};

	function loadStore(varDone_a)
	{
		var varDone2 = false;

		if (!LOCALDB)
		{
			varDone_a();
		}
		else
		{
			function fromLocal()
			{
				try
				{
					for (var intI = 0; intI < localStorage.length; intI++)
					{
						var varK = localStorage.key(intI);
						if (varK.indexOf('jsmm.') === 0 && !(varK in m_objMem))
						{
							m_objMem[varK] = localStorage.getItem(varK);
						}
					}
				}
				catch (objErr) {}
			}

			function finish()
			{
				varDone_a();
			}

			if (!window.indexedDB)
			{
				fromLocal();
				finish();
			}
			else
			{
				var varRq;
				try
				{
					varRq = indexedDB.open('cyborg-synthesizer', 1);
				}
				catch (objErr)
				{
					fromLocal();
					finish();
					varDone2 = true;
				}

				if (!varDone2)
				{
					varRq.onupgradeneeded = function ()
					{
						varRq.result.createObjectStore('kv');
					};
					varRq.onerror = function ()
					{
						fromLocal();
						finish();
					};
					varRq.onsuccess = function ()
					{
						m_varDb = varRq.result;
						var varCur = m_varDb.transaction('kv', 'readonly').objectStore('kv').openCursor();
						varCur.onsuccess = function ()
						{
							var varC = varCur.result;

							if (varC)
							{
								m_objMem[varC.key] = varC.value;
								varC.continue();
							}
							else
							{
								// first run after the move from localStorage: bring the old keys across once
								try
								{
									var arrOld = [],
										intI, varK;
									for (intI = 0; intI < localStorage.length; intI++)
									{
										varK = localStorage.key(intI);
										if (varK.indexOf('jsmm.') === 0)
										{
											arrOld.push(varK);
										}
									}
									arrOld.forEach(function (varKey_a)
									{
										if (!(varKey_a in m_objMem))
										{
											m_objStorage.set(varKey_a, localStorage.getItem(varKey_a));
										}
										localStorage.removeItem(varKey_a);
									});
								}
								catch (objErr) {}
								finish();
							}
						};
						varCur.onerror = function ()
						{
							finish();
						};
					};
				}
			}
		}
	}
	// a recorded blob -> AudioBuffer, with callbacks (FileReader + decodeAudioData's callback form)
	function decodeBlob(objBlob_a, varCtx_a, varOk_a, varFail_a)
	{
		var objRd = new FileReader();
		objRd.onload = function ()
		{
			varCtx_a.decodeAudioData(objRd.result, varOk_a, varFail_a);
		};
		objRd.onerror = varFail_a;
		objRd.readAsArrayBuffer(objBlob_a);
	}
	var m_objEngine = new m_varEngine({ storage: m_objStorage });
	var m_objMidi = null, // the browser's MIDI access
		m_arrMidiIds = []; // the devices seen, in the order of their numbers
	var m_objPlayer = { ctx: null, chain: null, analyser: null, next: 0, shown: [], wasPlaying: false, started: false, data: null };
	var m_arrLogLines = [],
		m_intLogScroll = 0,
		m_varHist = [],
		m_intHistIdx = 0;
	var m_arrPeaks = new Float32Array(128);
	var m_strSongLine = '';
	var m_varListRev = -1;
	var m_varAutosaveRev = 0,
		m_varSizeNow = null,
		m_varCleanRev = 0;
	var m_varLastLaneH = 28,
		m_intLastLaneCap = 8,
		m_intTouchY = 0,
		m_intTouchStart = 0;
	var m_intLaneScroll = 0; // first visible channel (0-based) when there are more channels than fit
	var m_varInp = null;

	// ---------------------------------------------------------------- private helpers
	// every lookup names its form: element('#synth1', '.geLanes') is the .lanes inside #synth1. Both parameters are required, so
	// several copies of the synth can run on one page and each only ever touches its own elements.
	function element(strScopeSelector_a, strSelector_a)
	{
		if (typeof strScopeSelector_a !== 'string' || typeof strSelector_a !== 'string' || !strScopeSelector_a || !strSelector_a)
		{
			throw new Error('element(form, selector): both are required');
		}
		var varRoot = document.querySelector(strScopeSelector_a);
		if (!varRoot)
		{
			throw new Error('element: no form ' + strScopeSelector_a);
		}
		var varEl = varRoot.querySelector(strSelector_a);
		if (!varEl)
		{
			throw new Error('element: nothing matches ' + strSelector_a + ' inside ' + strScopeSelector_a);
		}
		return varEl;
	}

	function root()
	{
		return element('body', m_strFormID);
	}

	function esc(varS_a)
	{
		return String(varS_a).replace(/&/g, '&amp;').replace(/</g, '&lt;');
	}

	function hue(intId_a)
	{
		return (intId_a * 137.5) % 360;
	}

	function color(varId_a, intL_a)
	{
		return 'hsl(' + hue(varId_a).toFixed(0) + ',72%,' + (intL_a || 58) + '%)';
	}

	// ---------------------------------------------------------------- the player: schedules the engine's ticks onto the audio clock
	function playerStart()
	{
		if (m_objPlayer.started)
		{
			if (m_objPlayer.ctx.state === 'suspended')
			{
				m_objPlayer.ctx.resume();
			}
		}
		else
		{
			var varAc = window.AudioContext || window.webkitAudioContext;

			if (varAc)
			{
				m_objPlayer.ctx = new varAc({ latencyHint: 'interactive' });
				m_objPlayer.chain = m_varSynth.chain(m_objPlayer.ctx, m_objEngine.song.master);
				m_objPlayer.analyser = m_objPlayer.ctx.createAnalyser();
				m_objPlayer.analyser.fftSize = 2048;
				m_objPlayer.analyser.smoothingTimeConstant = 0.7;
				m_objPlayer.analyser.minDecibels = -75;
				m_objPlayer.analyser.maxDecibels = -5;
				m_objPlayer.chain.output.connect(m_objPlayer.analyser);
				m_objPlayer.analyser.connect(m_objPlayer.ctx.destination);
				m_objPlayer.data = new Uint8Array(m_objPlayer.analyser.frequencyBinCount);
				m_objPlayer.next = m_objPlayer.ctx.currentTime + 0.05;
				m_objPlayer.started = true;
				m_objPlayer.ctx.resume();
				setInterval(playerPump, 25);
			}
		}
	}

	// the song stopped or started again since the last look: silence what it left sounding
	function playerCut()
	{
		var varCtx = m_objPlayer.ctx;
		if (m_objPlayer.gen !== m_objEngine.stopGen)
		{
			m_objPlayer.gen = m_objEngine.stopGen;
			m_varSynth.stopLong(varCtx);
			m_varSynth.chipsStop(varCtx, !m_objEngine.playing); // a song that starts again leaves a player's held notes
			m_objPlayer.next = Math.max(m_objPlayer.next, varCtx.currentTime + 0.03);
		}
	}

	function playerPump()
	{
		var varCtx = m_objPlayer.ctx;
		m_varSynth.chipsRun(varCtx, m_objEngine.song.chipset !== 'standard');
		m_objPlayer.chain.master.gain.value = m_objEngine.song.master;
		playerCut();

		if (!m_objEngine.playing)
		{
			if (m_objPlayer.wasPlaying && varCtx.currentTime >= m_objPlayer.next)
			{
				m_varSynth.chipsStop(varCtx, false); // the song came to its end: what the chips still hold
				m_objPlayer.wasPlaying = false;
			}
		}
		else
		{
			if (!m_objPlayer.wasPlaying)
			{
				m_objPlayer.next = Math.max(m_objPlayer.next, varCtx.currentTime + 0.03);
				m_objPlayer.wasPlaying = true;
			}

			if (varCtx.state !== 'running')
			{
				m_objPlayer.next = varCtx.currentTime + 0.05;
			}
			else
			{
				if (m_varSynth.waiting(varCtx, m_objEngine.song))
				{
					m_objPlayer.next = varCtx.currentTime + 0.05;
					m_objPlayer.loading = true;
				}
				else
				{
					m_objPlayer.loading = false;
					while (m_objPlayer.next < varCtx.currentTime + 0.12)
					{
						var varR = m_objEngine.stepTick();
						m_varSynth.step(varCtx, m_objPlayer.chain.input, varR, m_objPlayer.next, m_objEngine.stepDuration(), m_objPlayer.mic ? m_objPlayer.mic.node : null);
						m_objPlayer.shown.push({ t: m_objPlayer.next, tick: varR.tick, pad: m_objEngine.playPadNum(), len: m_objEngine.stepDuration() });
						m_objPlayer.next += m_objEngine.stepDuration();
					}
					while (m_objPlayer.shown.length > 64)
					{
						m_objPlayer.shown.shift();
					}
				}
			}
		}
	}

	function playerHitNow(varSnd_a, varNote_a, varVel_a, varMod_a, varPan_a)
	{
		if (m_objPlayer.started)
		{
			m_varSynth.hit(m_objPlayer.ctx, m_objPlayer.chain.input, varSnd_a, m_objPlayer.ctx.currentTime + 0.01, { note: varNote_a, vel: varVel_a, mod: varMod_a, pan: varPan_a, live: m_objPlayer.mic ? m_objPlayer.mic.node : null, plus: m_objEngine.song.chipset !== 'standard' });
		}
	}

	// what is heard now, for notes played by hand (the engine's heard): the speakers are a little behind the audio clock
	function playerHeard()
	{
		var varCtx = m_objPlayer.ctx,
			arrS = m_objPlayer.shown,
			objResult = null,
			intI, varT;
		if (m_objPlayer.started)
		{
			varT = varCtx.currentTime - (varCtx.outputLatency || varCtx.baseLatency || 0);
			for (intI = 0; intI < arrS.length; intI++)
			{
				if (arrS[intI].t <= varT)
				{
					objResult = { tick: arrS[intI].tick, frac: Math.min(1, (varT - arrS[intI].t) / arrS[intI].len), pad: arrS[intI].pad, next: intI + 1 < arrS.length ? arrS[intI + 1] : null };
				}
			}
		}
		return objResult || { tick: Math.max(0, m_objEngine.tick - 1), frac: 0, pad: m_objEngine.playPadNum(), next: null };
	}

	// ---------------------------------------------------------------- MIDI devices. A message becomes the command  midi in <device> <status> <a> <b>
	function midiLost(objErr_a)
	{
		log('midi: the browser did not open the devices (' + (objErr_a && objErr_a.message ? objErr_a.message : objErr_a) + ')', 'err');
		m_objEngine.exec('midi off');
	}

	function midiMessage(intDev_a, arrData_a)
	{
		var objR;
		if (m_objEngine.midi.on && arrData_a[0] >= 128 && arrData_a[0] < 240)
		{
			objR = m_objEngine.exec('midi in ' + intDev_a + ' ' + arrData_a[0] + ' ' + (arrData_a[1] || 0) + ' ' + (arrData_a[2] || 0));
			if (!objR.ok)
			{
				log(objR.out.join(' '), 'err');
			}
		}
	}

	function midiOpened(objAccess_a)
	{
		m_objMidi = objAccess_a;
		objAccess_a.onstatechange = midiDevices;
		midiDevices();
	}

	// the devices there are now. A device keeps its number while the page is open, unplugged or not
	function midiDevices()
	{
		var arrNew = [];
		m_objMidi.inputs.forEach(function (objIn_a)
		{
			var intAt = m_arrMidiIds.indexOf(objIn_a.id);
			if (intAt < 0)
			{
				intAt = m_arrMidiIds.push(objIn_a.id) - 1;
				m_objEngine.midi.devices[intAt] = objIn_a.name || 'device';
				arrNew.push((intAt + 1) + ' ' + m_objEngine.midi.devices[intAt]);
			}
			objIn_a.onmidimessage = function (objEvent_a)
			{
				midiMessage(intAt + 1, objEvent_a.data);
			};
		});
		if (arrNew.length)
		{
			log('midi devices: ' + arrNew.join(', '), 'ok');
		}
		else if (!m_arrMidiIds.length)
		{
			log('midi: no device is plugged in yet (plug one in: it is seen by itself)', 'info');
		}
	}

	function midiAction(objA_a)
	{
		if (objA_a.on && !m_objMidi)
		{
			if (navigator.requestMIDIAccess)
			{
				navigator.requestMIDIAccess().then(midiOpened, midiLost);
			}
			else
			{
				log('midi: this browser has no MIDI (Chrome, Edge and Firefox have)', 'err');
			}
		}
	}

	// the step that is sounding right now (-1: none yet)
	function playerCurrent()
	{
		var intResult;

		if (!m_objPlayer.started || !m_objPlayer.shown.length)
		{
			intResult = m_objEngine.tick - 1;
		}
		else
		{
			var varT = m_objPlayer.ctx.currentTime,
				intS = -1;
			for (var intI = 0; intI < m_objPlayer.shown.length; intI++)
			{
				if (m_objPlayer.shown[intI].t <= varT)
				{
					intS = m_objPlayer.shown[intI].tick;
				}
				else
				{
					break;
				}
			}
			intResult = intS < 0 ? m_objEngine.tick - 1 : intS;
		}

		return intResult;
	}

	// ---------------------------------------------------------------- the console
	function logN()
	{
		return Math.max(1, Math.floor(element(m_strFormID, '.geLog').clientHeight / 18));
	}

	function drawLog()
	{
		var intEnd = m_arrLogLines.length - m_intLogScroll,
			intStart = Math.max(0, intEnd - logN()),
			strHtml = '';
		for (var intI = intStart; intI < intEnd; intI++)
		{
			strHtml += '<div class="gs' + m_arrLogLines[intI].c.charAt(0).toUpperCase() + m_arrLogLines[intI].c.slice(1) + '">' + esc(m_arrLogLines[intI].t) + '</div>';
		}
		element(m_strFormID, '.geLog').innerHTML = strHtml;
	}

	function log(strText_a, strCls_a)
	{
		m_arrLogLines.push({ t: strText_a, c: strCls_a || 'info' });
		if (m_arrLogLines.length > 400)
		{
			m_arrLogLines.shift();
		}
		m_intLogScroll = 0;
		drawLog();
	}

	function showPage(arrLines_a)
	{
		element(m_strFormID, '.gePage').hidden = false;
		element(m_strFormID, '.gePage').firstChild.textContent = arrLines_a.join('\n');
	}

	function hidePage()
	{
		element(m_strFormID, '.gePage').hidden = true;
	}

	function submit(strLine_a, objPayload_a) // everything the screen does goes through here as a command line; payload carries a file's bytes with it
	{
		var varResult;
		strLine_a = strLine_a.trim();

		if (strLine_a)
		{
			if (!objPayload_a && m_varHist[m_varHist.length - 1] !== strLine_a)
			{
				m_varHist.push(strLine_a);
				if (m_varHist.length > 200)
				{
					m_varHist.shift();
				}
				m_objStorage.set('jsmm.' + m_strFormID.substring(1) + '.hist', JSON.stringify(m_varHist));
			}
			m_intHistIdx = m_varHist.length;
			hidePage();
			log(m_objEngine.user + '> ' + strLine_a, 'cmd');
			var arrR = m_objEngine.exec(strLine_a, undefined, objPayload_a ? { payload: objPayload_a } : undefined);
			arrR.out.forEach(function (varL_a)
			{
				log(varL_a, arrR.ok ? 'ok' : 'err');
			});
			if (arrR.page)
			{
				showPage(arrR.page);
			}
			varResult = arrR.ok;
		}

		return varResult;
	}

	// a pasted block: split on CRLF / CR / LF and run each line in order (blank lines and # comments skipped)
	function submitBlock(strText_a)
	{
		var arrLines = strText_a.split(/\r\n|\r|\n/).map(function (strL_a)
		{
			return strL_a.trim();
		}).filter(function (strL_a)
		{
			return strL_a && strL_a.charAt(0) !== '#';
		});
		var intBad = 0;
		arrLines.forEach(function (varL_a)
		{
			if (!submit(varL_a))
			{
				intBad++;
			}
		});
		if (arrLines.length > 1)
		{
			log('pasted ' + arrLines.length + ' lines' + (intBad ? ', ' + intBad + ' failed' : ''), intBad ? 'err' : 'info');
		}
		return arrLines.length;
	}

	function complete()
	{
		var varV = m_varInp.value,
			arrParts = varV.split(/\s+/),
			strLast = arrParts[arrParts.length - 1].toLowerCase(),
			arrPool;
		if (arrParts.length === 1)
		{
			arrPool = m_varEngine.commandNames();
		}
		else
		{
			arrPool = m_objEngine.song.sounds.map(function (objS_a)
			{
				return objS_a.name;
			}).concat(m_objEngine.song.sounds.map(function (varS_a)
			{
				return m_varEngine.soundCode(varS_a).toLowerCase();
			}), Object.keys(m_varEngine.PRESETS), ['every', 'at', 'stop', 'loop', 'all', 'master', 'save', 'load', 'ls', 'rm', 'off', 'sine', 'tri', 'saw', 'pulse', 'noise', 'duty', 'sweep', 'vib', 'arp', 'cut', 'hp', 'vol', 'pad', 'song', 'clear', 'copy', 'swap', 'name', 'next', 'prev', 'add', 'ins', 'del', 'play', 'once']);
		}
		var arrC = arrPool.filter(function (varX_a)
		{
			return varX_a.indexOf(strLast) === 0;
		});
		arrC = arrC.filter(function (varX_a, varI_a)
		{
			return arrC.indexOf(varX_a) === varI_a;
		});

		if (arrC.length)
		{
			var varPre = arrC[0];
			for (var intI = 1; intI < arrC.length; intI++)
			{
				while (arrC[intI].indexOf(varPre) !== 0)
				{
					varPre = varPre.slice(0, -1);
				}
			}
			arrParts[arrParts.length - 1] = varPre + (arrC.length === 1 ? ' ' : '');
			m_varInp.value = arrParts.join(' ');
			if (arrC.length > 1)
			{
				log(arrC.sort().join('  '), 'info');
			}
		}
	}

	// keys mode: the keyboard plays and enters notes instead of typing into the console (capture phase, so the console never sees the letters)
	function onKeysDown(objEvent_a)
	{
		if (m_objEngine.keys.on && !objEvent_a.ctrlKey && !objEvent_a.metaKey && !objEvent_a.altKey)
		{
			if (objEvent_a.key === 'Escape')
			{
				submit('keys off');
				m_varInp.focus();
				objEvent_a.preventDefault();
				objEvent_a.stopPropagation();
			}
			else
			{
				if (objEvent_a.key !== 'F5' && objEvent_a.key !== 'Tab' && !/^F\d+$/.test(objEvent_a.key))
				{
					playerStart();
					if (m_objEngine.keyPress(objEvent_a.key, objEvent_a.shiftKey))
					{
						objEvent_a.preventDefault();
						objEvent_a.stopPropagation();
						keyScroll();
					}
				}
			}
		}
	}

	function keyScroll() // keep the cursor's channel on screen
	{
		var intCap = m_intLastLaneCap || 8,
			varI = m_objEngine.keys.ch - 1;
		if (varI < m_intLaneScroll)
		{
			m_intLaneScroll = varI;
		}
		else if (varI >= m_intLaneScroll + intCap)
		{
			m_intLaneScroll = varI - intCap + 1;
		}
	}

	function onKeyDown(objEvent_a)
	{
		playerStart();
		if (objEvent_a.key === 'Enter')
		{
			submit(m_varInp.value);
			m_varInp.value = '';
			objEvent_a.preventDefault();
		}
		else if (objEvent_a.key === 'ArrowUp')
		{
			if (m_intHistIdx > 0)
			{
				m_intHistIdx--;
				m_varInp.value = m_varHist[m_intHistIdx];
			}
			objEvent_a.preventDefault();
		}
		else if (objEvent_a.key === 'ArrowDown')
		{
			if (m_intHistIdx < m_varHist.length - 1)
			{
				m_intHistIdx++;
				m_varInp.value = m_varHist[m_intHistIdx];
			}
			else
			{
				m_intHistIdx = m_varHist.length;
				m_varInp.value = '';
			}
			objEvent_a.preventDefault();
		}
		else if (objEvent_a.key === 'Tab')
		{
			complete();
			objEvent_a.preventDefault();
		}
		else if (objEvent_a.key === 'Escape')
		{
			hidePage();
		}
		else if (objEvent_a.key === 'PageUp')
		{
			m_intLogScroll = Math.min(Math.max(0, m_arrLogLines.length - logN()), m_intLogScroll + 4);
			drawLog();
			objEvent_a.preventDefault();
		}
		else if (objEvent_a.key === 'PageDown')
		{
			m_intLogScroll = Math.max(0, m_intLogScroll - 4);
			drawLog();
			objEvent_a.preventDefault();
		}
	}

	function onPaste(objEvent_a)
	{
		var varT = (objEvent_a.clipboardData || window.clipboardData).getData('text');

		if (/[\r\n]/.test(varT))
		{
			objEvent_a.preventDefault();
			playerStart();
			var varPre = m_varInp.value.slice(0, m_varInp.selectionStart),
				varPost = m_varInp.value.slice(m_varInp.selectionEnd);
			m_varInp.value = '';
			submitBlock(varPre + varT + varPost);
		}
	}

	function onLanesTouchStart(objEvent_a)
	{
		if (objEvent_a.touches.length === 1)
		{
			m_intTouchY = objEvent_a.touches[0].clientY;
			m_intTouchStart = m_intLaneScroll;
		}
	}

	function onLanesTouchMove(objEvent_a)
	{
		if (objEvent_a.touches.length === 1)
		{
			m_intLaneScroll = Math.max(0, m_intTouchStart + Math.round((m_intTouchY - objEvent_a.touches[0].clientY) / m_varLastLaneH));
			objEvent_a.preventDefault();
		}
	}

	function onLanesWheel(objEvent_a)
	{
		var intStep = Math.max(1, Math.round(Math.abs(objEvent_a.deltaY) / 40));
		m_intLaneScroll = Math.max(0, m_intLaneScroll + (objEvent_a.deltaY > 0 ? intStep : -intStep));
		objEvent_a.preventDefault();
	}

	function onWheel(objEvent_a)
	{
		m_intLogScroll = Math.max(0, Math.min(Math.max(0, m_arrLogLines.length - logN()), m_intLogScroll + (objEvent_a.deltaY > 0 ? -1 : 1)));
		drawLog();
		objEvent_a.preventDefault();
	}

	// ---------------------------------------------------------------- actions from the engine
	function download(strName_a, varData_a, strType_a)
	{
		var varA = document.createElement('a'),
			objBlob = new Blob(Array.isArray(varData_a) ? varData_a : [varData_a], { type: strType_a || 'application/octet-stream' });
		varA.href = URL.createObjectURL(objBlob);
		varA.download = strName_a;
		document.body.appendChild(varA);
		varA.click();
		setTimeout(function ()
		{
			URL.revokeObjectURL(varA.href);
			varA.parentNode.removeChild(varA);
		}, 1000);
	}

	function onAction(objA_a)
	{
		if (objA_a.type === 'hit')
		{
			playerHitNow(objA_a.sound, objA_a.note, objA_a.vel, objA_a.mod, objA_a.pan);
		}
		else if (objA_a.type === 'press')
		{
			if (m_objPlayer.started)
			{
				playerCut(); // (a stop just before it must not end this note)
				m_varSynth.press(m_objPlayer.ctx, m_objPlayer.chain.input, objA_a.key, objA_a.sound, m_objPlayer.ctx.currentTime + 0.005, { note: objA_a.note, vel: objA_a.vel, mod: objA_a.mod, pan: objA_a.pan, live: m_objPlayer.mic ? m_objPlayer.mic.node : null, plus: m_objEngine.song.chipset !== 'standard' });
			}
		}
		else if (objA_a.type === 'letgo')
		{
			if (m_objPlayer.started)
			{
				m_varSynth.letGo(m_objPlayer.ctx, objA_a.key);
			}
		}
		else if (objA_a.type === 'midi')
		{
			midiAction(objA_a);
		}
		else if (objA_a.type === 'saved')
		{
			m_varCleanRev = m_objEngine.rev;
		}
		else if (objA_a.type === 'download')
		{
			download(objA_a.name, objA_a.data, 'application/json');
		}
		else if (objA_a.type === 'import')
		{
			element(m_strFormID, '.geFile').click();
		}
		else if (objA_a.type === 'sample')
		{
			m_intSampleFor = objA_a.id;
			element(m_strFormID, '.geSfile').click();
		}
		else if (objA_a.type === 'mic')
		{
			micAction(objA_a);
		}
		else if (objA_a.type === 'wav')
		{
			m_varSynth.renderSong(m_varEngine, m_objEngine.song, objA_a.passes, undefined, objA_a.song, function (varErr_a, objR_a)
			{
				if (varErr_a)
				{
					log('wav failed: ' + varErr_a, 'err');
				}
				else
				{
					var strName = (m_objEngine.song.name.replace(/[^a-z0-9_\-]/gi, '_') || 'song') + '.wav';
					download(strName, m_varSynth.wavEncode(objR_a.samples, objR_a.rate, objR_a.right), 'audio/wav');
					log('wav: ' + strName + ' (' + (objR_a.samples.length / objR_a.rate).toFixed(1) + ' s)', 'ok');
				}
			});
		}
	}

	// ---- the live microphone: opened on demand, never part of the song. A sound with  voc mic  is shaped by it; a take becomes a sample sound.
	// the voice heard from the segment start up to T (ctx time) becomes a sample sound and goes on its pad
	function segFinish(objM_a, varPad_a, intT_a)
	{
		var varRate = m_objPlayer.ctx.sampleRate,
			arrParts = [],
			arrKeep = [],
			intTotal = 0,
			intI;
		objM_a.chunks2.forEach(function (objC_a)
		{
			var intN = objC_a.d.length,
				intI0 = Math.max(0, Math.round((objM_a.seg.t0 - objC_a.t) * varRate)),
				intI1 = intT_a === Infinity ? intN : Math.min(intN, Math.round((intT_a - objC_a.t) * varRate));
			if (intI1 > intI0)
			{
				arrParts.push(objC_a.d.subarray(intI0, intI1));
				intTotal += intI1 - intI0;
			}
			if (intI1 < intN)
			{
				arrKeep.push({ t: objC_a.t + Math.max(0, intI1) / varRate, d: objC_a.d.subarray(Math.max(0, intI1)) });
			}
		});
		objM_a.chunks2 = arrKeep;

		if (!(intTotal < varRate * 0.05))
		{
			var arrOut = new Float32Array(intTotal),
				intAt = 0,
				intPk = 0;
			arrParts.forEach(function (varP_a)
			{
				arrOut.set(varP_a, intAt);
				intAt += varP_a.length;
			});
			for (intI = 0; intI < arrOut.length; intI++)
			{
				var varQ = Math.abs(arrOut[intI]);
				if (varQ > intPk)
				{
					intPk = varQ;
				}
			}
			objM_a.takes++;
			useSample(new File([m_varSynth.wavEncode(arrOut, varRate)], 'mic take ' + objM_a.takes + '.wav', { type: 'audio/wav' }), 0, function ()
			{
				var varT = m_objEngine.lastTake();
				if (varT)
				{
					submit('take ' + m_varEngine.soundCode(varT) + ' ' + varPad_a + ' ' + m_objEngine.keys.ch);
				}
			});
		}
	}
	// mic test: hear yourself and keep a short test clip (not part of the song) so  mic replay  can play it back
	function testStart(objM_a)
	{
		if (typeof MediaRecorder === 'undefined')
		{
			log('mic: this browser cannot record the test', 'err');
		}
		else
		{
			// hear yourself straight to the speakers, not through the song master and compressor (a low master made the test faint)
			if (!objM_a.tmon)
			{
				objM_a.tmon = m_objPlayer.ctx.createGain();
				objM_a.tmon.gain.value = 3;
				objM_a.tlim = m_objPlayer.ctx.createDynamicsCompressor();
				objM_a.tmon.connect(objM_a.tlim);
				objM_a.tlim.connect(m_objPlayer.ctx.destination);
			}
			objM_a.node.connect(objM_a.tmon);
			objM_a.tchunks = [];
			objM_a.trec = new MediaRecorder(objM_a.rdest.stream);
			objM_a.trec.ondataavailable = function (objEvent_a)
			{
				if (objEvent_a.data && objEvent_a.data.size)
				{
					objM_a.tchunks.push(objEvent_a.data);
				}
			};
			objM_a.trec.onstop = function ()
			{
				var objBlob = new Blob(objM_a.tchunks, { type: objM_a.trec.mimeType || 'audio/webm' }),
					varCtx = m_objPlayer.ctx;
				decodeBlob(objBlob, varCtx, function (objBuf_a)
				{
					var varD = objBuf_a.getChannelData(0),
						intPk = 0,
						intI;
					for (intI = 0; intI < varD.length; intI++)
					{
						var varQ = Math.abs(varD[intI]);
						if (varQ > intPk)
						{
							intPk = varQ;
						}
					}
					var varK = intPk > 0.0005 ? 0.9 / intPk : 1,
						varNb = varCtx.createBuffer(1, varD.length, objBuf_a.sampleRate),
						varO = varNb.getChannelData(0);
					for (intI = 0; intI < varD.length; intI++)
					{
						varO[intI] = varD[intI] * varK;
					}
					m_objPlayer.testBuf = varNb;
					log('mic test kept (' + (varD.length / objBuf_a.sampleRate).toFixed(1) + ' s, peak ' + Math.round(intPk * 100) + '%): mic replay plays it', 'ok');
				}, function ()
				{
					log('mic test: could not read the clip', 'err');
				});
				if (objM_a.auto)
				{
					micOff();
				}
			};
			objM_a.trec.start();
		}
	}

	function testStop(objM_a)
	{
		if (objM_a && objM_a.tmon)
		{
			try
			{
				objM_a.node.disconnect(objM_a.tmon);
			}
			catch (objErr) {}
		}
		if (objM_a && objM_a.trec && objM_a.trec.state !== 'inactive')
		{
			objM_a.trec.stop();
		}
	}

	function putTake() // the take goes on the lane: step 1 of the channel you are working on, so it plays with the song
	{
		var varT = m_objEngine.lastTake();

		if (varT)
		{
			submit('ch ' + m_objEngine.keys.ch + ' ' + m_varEngine.soundCode(varT) + ' at 1');
		}
	}
	var m_varMicDev = 0,
		m_varMicDevId = ''; // the microphone chosen with  mic device <n>  (none = the browser's default)
	function micOff()
	{
		var varM = m_objPlayer.mic;

		if (varM)
		{
			if (varM.rec && varM.rec.state !== 'inactive')
			{
				varM.discard = true;
				varM.rec.stop();
			}
			if (varM.trec && varM.trec.state !== 'inactive')
			{
				varM.trec.onstop = null;
				varM.trec.stop();
				m_objEngine.mic.testing = false;
			}
			varM.stream.getTracks().forEach(function (objT_a)
			{
				objT_a.stop();
			});
			try
			{
				if (varM.sp)
				{
					varM.sp.disconnect();
					varM.sz.disconnect();
				}
				varM.src.disconnect();
				varM.an.disconnect();
				varM.rdest.disconnect();
				varM.node.disconnect();
				varM.mon.disconnect();
				varM.pn.disconnect();
			}
			catch (objErr) {}
			m_objPlayer.mic = null;
			m_objEngine.mic.on = false;
			m_objEngine.mic.rec = false;
		}
	}

	function micAction(objA_a)
	{
		var varDone = false;
		var varM = m_objPlayer.mic;

		if (objA_a.op === 'off')
		{
			micOff();
			log('mic off', 'ok');
		}
		else
		{
			if (objA_a.op === 'devices' || objA_a.op === 'device')
			{
				if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices)
				{
					log('mic: this browser cannot list microphones', 'err');
				}
				else
				{
					navigator.mediaDevices.enumerateDevices().then(function (arrAll_a)
					{
						var arrIns = arrAll_a.filter(function (objD_a)
						{
							return objD_a.kind === 'audioinput';
						});

						if (objA_a.op === 'devices')
						{
							if (!arrIns.length)
							{
								log('no microphones found', 'err');
							}
							else
							{
								if (!arrIns[0].label)
								{
									log('microphone names appear after mic on has been allowed once: mic on, then mic devices', 'err');
								}
								arrIns.forEach(function (objD_a, varI_a)
								{
									log((varI_a + 1) + ': ' + (objD_a.label || '(unnamed)') + (varI_a + 1 === m_varMicDev ? '   <-- in use' : ''), 'ok');
								});
							}
						}
						else
						{
							if (objA_a.value > arrIns.length)
							{
								log('mic: there are only ' + arrIns.length + ' microphones (mic devices)', 'err');
							}
							else
							{
								m_varMicDev = objA_a.value;
								m_varMicDevId = arrIns[objA_a.value - 1].deviceId;
								var varWas = !!m_objPlayer.mic;
								if (varWas)
								{
									micOff();
								}
								log('microphone ' + objA_a.value + ': ' + (arrIns[objA_a.value - 1].label || '(unnamed)'), 'ok');
								if (varWas)
								{
									micAction({ op: 'on' });
								}
							}
						}
					});
				}
			}
			else
			{
				if (objA_a.op === 'test')
				{
					if (objA_a.start)
					{
						if (!varM)
						{
							micAction({ op: 'on', then: 'test' });
							varDone = true;
						}

						if (!varDone)
						{
							testStart(varM);
						}
					}
					else
					{
						testStop(varM);
					}
				}
				else
				{
					if (objA_a.op === 'replay')
					{
						if (!m_objPlayer.testBuf)
						{
							log('no mic test yet: mic test, talk, mic test again', 'err');
						}
						else
						{
							playerStart();
							var varBs = m_objPlayer.ctx.createBufferSource();
							varBs.buffer = m_objPlayer.testBuf;
							varBs.connect(m_objPlayer.ctx.destination);
							varBs.start();
						}
					}
					else
					{
						if (objA_a.op === 'begin')
						{
							if (varM && varM.sp)
							{
								varM.seg = { t0: m_objPlayer.next };
								varM.chunks2 = [];
								log('recording with the song: the first pad starts now', 'ok');
							}
						}
						else
						{
							if (objA_a.op === 'cut')
							{
								if (varM && varM.seg)
								{
									segFinish(varM, objA_a.pad, m_objPlayer.next);
									varM.seg = { t0: m_objPlayer.next };
								}
							}
							else
							{
								if (objA_a.op === 'monitor')
								{
									if (varM)
									{
										varM.mon.gain.value = objA_a.value;
									}
								}
								else
								{
									if (objA_a.op === 'gain')
									{
										if (varM)
										{
											varM.node.gain.value = objA_a.value;
										}
									}
									else
									{
										if (objA_a.op === 'pan')
										{
											if (varM && varM.pn)
											{
												varM.pn.pan.value = [-1, -0.5, 0, 0.5, 1][objA_a.value - 1];
											}
										}
										else
										{
											if (objA_a.op === 'on')
											{
												if (varM)
												{
													if (objA_a.then === 'rec')
													{
														micAction({ op: 'rec' });
													}
												}
												else
												{
													playerStart();

													if (!m_objPlayer.ctx)
													{
														log('mic: no audio in this browser', 'err');
													}
													else
													{
														if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
														{
															log('mic: this browser has no microphone access (it needs https or localhost)', 'err');
														}
														else
														{
															navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, deviceId: m_varMicDevId ? { exact: m_varMicDevId } : undefined } }).then(function (objStream_a)
															{
																if (m_objPlayer.mic)
																{
																	objStream_a.getTracks().forEach(function (objT_a)
																	{
																		objT_a.stop();
																	});
																}
																else
																{
																	var varSrc = m_objPlayer.ctx.createMediaStreamSource(objStream_a),
																		varNode = m_objPlayer.ctx.createGain(),
																		varMon = m_objPlayer.ctx.createGain();
																	varNode.gain.value = m_objEngine.mic.gain;
																	varNode.channelCount = 1;
																	varNode.channelCountMode = 'explicit';
																	varNode.channelInterpretation = 'speakers';
																	varSrc.connect(varNode); // one mono voice: a two-channel input with the mic on one side only would come out in one ear
																	var varPn = m_objPlayer.ctx.createStereoPanner ? m_objPlayer.ctx.createStereoPanner() : m_objPlayer.ctx.createGain();
																	if (varPn.pan)
																	{
																		varPn.pan.value = [-1, -0.5, 0, 0.5, 1][m_objEngine.mic.pan - 1];
																	}
																	varMon.gain.value = m_objEngine.mic.monitor;
																	varNode.connect(varMon);
																	varMon.connect(varPn);
																	varPn.connect(m_objPlayer.chain.input);
																	var varAn = m_objPlayer.ctx.createAnalyser();
																	varAn.fftSize = 512;
																	varNode.connect(varAn);
																	var varRdest = m_objPlayer.ctx.createMediaStreamDestination();
																	varNode.connect(varRdest); // takes are recorded after the boost, not from the raw input
																	m_objPlayer.mic = { stream: objStream_a, rdest: varRdest, src: varSrc, an: varAn, buf: new Float32Array(512), node: varNode, mon: varMon, pn: varPn, rec: null, chunks: [], t0: 0, takes: 0 };
																	m_objEngine.mic.on = true;
																	log('mic on: sounds with  voc mic  now follow your voice live', 'ok');
																	if (objA_a.then === 'rec')
																	{
																		m_objPlayer.mic.auto = true;
																		micAction({ op: 'rec' });
																	}
																	if (objA_a.then === 'test')
																	{
																		m_objPlayer.mic.auto = true;
																		testStart(m_objPlayer.mic);
																	}
																}
															}, function (objErr_a)
															{
																log('mic: ' + (objErr_a && objErr_a.name === 'NotAllowedError' ? 'the browser refused the microphone (allow it for this page)' : 'no microphone (' + (objErr_a && objErr_a.name) + ')'), 'err');
															});
														}
													}
												}
											}
											else
											{
												if (varM)
												{
													if (objA_a.op === 'rec' && m_objEngine.mic.sync)
													{
														if (!m_objPlayer.ctx.createScriptProcessor)
														{
															log('mic: this browser cannot record with the song', 'err');
															m_objEngine.mic.sync = false;
														}
														else
														{
															varM.chunks2 = [];
															varM.seg = null;
															varM.sp = m_objPlayer.ctx.createScriptProcessor(4096, 1, 1);
															varM.sp.onaudioprocess = function (objEv_a)
															{
																if (varM.seg)
																{
																	varM.chunks2.push({ t: objEv_a.playbackTime, d: new Float32Array(objEv_a.inputBuffer.getChannelData(0)) });
																}
															};
															var varZ = m_objPlayer.ctx.createGain();
															varZ.gain.value = 0;
															varM.sz = varZ;
															varM.node.connect(varM.sp);
															varM.sp.connect(varZ);
															varZ.connect(m_objPlayer.ctx.destination);
															m_objEngine.mic.rec = true;
															log('recording with the song: it starts at the next pad, and each pad gets its own piece (mic stop to finish)', 'ok');
														}
													}
													else
													{
														if (objA_a.op === 'stop' && varM.sp)
														{
															if (varM.seg && objA_a.pad)
															{
																segFinish(varM, objA_a.pad, Infinity);
															}
															try
															{
																varM.node.disconnect(varM.sp);
																varM.sp.disconnect();
																varM.sz.disconnect();
															}
															catch (objErr) {}
															varM.sp = null;
															varM.seg = null;
															m_objEngine.mic.rec = false;
															m_objEngine.mic.sync = false;
															if (varM.auto)
															{
																micOff();
															}
														}
														else
														{
															if (objA_a.op === 'rec')
															{
																if (typeof MediaRecorder === 'undefined')
																{
																	log('mic: this browser cannot record', 'err');
																	varDone = true;
																}

																if (!varDone)
																{
																	varM.chunks = [];
																	varM.discard = false;
																	varM.rec = new MediaRecorder(varM.rdest.stream);
																	varM.t0 = Date.now();
																	m_objEngine.mic.rec = true;
																	varM.rec.ondataavailable = function (objEvent_a)
																	{
																		if (objEvent_a.data && objEvent_a.data.size)
																		{
																			varM.chunks.push(objEvent_a.data);
																		}
																	};
																	varM.rec.onstop = function ()
																	{
																		m_objEngine.mic.rec = false;

																		if (!varM.discard)
																		{
																			varM.takes++;
																			var varType = (varM.rec && varM.rec.mimeType) || 'audio/webm',
																				strExt = /ogg/.test(varType) ? 'ogg' : (/mp4/.test(varType) ? 'm4a' : 'webm');
																			var intTake = varM.takes,
																				objBlob = new Blob(varM.chunks, { type: varType }),
																				varCtx = m_objPlayer.ctx;
																			// a take is levelled to a strong peak and kept as a plain WAV, so even a quiet microphone gives a take you can hear and use
																			decodeBlob(objBlob, varCtx, function (objBuf_a)
																			{
																				var varD = objBuf_a.getChannelData(0),
																					intPk = 0,
																					intI;
																				for (intI = 0; intI < varD.length; intI++)
																				{
																					var varQ = Math.abs(varD[intI]);
																					if (varQ > intPk)
																					{
																						intPk = varQ;
																					}
																				}
																				var varK = intPk > 0.0005 ? 0.9 / intPk : 1,
																					arrOut = new Float32Array(varD.length);
																				for (intI = 0; intI < varD.length; intI++)
																				{
																					arrOut[intI] = varD[intI] * varK;
																				}
																				log('take ' + intTake + ': recorded peak ' + Math.round(intPk * 100) + '%, levelled up to 90%', 'ok');
																				useSample(new File([m_varSynth.wavEncode(arrOut, objBuf_a.sampleRate)], 'mic take ' + intTake + '.wav', { type: 'audio/wav' }), 0, putTake);
																			}, function ()
																			{
																				useSample(new File([objBlob], 'mic take ' + intTake + '.' + strExt, { type: varType }), 0, putTake);
																			});
																			if (varM.auto)
																			{
																				micOff();
																				log('mic off (it was opened for the recording)', 'ok');
																			}
																		}
																	};
																	varM.rec.start();
																}
															}
															else
															{
																if (objA_a.op === 'stop')
																{
																	if (varM.rec && varM.rec.state !== 'inactive')
																	{
																		varM.rec.stop();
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
					}
				}
			}
		}
	}

	// ---- samples: a file becomes base64 of its original bytes (full quality), is decoded once for its length, then goes into the song
	var m_intSampleFor = 0;
	var AUDIO = /\.(wav|mp3|ogg|oga|flac|m4a|aac|opus|webm)$/i;

	function toBase64(varBuf_a)
	{
		var arrU8 = new Uint8Array(varBuf_a),
			arrOut = [],
			intI, intN = arrU8.length,
			intStep = 0x8000;
		for (intI = 0; intI < intN; intI += intStep)
		{
			arrOut.push(String.fromCharCode.apply(null, arrU8.subarray(intI, Math.min(intN, intI + intStep))));
		}
		return btoa(arrOut.join(''));
	}

	function useSample(objFile_a, intId_a, varDone_a)
	{
		var objRd = new FileReader();
		objRd.onload = function ()
		{
			var strB64 = toBase64(objRd.result);
			playerStart();

			if (!m_objPlayer.ctx)
			{
				log('sample: no audio in this browser', 'err');
			}
			else
			{
				m_varSynth.decodeSample(m_objPlayer.ctx, { data: strB64, rev: false }, function (objB_a)
				{
					if (!objB_a)
					{
						log('sample: could not decode ' + objFile_a.name + ' (wav, mp3, ogg and flac work)', 'err');
					}
					else
					{
						var strTok = objFile_a.name.replace(/\s+/g, '_').replace(/;/g, '_'),
							varSnd = intId_a ? m_objEngine.findSound(String(intId_a)) : null;

						if (intId_a && !varSnd)
						{
							log('sample: that sound is gone', 'err');
						}
						else
						{
							var varOkd = submit((intId_a ? 'sample set ' + m_varEngine.soundCode(varSnd) : 'sample add') + ' ' + strTok + ' ' + objB_a.duration.toFixed(3), { data: strB64, file: objFile_a.name });
							if (varOkd && varDone_a)
							{
								varDone_a();
							}
						}
					}
				});
			}
		};
		objRd.readAsArrayBuffer(objFile_a);
	}

	function onSampleChosen(objEvent_a)
	{
		var varInput = objEvent_a.target,
			varFiles = Array.prototype.slice.call(varInput.files);
		varInput.value = '';
		varFiles.forEach(function (varF_a, intI_a)
		{
			useSample(varF_a, intI_a === 0 ? m_intSampleFor : 0);
		});
	}

	function onDragOver(objEvent_a)
	{
		if (objEvent_a.dataTransfer && Array.prototype.indexOf.call(objEvent_a.dataTransfer.types || [], 'Files') >= 0)
		{
			objEvent_a.preventDefault();
			root().classList.add('gsDropping');
		}
	}

	function onDragLeave(objEvent_a)
	{
		if (objEvent_a.target === root() || !root().contains(objEvent_a.relatedTarget))
		{
			root().classList.remove('gsDropping');
		}
	}

	// does a file's name end in .this?
	function fileIs(objF_a, strEnd_a)
	{
		return objF_a.name.toLowerCase().split('.').pop() === strEnd_a;
	}

	function onDrop(objEvent_a)
	{
		root().classList.remove('gsDropping');

		if (objEvent_a.dataTransfer && objEvent_a.dataTransfer.files && objEvent_a.dataTransfer.files.length)
		{
			objEvent_a.preventDefault();
			var arrKits = [];
			Array.prototype.slice.call(objEvent_a.dataTransfer.files).filter(function (objF_a)
			{
				var varKit = fileIs(objF_a, 'kit');
				if (varKit)
				{
					arrKits.push(objF_a);
				}
				return !varKit;
			}).forEach(function (objF_a)
			{
				if (AUDIO.test(objF_a.name) || /^audio\//.test(objF_a.type))
				{
					useSample(objF_a, 0);
				}
				else if (fileIs(objF_a, 'json') || fileIs(objF_a, 'cys'))
				{
					readSong(objF_a, arrKits); // a kit dropped with its song goes in after it
					arrKits = [];
				}
				else
				{
					log('drop: ' + objF_a.name + ' is not audio, a song (.json, .CYS) or a .KIT', 'err');
				}
			});
			arrKits.forEach(function (objF_a)
			{
				readSong(objF_a, []);
			});
		}
	}

	function readSong(objF_a, arrThen_a)
	{
		var objRd = new FileReader(),
			varBytes = fileIs(objF_a, 'cys') || fileIs(objF_a, 'kit');
		objRd.onload = function ()
		{
			try
			{
				submit('import file ' + objF_a.name.replace(/\s+/g, '_').replace(/;/g, '_'), varBytes ? { bytes: new Uint8Array(objRd.result) } : { text: objRd.result });
				arrThen_a.forEach(function (objK_a)
				{
					readSong(objK_a, []);
				});
			}
			catch (objErr)
			{
				log('import: ' + (objErr.message || objErr), 'err');
			}
		};
		if (varBytes)
		{
			objRd.readAsArrayBuffer(objF_a);
		}
		else
		{
			objRd.readAsText(objF_a);
		}
	}

	function onFileChosen(objEvent_a)
	{
		var varInput = objEvent_a.target,
			varF = varInput.files[0];

		if (varF)
		{
			readSong(varF, []);
			varInput.value = '';
		}
	}

	// ---------------------------------------------------------------- drawing
	function fit(objCv_a)
	{
		var intDpr = window.devicePixelRatio || 1,
			intW = Math.max(1, Math.round(objCv_a.clientWidth * intDpr)),
			intH = Math.max(1, Math.round(objCv_a.clientHeight * intDpr));
		if (objCv_a.width !== intW || objCv_a.height !== intH)
		{
			objCv_a.width = intW;
			objCv_a.height = intH;
		}
		var varG = objCv_a.getContext('2d');
		varG.setTransform(intDpr, 0, 0, intDpr, 0, 0);
		return { g: varG, w: objCv_a.clientWidth, h: objCv_a.clientHeight };
	}

	function drawSpec()
	{
		var objC = fit(element(m_strFormID, '.geSpec')),
			varG = objC.g,
			varW = objC.w,
			varH = objC.h,
			intN = varW < 500 ? 32 : (varW < 2000 ? 64 : 128),
			intI;
		varG.fillStyle = '#090c14';
		varG.fillRect(0, 0, varW, varH);
		varG.strokeStyle = '#141b2e';
		varG.lineWidth = 1;
		for (intI = 1; intI < 4; intI++)
		{
			varG.beginPath();
			varG.moveTo(0, Math.round(varH * intI / 4) + 0.5);
			varG.lineTo(varW, Math.round(varH * intI / 4) + 0.5);
			varG.stroke();
		}
		var varBw = varW / intN,
			arrVals = new Float32Array(intN);
		if (m_objPlayer.started && m_objPlayer.analyser)
		{
			m_objPlayer.analyser.getByteFrequencyData(m_objPlayer.data);
			var varNyq = m_objPlayer.ctx.sampleRate / 2,
				intBins = m_objPlayer.data.length;
			for (intI = 0; intI < intN; intI++)
			{
				var varF0 = 30 * Math.pow(16000 / 30, intI / intN),
					varF1 = 30 * Math.pow(16000 / 30, (intI + 1) / intN);
				var intB0 = Math.floor(varF0 / varNyq * intBins),
					intB1 = Math.max(intB0 + 1, Math.ceil(varF1 / varNyq * intBins)),
					intM = 0;
				for (var intB = intB0; intB < intB1 && intB < intBins; intB++)
				{
					if (m_objPlayer.data[intB] > intM)
					{
						intM = m_objPlayer.data[intB];
					}
				}
				arrVals[intI] = intM / 255;
			}
		}
		for (intI = 0; intI < intN; intI++)
		{
			var varV = arrVals[intI],
				intBh = Math.round(varV * (varH - 6));
			varG.fillStyle = 'hsl(' + (190 + intI * 1.7).toFixed(0) + ',85%,' + (45 + varV * 20).toFixed(0) + '%)';
			varG.fillRect(Math.round(intI * varBw) + 1, varH - 3 - intBh, Math.max(1, Math.round(varBw) - 2), intBh);
			m_arrPeaks[intI] = Math.max(varV, m_arrPeaks[intI] - 0.012);
			varG.fillStyle = '#e8f6ff';
			varG.fillRect(Math.round(intI * varBw) + 1, varH - 4 - Math.round(m_arrPeaks[intI] * (varH - 6)), Math.max(1, Math.round(varBw) - 2), 2);
		}
		if (!m_objPlayer.started)
		{
			varG.fillStyle = '#ffd166';
			varG.font = '13px monospace';
			varG.fillText('click or press a key to start the audio', 12, 22);
		}
	}

	var WAVE_VOL = '#ffffff',
		WAVE_PITCH = '#00e5ff';

	function curveFor(arrCache_a, objSnd_a)
	{
		var varC = arrCache_a[objSnd_a.id];
		if (!varC)
		{
			varC = arrCache_a[objSnd_a.id] = m_varEngine.soundCurves(objSnd_a);
		}
		return varC;
	}
	// polyline of [seconds, value] points; x from the hit's step, value mapped to the lane height (map = function(value) -> 0..1, 1 = top)
	function strokeWave(objG_a, arrPts_a, varX_a, varY_a, intH_a, intCw_a, intSdur_a, varMap_a, strColor_a)
	{
		var intI, varPx, varPy, intRun;
		for (intRun = 0; intRun < 2; intRun++)
		{
			objG_a.beginPath();
			for (intI = 0; intI < arrPts_a.length; intI++)
			{
				varPx = varX_a + arrPts_a[intI][0] / intSdur_a * intCw_a;
				varPy = varY_a + intH_a - 1 - varMap_a(arrPts_a[intI][1]) * (intH_a - 2);
				if (intI === 0)
				{
					objG_a.moveTo(varPx, varPy);
				}
				else
				{
					objG_a.lineTo(varPx, varPy);
				}
			}
			if (intRun === 0)
			{
				objG_a.strokeStyle = 'rgba(0,0,0,.75)';
				objG_a.lineWidth = 3.5;
			}
			else
			{
				objG_a.strokeStyle = strColor_a;
				objG_a.lineWidth = 1.5;
			}
			objG_a.stroke();
		}
	}

	function drawWaves(objG_a, objCh_a, varX0_a, intCw_a, varY_a, varH_a, varSdur_a, objCache_a)
	{
		var varSpan = objCh_a.len * intCw_a,
			intP, varCell, varSnd, varId, varC, varHitX, intI, intMaxP, intRange;
		objG_a.save();
		objG_a.beginPath();
		objG_a.rect(varX0_a, varY_a, varSpan, varH_a);
		objG_a.clip();
		objG_a.lineJoin = 'round';
		for (intP = 1; intP <= objCh_a.len; intP++)
		{
			varCell = objCh_a.steps[intP];

			if (varCell !== undefined)
			{
				varId = typeof varCell === 'object' ? varCell.s : varCell;
				varSnd = m_objEngine.findSound(String(varId));

				if (varSnd)
				{
					varC = curveFor(objCache_a, varSnd);
					varHitX = varX0_a + (intP - 1) * intCw_a;
					var intShift;
					for (intShift = 0; intShift < 2; intShift++)
					{ // the second pass draws the part that wraps round to the start of the loop
						var varXx = varHitX - intShift * varSpan;
						strokeWave(objG_a, varC.vol, varXx, varY_a, varH_a, intCw_a, varSdur_a, function (intV_a)
						{
							return intV_a * varSnd.vol;
						}, WAVE_VOL);
						if (varC.pitch)
						{
							intMaxP = 12;
							for (intI = 0; intI < varC.pitch.length; intI++)
							{
								intMaxP = Math.max(intMaxP, Math.abs(varC.pitch[intI][1]));
							}
							intRange = intMaxP; // lane middle = the note itself, top/bottom = +/- the biggest bend (at least an octave)
							strokeWave(objG_a, varC.pitch, varXx, varY_a, varH_a, intCw_a, varSdur_a, function (intV_a)
							{
								return 0.5 + intV_a / (2 * intRange);
							}, WAVE_PITCH);
						}
					}
				}
			}
		}
		objG_a.restore();
	}

	// lanes are laid out for the screen: on a phone a narrow label (just the channel number); on a wide screen several columns of channels side by side
	function laneLayout(intW_a, intH_a, intN_a)
	{
		var varNarrow = intW_a < 700,
			intCols = varNarrow ? 1 : Math.max(1, Math.min(4, Math.floor(intW_a / 900)));
		var intNeed = Math.ceil(intN_a / intCols),
			varLaneH = Math.max(20, Math.min(44, (intH_a - 12) / intNeed));
		var intRows = Math.max(1, Math.floor((intH_a - 12) / varLaneH));
		return { narrow: varNarrow, cols: intCols, laneH: varLaneH, rows: intRows, cap: intRows * intCols, labelW: varNarrow ? 30 : 168 };
	}

	// the note a step plays: its own note, else the sound's note. Drums, noise, sweeps and fixed-Hz sounds have none.
	function cellNote(objCell_a, objSnd_a)
	{
		var strResult;

		if (!objSnd_a || objSnd_a.wave === 'noise' || objSnd_a.wave === 'off' || objSnd_a.sweep)
		{
			strResult = '';
		}
		else
		{
			var varN = (typeof objCell_a === 'object' && objCell_a.n !== undefined) ? objCell_a.n : (objSnd_a.hz ? null : objSnd_a.note);
			strResult = varN === null || varN === undefined ? '' : m_varEngine.midiToNote(varN);
		}

		return strResult;
	}

	function drawNotes(objG_a, objCh_a, varX0_a, intCw_a, varY_a, intH_a, arrCache_a)
	{
		var intP, varCell, varId, varSnd, strT, varFull = intCw_a >= 20;
		objG_a.font = '9px "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace';
		objG_a.textBaseline = 'middle';
		objG_a.lineJoin = 'round';
		for (intP = 1; intP <= objCh_a.len; intP++)
		{
			varCell = objCh_a.steps[intP];

			if (varCell !== undefined)
			{
				varId = typeof varCell === 'object' ? varCell.s : varCell;
				if (!(varId in arrCache_a))
				{
					arrCache_a[varId] = m_objEngine.findSound(String(varId));
				}
				strT = cellNote(varCell, arrCache_a[varId]);

				if (strT)
				{
					if (!varFull)
					{
						strT = strT.replace(/\d+$/, '');
					}
					objG_a.lineWidth = 2.5;
					objG_a.strokeStyle = 'rgba(0,0,0,.8)';
					objG_a.strokeText(strT, varX0_a + (intP - 1) * intCw_a + 2, varY_a + intH_a / 2 + 0.5);
					objG_a.fillStyle = '#ffffff';
					objG_a.fillText(strT, varX0_a + (intP - 1) * intCw_a + 2, varY_a + intH_a / 2 + 0.5);
				}
			}
		}
	}

	function drawLanes()
	{
		var objC = fit(element(m_strFormID, '.geLanes')),
			varG = objC.g,
			varW = objC.w,
			varH = objC.h,
			varSong = m_objEngine.song,
			varChs = varSong.channels;
		varG.fillStyle = '#07090e';
		varG.fillRect(0, 0, varW, varH);
		var objL = laneLayout(varW, varH, varChs.length),
			intCur = playerCurrent(),
			varColW = varW / objL.cols,
			varLaneH = objL.laneH;
		m_varLastLaneH = varLaneH;
		m_intLastLaneCap = objL.cap;
		m_intLaneScroll = Math.max(0, Math.min(Math.max(0, varChs.length - objL.cap), m_intLaneScroll));
		var varSdur = m_objEngine.stepDuration(),
			objCurveCache = {},
			objSndCache = {},
			varAnySolo = varChs.some(function (objCh_a)
			{
				return objCh_a.solo;
			});
		varG.font = (objL.narrow ? 11 : 13) + 'px "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace';
		varG.textBaseline = 'middle';
		for (var intSlot = 0; intSlot < objL.cap && m_intLaneScroll + intSlot < varChs.length; intSlot++)
		{
			var intI = m_intLaneScroll + intSlot,
				intCol = Math.floor(intSlot / objL.rows),
				intRow = intSlot % objL.rows;
			var varOx = intCol * varColW,
				varX0 = varOx + objL.labelW + 10,
				varX1 = varOx + varColW - (intCol === objL.cols - 1 ? 12 : 16),
				varCw = (varX1 - varX0) / 64;
			var varCh = varChs[intI],
				varY = 8 + intRow * varLaneH,
				varChH = varLaneH - 6,
				varSilent = varCh.mute || (varAnySolo && !varCh.solo);
			varG.globalAlpha = varSilent ? 0.35 : 1;
			// label
			var objIds = {},
				strK, arrNames = [];
			if (!objL.narrow)
			{
				for (strK in varCh.steps)
				{
					var varCell = varCh.steps[strK],
						varId = typeof varCell === 'object' ? varCell.s : varCell;
					if (!objIds[varId])
					{
						objIds[varId] = 1;
						var varS = m_objEngine.findSound(String(varId));
						if (varS)
						{
							arrNames.push(varS.name);
						}
					}
				}
			}
			varG.fillStyle = '#7f8fb5';
			varG.fillText(('0' + varCh.id).slice(-2), varOx + 8, varY + varChH / 2);
			if (!objL.narrow)
			{
				varG.fillStyle = varCh.mute ? '#ff4d6d' : '#2a3556';
				varG.fillText('M', varOx + 28, varY + varChH / 2);
				varG.fillStyle = varCh.solo ? '#ffd166' : '#2a3556';
				varG.fillText('S', varOx + 42, varY + varChH / 2);
				varG.fillStyle = varSilent ? '#6f7fa5' : '#dbe6ff';
				if (varCh.chip)
				{
					arrNames.unshift(varCh.chip.toUpperCase());
				}
				var strTxt = arrNames.join('+') + (varCh.len < 64 ? ' /' + varCh.len : '');
				if (strTxt.length > 15)
				{
					strTxt = strTxt.slice(0, 14) + '…';
				}
				varG.fillText(strTxt, varOx + 56, varY + varChH / 2);
			}
			// cells
			var intPos = (intCur >= 0 && (!m_objEngine.liveOn || m_objEngine.playPadNum() === m_objEngine.song.pad)) ? (intCur % varCh.len) + 1 : 0; // in live mode the playhead only shows on the pad that is sounding
			for (var intP = 1; intP <= varCh.len; intP++)
			{
				var varCx = varX0 + (intP - 1) * varCw,
					varCell2 = varCh.steps[intP];
				if (varCell2 === undefined)
				{
					varG.fillStyle = ((intP - 1) % 16 === 0) ? '#252f4a' : (((intP - 1) % varSong.stepsPerBeat === 0) ? '#1b2437' : '#121827');
				}
				else
				{
					var varSid = typeof varCell2 === 'object' ? varCell2.s : varCell2,
						varVel = (typeof varCell2 === 'object' && varCell2.v !== undefined) ? varCell2.v : 0.8;
					varG.fillStyle = color(varSid, Math.round(38 + varVel * 28));
				}
				varG.fillRect(Math.round(varCx) + 0.5, varY, Math.max(1, varCw - 1.5), varChH);
				if (intP === intPos)
				{
					varG.fillStyle = varCell2 === undefined ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.75)';
					varG.fillRect(Math.round(varCx) + 0.5, varY, Math.max(1, varCw - 1.5), varChH);
				}
				if (m_objEngine.isCursor(varCh.id, intP))
				{ // the note-entry cursor
					varG.strokeStyle = '#ffd166';
					varG.lineWidth = 2;
					varG.strokeRect(Math.round(varCx) + 1.5, varY + 1, Math.max(1, varCw - 3.5), varChH - 2);
				}
			}
			// the sound's volume wave (white) and pitch wave (cyan) drawn over each hit, in fixed colours
			drawWaves(varG, varCh, varX0, varCw, varY, varChH, varSdur, objCurveCache);
			// the note in each hit (when the cell is wide enough to read it)
			if (varCw >= 12 && varChH >= 12)
			{
				drawNotes(varG, varCh, varX0, varCw, varY, varChH, objSndCache);
			}
			// the | ... | brackets
			varG.strokeStyle = '#3a4a6a';
			varG.lineWidth = 1;
			var varBx0 = Math.round(varX0) - 3.5,
				varBx1 = Math.round(varX0 + varCh.len * varCw) + 1.5;
			varG.beginPath();
			varG.moveTo(varBx0, varY - 1);
			varG.lineTo(varBx0, varY + varChH + 1);
			varG.moveTo(varBx1, varY - 1);
			varG.lineTo(varBx1, varY + varChH + 1);
			varG.stroke();
			varG.globalAlpha = 1;
		}
		if (varChs.length > objL.cap)
		{
			var varTh = Math.max(16, (varH - 12) * objL.cap / varChs.length),
				varTy = 8 + (varH - 12 - varTh) * (m_intLaneScroll / (varChs.length - objL.cap));
			varG.fillStyle = '#2a3552';
			varG.fillRect(varW - 6, varTy, 4, varTh);
		}
	}

	function micLevel() // 0-1, the loudest recent peak of the microphone after the boost; 0 when the mic is off
	{
		var varResult;
		var varM = m_objPlayer.mic;

		if (!varM)
		{
			m_objEngine.mic.level = 0;
			varResult = 0;
		}
		else
		{
			varM.an.getFloatTimeDomainData(varM.buf);
			var intPk = 0,
				intI;
			for (intI = 0; intI < varM.buf.length; intI++)
			{
				var varA = Math.abs(varM.buf[intI]);
				if (varA > intPk)
				{
					intPk = varA;
				}
			}
			varM.hold = Math.max(intPk, (varM.hold || 0) * 0.92);
			m_objEngine.mic.level = Math.min(1, varM.hold);
			varResult = m_objEngine.mic.level;
		}

		return varResult;
	}
	// live: where the playhead is against the pad being edited, so you know whether it is still ahead
	function liveAhead()
	{
		var strResult;
		var varM = m_objEngine.songMode,
			varS = m_objEngine.song;

		if (!varM || !varM.live || !m_objEngine.playing)
		{
			strResult = 'pad ' + varS.pad + ' (not playing)';
		}
		else
		{
			var varPlay = varM.pos + 1,
				varD = varS.pad - varPlay,
				intSecs = Math.round(varD * 64 * m_objEngine.stepDuration());

			if (varD > 0)
			{
				strResult = 'play ' + varPlay + ' edit ' + varS.pad + ' <b>' + varD + ' ahead ' + intSecs + 's</b>';
			}
			else
			{
				if (varD === 0)
				{
					strResult = 'edit ' + varS.pad + ' <b>PLAYING NOW</b>';
				}
				else
				{
					strResult = 'edit ' + varS.pad + ' <b class="gsLate">PLAYED ' + (-varD) + ' ago</b>';
				}
			}
		}

		return strResult;
	}

	function drawTop()
	{
		var varS = m_objEngine.song,
			varPlayingNow = m_objEngine.playing && m_objPlayer.started;
		var intCur = playerCurrent(),
			intStep = intCur >= 0 ? (intCur % 64) + 1 : 0;
		var strHtml = '<b>CYBORG SYNTH</b><span class="gsOpt">' + esc(varS.name) + '</span><span class="gsTb" data-cmd="load" title="open a song file from your computer">LOAD</span><span class="gsTb" data-cmd="save" title="save the song to a file on your computer">SAVE</span><span class="gsTb" data-cmd="tempo ' + Math.max(30, varS.tempo - 5) + '">-</span><span>' + varS.tempo + ' BPM</span><span class="gsTb" data-cmd="tempo ' + Math.min(300, varS.tempo + 5) + '">+</span><span class="gsTb" data-cmd="' + (m_objEngine.playing ? 'stop' : 'play') + '">' + (m_objEngine.playing ? (m_objPlayer.loading ? '&#9654; loading samples' : '&#9632; stop') : '&#9654; play') + '</span><span class="gsTb gsLiveBtn' + (m_objEngine.liveOn ? ' gsOn' : '') + '" data-cmd="' + (m_objEngine.liveOn ? 'live off' : 'live on') + '" title="live mode: edit while it plays, silently">' + (m_objEngine.liveOn ? '&#9632; LIVE OFF' : '&#9679; LIVE ON') + '</span><span class="gsPad">pad ' + ('0' + varS.pad).slice(-2) + (m_objEngine.liveOn ? ' <b class="gsLiveTag">LIVE</b> ' + liveAhead() : (m_objEngine.songMode ? ' &#9835; song ' + (m_objEngine.songMode.pos + 1) + '/' + varS.seq.length : '')) + '</span><span class="gsOpt">step ' + ('0' + intStep).slice(-2) + '/64</span>' + (m_objEngine.keys.on ? '<span class="gsKeyTag">KEYS ' + esc((m_objEngine.keySound() || { name: '-' }).name) + ' oct ' + m_objEngine.keys.oct + ' ch ' + m_objEngine.keys.ch + ' step ' + m_objEngine.keys.step + '</span>' : '');
		if (m_objEngine.midi.on)
		{
			strHtml += '<span class="gsKeyTag">MIDI ' + m_objEngine.midi.players.all.mode + '</span>';
		}
		if (m_objEngine.mic.on && m_objPlayer.mic)
		{
			var varLv = micLevel(),
				intNb = Math.round(varLv * 10);
			strHtml += '<span class="gsMic" title="microphone level (mic gain ' + m_objEngine.mic.gain + ')">MIC ' + '|||||||||||'.slice(0, intNb) + '<i>' + '|||||||||||'.slice(0, 10 - intNb) + '</i>' + (varLv < 0.02 ? ' no signal' : '') + '</span>';
		}
		else
		{
			m_objEngine.mic.level = 0;
		}
		strHtml += '<span class="gsTb gsRecBtn' + (m_objEngine.mic.rec ? ' gsOn' : '') + '" data-cmd="' + (m_objEngine.mic.rec ? 'mic stop' : 'mic rec') + '">' + (m_objEngine.mic.rec ? '&#9632; STOP VOICE' : '&#9679; RECORD VOICE') + '</span><span class="gsTb" data-cmd="mic play">&#9654; PLAY VOICE</span>';
		if (m_objEngine.rec)
		{
			strHtml += '<span class="gsRec">&#9679; REC ' + varS.script.length + '</span>';
		}
		if (m_objEngine.pending.length || m_objEngine.replayLoop)
		{
			strHtml += '<span class="gsRec">&#8635; replay</span>';
		}
		if (!m_objPlayer.started)
		{
			strHtml += '<span class="gsHint">click or press a key to start audio</span>';
		}
		if (strHtml !== m_strSongLine)
		{
			element(m_strFormID, '.geTop').innerHTML = strHtml;
			m_strSongLine = strHtml;
		}
	}

	function drawList()
	{
		if (m_varListRev !== m_objEngine.rev)
		{
			m_varListRev = m_objEngine.rev;
			var varUl = element(m_strFormID, '.geSnds'),
				strHtml = '';
			m_varEngine.sortedSounds(m_objEngine.song.sounds).forEach(function (objS_a)
			{
				strHtml += '<li data-id="' + objS_a.id + '"' + (objS_a.id === m_objEngine.keys.sound ? ' class="gsCur"' : '') + '><span class="gsChip" style="background:' + color(objS_a.id) + '"></span><span class="gsNo">' + m_varEngine.soundCode(objS_a) + '</span><span>' + esc(objS_a.name) + '</span><small>' + objS_a.wave + '</small><span class="gsDel gbDel" title="remove ' + esc(objS_a.name) + '">x</span></li>';
			});
			if (!m_objEngine.song.sounds.length)
			{
				strHtml = '<li class="gsEmpty">no sounds yet<br>snd kick</li>';
			}
			varUl.innerHTML = strHtml;
		}
	}
	// the 64 pads: each is a whole set of channels; the selected one is what plays and what you edit
	var m_strPadKey = '',
		m_arrPadEls = [],
		m_varTlEl = null,
		m_varRowEl = null,
		m_strTlKey = '',
		m_intTlPos = -2,
		m_intTlSel = -1;

	function buildPads()
	{
		var varBox = element(m_strFormID, '.gePads'),
			intI;
		for (intI = 1; intI <= 64; intI++)
		{
			addPadEl(varBox, intI);
		}
		m_varTlEl = document.createElement('div');
		m_varTlEl.className = 'gsTl';
		m_varRowEl = document.createElement('div');
		m_varRowEl.className = 'gsProw';
		m_varTlEl.appendChild(m_varRowEl);
		varBox.appendChild(m_varTlEl);
		m_varTlEl.addEventListener('scroll', function ()
		{
			m_strTlKey = '';
			drawTl();
		});
	}

	function addPadEl(objBox_a, intI_a)
	{
		var varEl = document.createElement('div');
		varEl.className = 'gsPad';
		varEl.setAttribute('data-n', intI_a);
		varEl.textContent = ('0' + intI_a).slice(-2);
		objBox_a.insertBefore(varEl, m_varTlEl || null);
		m_arrPadEls.push(varEl);
	}
	// not live: the pad buttons (64 to start, one more for every add, queue or dup)
	function drawPads()
	{
		var varS = m_objEngine.song,
			intPos = m_objEngine.songMode ? m_objEngine.songMode.pos : -1;
		var strKey = m_objEngine.rev + '|' + varS.pad + '|' + intPos + '|' + varS.padCount;

		if (strKey !== m_strPadKey)
		{
			m_strPadKey = strKey;
			var objInSeq = {},
				intI, varBox = element(m_strFormID, '.gePads');
			while (m_arrPadEls.length < varS.padCount)
			{
				addPadEl(varBox, m_arrPadEls.length + 1);
			}
			varS.seq.forEach(function (objEvent_a)
			{
				objInSeq[objEvent_a.pad] = 1;
			});
			var intPlaying = (intPos >= 0 && varS.seq[intPos]) ? varS.seq[intPos].pad : 0;
			for (intI = 1; intI <= m_arrPadEls.length; intI++)
			{
				var varP = varS.pads[intI - 1],
					strCls = 'gsPad';

				if (intI > varS.padCount)
				{
					m_arrPadEls[intI - 1].style.display = 'none';
				}
				else
				{
					m_arrPadEls[intI - 1].style.display = '';
					if (m_varEngine.padUsed(varP))
					{
						strCls += ' gsUsed';
					}
					if (objInSeq[intI])
					{
						strCls += ' gsInSeq';
					}
					if (intI === varS.pad)
					{
						strCls += ' gsSel';
					}
					if (intI === intPlaying)
					{
						strCls += ' gsPlay';
					}
					m_arrPadEls[intI - 1].className = strCls;
					m_arrPadEls[intI - 1].title = 'pad ' + intI + (varP && varP.name ? ' - ' + varP.name : '');
				}
			}
		}
	}
	// live mode: ONE row of pads you scroll left and right (thousands of them: only the ones on screen are drawn). Green is playing now, dim ones have played, the rest are ahead of the playhead
	function drawTl()
	{
		var varS = m_objEngine.song,
			varLive = !!m_objEngine.liveOn,
			intPos = m_objEngine.songMode && m_objEngine.songMode.live ? m_objEngine.songMode.pos : -1;
		root().classList.toggle('gsLive', varLive);
		root().classList.toggle('gsKeysOn', !!m_objEngine.keys.on);

		if (varLive)
		{
			var varStep = (parseFloat(getComputedStyle(root()).getPropertyValue('--pad')) || 34) + 3;
			m_varRowEl.style.width = (varS.padCount * varStep) + 'px';
			if (intPos !== m_intTlPos || varS.pad !== m_intTlSel)
			{ // follow the playhead when it moves on, and the pad you are editing when it changes (so you can still scroll away and look around)
				var intTarget = intPos !== m_intTlPos ? intPos : varS.pad - 1;
				m_intTlPos = intPos;
				m_intTlSel = varS.pad;
				var varX = intTarget * varStep;
				if (varX < m_varTlEl.scrollLeft || varX > m_varTlEl.scrollLeft + m_varTlEl.clientWidth - varStep * 2)
				{
					m_varTlEl.scrollLeft = Math.max(0, varX - m_varTlEl.clientWidth / 3);
				}
			}
			var strKey = m_objEngine.rev + '|' + varS.pad + '|' + intPos + '|' + varS.padCount + '|' + m_varTlEl.scrollLeft + '|' + m_varTlEl.clientWidth;

			if (strKey !== m_strTlKey)
			{
				m_strTlKey = strKey;
				var intFirst = Math.max(0, Math.floor(m_varTlEl.scrollLeft / varStep) - 2),
					intLast = Math.min(varS.padCount - 1, Math.ceil((m_varTlEl.scrollLeft + m_varTlEl.clientWidth) / varStep) + 2),
					strHtml = '',
					intI, strCls, varP;
				for (intI = intFirst; intI <= intLast; intI++)
				{
					varP = varS.pads[intI];
					strCls = 'gsPb' + (intI < intPos ? ' gsPast' : '') + (intI === intPos ? ' gsNow' : '') + (intI === varS.pad - 1 ? ' gsSel' : '') + (m_varEngine.padUsed(varP) ? ' gsUsed' : '');
					strHtml += '<div class="' + strCls + '" data-n="' + (intI + 1) + '" style="left:' + (intI * varStep) + 'px" title="pad ' + (intI + 1) + (varP && varP.name ? ' - ' + esc(varP.name) : '') + '">' + (intI + 1 > 99 ? '<small>' + (intI + 1) + '</small>' : ('0' + (intI + 1)).slice(-2)) + '</div>';
				}
				m_varRowEl.innerHTML = strHtml;
			}
		}
	}

	function onPadClick(objEvent_a)
	{
		var varEl = objEvent_a.target;
		while (varEl && varEl !== m_varTlEl && !(varEl.getAttribute && varEl.getAttribute('data-n')))
		{
			varEl = varEl.parentNode;
		}
		if (varEl && varEl.getAttribute && varEl.getAttribute('data-n'))
		{
			submit('pad ' + varEl.getAttribute('data-n'));
		}
	}

	// a click on the lanes: the channel number / name sets the keys channel, a step sets channel and step (it sends the command line, and turns keys on)
	function onLaneClick(varEvent_a)
	{
		var varH = laneAt(varEvent_a);

		if (varH)
		{
			if (varH.mute)
			{
				submit((varH.ch.mute ? 'unmute ' : 'mute ') + varH.ch.id);
			}
			else
			{
				if (varH.solo)
				{
					submit((varH.ch.solo ? 'unsolo ' : 'solo ') + varH.ch.id);
				}
				else
				{
					if (!m_objEngine.keys.on)
					{
						submit('keys on');
					}
					submit(varH.p ? 'keys ch ' + varH.ch.id + ' ' + varH.p : 'keys ch ' + varH.ch.id);
				}
			}
		}
	}

	// the COMMANDS panel: every command is a button. A command that needs nothing more runs; one that needs a value goes into the command line, ready for you to finish and press Enter
	// grouped buttons: [label, command]. A command with {s} acts on the sound chosen for keys (click a sound in the list first)
	var GROUPS = [
		['playback', [['play', 'play'], ['stop', 'stop'], ['rewind', 'rewind'], ['song play', 'song play'], ['song stop', 'song stop'], ['live on', 'live on'], ['live off', 'live off'], ['volume 50%', 'vol master 0.5'], ['volume 80%', 'vol master 0.8'], ['volume 100%', 'vol master 1']]],
		['editing (pads in the song)', [['append', 'append'], ['dup', 'dup'], ['dup+1', 'dup+1'], ['dup+2', 'dup+2'], ['dup+3', 'dup+3'], ['dup+4', 'dup+4'], ['remove', 'remove'], ['reverse', 'reverse'], ['mute all', 'mute all'], ['unmute all', 'unmute all'], ['unsolo all', 'unsolo all'], ['keys on', 'keys on'], ['keys off', 'keys off']]],
		['live editing', [['live on', 'live on'], ['live off', 'live off'], ['add', 'add'], ['queue', 'queue'], ['next', 'next'], ['ahead 4', 'ahead 4'], ['ahead 10', 'ahead 10'], ['requeue', 'requeue'], ['append', 'append'], ['dup', 'dup'], ['dup+1', 'dup+1'], ['dup+2', 'dup+2'], ['dup+3', 'dup+3'], ['dup+4', 'dup+4'], ['remove', 'remove'], ['reverse', 'reverse']]],
		['midi', [['midi on', 'midi on'], ['midi off', 'midi off'], ['jam', 'midi jam'], ['step', 'midi step'], ['rec', 'midi rec'], ['devices', 'midi']]],
		['microphone / recording', [['test', 'mic test'], ['replay test', 'mic replay'], ['record', 'mic rec'], ['stop', 'mic stop'], ['play voice', 'mic play'], ['mic on', 'mic on'], ['mic off', 'mic off'], ['gain 2', 'mic gain 2'], ['gain 4', 'mic gain 4'], ['gain 6', 'mic gain 6'], ['gain 8', 'mic gain 8'], ['monitor 0', 'mic monitor 0'], ['monitor 1', 'mic monitor 1'], ['monitor 3', 'mic monitor 3'], ['pan 1', 'mic pan 1'], ['pan 2', 'mic pan 2'], ['pan 3', 'mic pan 3'], ['pan 4', 'mic pan 4'], ['pan 5', 'mic pan 5'], ['status', 'mic status'], ['devices', 'mic devices']]],
		['effects (on the selected sound)', [['vocoder: live mic', 'set {s} voc mic'], ['vocoder 24 bands', 'set {s} bands 24'], ['vocoder hiss 0', 'set {s} hiss 0'], ['vocoder off', 'set {s} voc off'], ['low-pass 1200', 'set {s} cut 1200'], ['low-pass 400', 'set {s} cut 400'], ['high-pass 300', 'set {s} hp 300'], ['filters off', 'set {s} cut 0 hp 0'], ['vibrato', 'set {s} vib 6 30'], ['vibrato off', 'set {s} vib off'], ['arpeggio', 'set {s} arp 0,4,7'], ['arpeggio off', 'set {s} arp off'], ['sample reversed', 'set {s} rev on'], ['sample forward', 'set {s} rev off']]],
		['envelopes (on the selected sound)', [['volume 100%', 'set {s} vol 1'], ['volume 70%', 'set {s} vol 0.7'], ['volume 40%', 'set {s} vol 0.4'], ['balance 1 left', 'set {s} pan 1'], ['balance 2', 'set {s} pan 2'], ['balance 3 centre', 'set {s} pan 3'], ['balance 4', 'set {s} pan 4'], ['balance 5 right', 'set {s} pan 5'], ['balance off', 'set {s} pan off'], ['short pluck', 'set {s} adsr .005,.15,0,.1'], ['organ', 'set {s} adsr .02,.05,.9,.1'], ['pad swell', 'set {s} adsr .6,.4,.7,.8'], ['volume curve off', 'set {s} vwave off'], ['pitch drop', 'set {s} sweep 400>60'], ['pitch curve off', 'set {s} pwave off']]],
		['song and files', [['save', 'save'], ['load', 'load'], ['wav', 'wav'], ['sounds', 'sounds'], ['presets', 'presets'], ['library', 'lib ls'], ['record commands', 'rec'], ['stop recording commands', 'rec stop'], ['status', 'status'], ['help', 'help'], ['demo', 'demo'], ['new song', 'new']]]
	];

	function buildCmds()
	{
		var strHtml = '';
		GROUPS.forEach(function (arrG_a)
		{
			strHtml += '<div class="gsGrp">' + esc(arrG_a[0]) + '</div>';
			arrG_a[1].forEach(function (arrQ_a)
			{
				strHtml += '<button type="button" class="gsCb" data-cmd="' + esc(arrQ_a[1]) + '" title="' + esc(arrQ_a[1]) + '">' + esc(arrQ_a[0]) + '</button>';
			});
		});
		strHtml += '<div class="gsGrp">all commands (fills the command line)</div>';
		m_varEngine.commandList().forEach(function (objC_a)
		{
			var strRest = objC_a.usage.slice(objC_a.name.length).replace(/\[[^\]]*\]/g, '').trim(),
				varBare = objC_a.usage.indexOf(objC_a.name) === 0 && !/[<|]/.test(strRest) && strRest === '';
			strHtml += '<button type="button" class="gsCb' + (varBare ? '' : ' gsArg') + '" ' + (varBare ? 'data-cmd="' : 'data-ins="') + esc(objC_a.name) + '" title="' + esc(objC_a.usage + ' - ' + objC_a.help) + '">' + esc(objC_a.name) + '</button>';
		});
		element(m_strFormID, '.geCmds').innerHTML = strHtml;
	}

	function onCmdClick(objEvent_a)
	{
		var varDone = false;
		var varB = objEvent_a.target;
		while (varB && !(varB.getAttribute && (varB.getAttribute('data-cmd') || varB.getAttribute('data-ins'))))
		{
			varB = varB.parentNode;
			if (varB === root())
			{
				varDone = true;
				break;
			}
		}

		if (!varDone)
		{
			if (varB && varB.getAttribute)
			{
				objEvent_a.stopPropagation();
				playerStart();
				if (varB.getAttribute('data-cmd'))
				{
					var strLine = varB.getAttribute('data-cmd');
					if (strLine.indexOf('{s}') >= 0)
					{
						var varKs = m_objEngine.keySound();
						if (!varKs)
						{
							log('click a sound in the SOUNDS list first (or make one: snd kick)', 'err');
							varDone = true;
						}

						if (!varDone)
						{
							strLine = strLine.replace(/\{s\}/g, m_varEngine.soundCode(varKs));
						}
					}

					if (!varDone)
					{
						submit(strLine);
					}
				}
				else
				{
					m_varInp.value = varB.getAttribute('data-ins') + ' ';
					m_varInp.focus();
				}
			}
		}
	}

	function onSoundDbl(objEvent_a) // double-click a sound: its  set  line goes into the command line
	{
		var varLi = objEvent_a.target;
		while (varLi && varLi.tagName !== 'LI')
		{
			varLi = varLi.parentNode;
		}

		if (varLi && varLi.getAttribute('data-id'))
		{
			var varS = m_objEngine.findSound(varLi.getAttribute('data-id'));
			if (varS)
			{
				m_varInp.value = 'set ' + m_varEngine.soundCode(varS) + ' ';
				m_varInp.focus();
			}
		}
	}

	function laneAt(objEvent_a) // which channel, step and label part a pointer is over on the lanes
	{
		var varResult;
		var varCv = element(m_strFormID, '.geLanes'),
			varR = varCv.getBoundingClientRect(),
			varX = objEvent_a.clientX - varR.left,
			varY = objEvent_a.clientY - varR.top;
		var varChs = m_objEngine.song.channels,
			objL = laneLayout(varR.width, varR.height, varChs.length),
			varColW = varR.width / objL.cols;
		var intCol = Math.min(objL.cols - 1, Math.floor(varX / varColW)),
			intRow = Math.floor((varY - 8) / objL.laneH),
			intSlot = intCol * objL.rows + intRow,
			intI = m_intLaneScroll + intSlot;

		if (intRow < 0 || intRow >= objL.rows || intSlot >= objL.cap || intI >= varChs.length)
		{
			varResult = null;
		}
		else
		{
			var varOx = intCol * varColW,
				varX0 = varOx + objL.labelW + 10,
				varX1 = varOx + varColW - (intCol === objL.cols - 1 ? 12 : 16),
				varCw = (varX1 - varX0) / 64,
				varCh = varChs[intI],
				intP = Math.floor((varX - varX0) / varCw) + 1;
			varResult = { ch: varCh, p: (varX >= varX0 && intP >= 1 && intP <= varCh.len) ? intP : 0, mute: !objL.narrow && varX >= varOx + 26 && varX < varOx + 40, solo: !objL.narrow && varX >= varOx + 40 && varX < varOx + 54 };
		}

		return varResult;
	}

	function onLaneDbl(varEvent_a) // double-click a step: put the keys instrument there, or clear it if it already holds a note
	{
		var varH = laneAt(varEvent_a);

		if (varH && varH.p)
		{
			var varSnd = m_objEngine.keySound();

			if (!varSnd && varH.ch.steps[varH.p] === undefined)
			{
				log('make a sound first: snd kick', 'err');
			}
			else
			{
				submit(varH.ch.steps[varH.p] === undefined ? 'ch ' + varH.ch.id + ' ' + m_varEngine.soundCode(varSnd) + ' at ' + varH.p : 'del ' + varH.ch.id + ' ' + varH.p);
			}
		}
	}

	function onSoundClick(objEvent_a)
	{
		var varLi = objEvent_a.target,
			varDel = objEvent_a.target.classList.contains('gbDel');
		while (varLi && varLi.tagName !== 'LI')
		{
			varLi = varLi.parentNode;
		}

		if (varLi && varLi.getAttribute('data-id'))
		{
			if (varDel)
			{
				submit('rm ' + varLi.getAttribute('data-id'));
				objEvent_a.stopPropagation();
			} // the x removes the sound, its steps and its sample
			else
			{
				submit('keys sound ' + varLi.getAttribute('data-id') + '; hit ' + varLi.getAttribute('data-id'));
			} // a click plays the sound and makes it the instrument for keys
		}
	}

	function frame()
	{
		sizeClass();
		drawTop();
		drawSpec();
		drawLanes();
		drawList();
		drawPads();
		drawTl();
		element(m_strFormID, '.gePrompt').textContent = m_objEngine.user + '>';
		requestAnimationFrame(frame);
	}

	// the song lives in memory only. save writes a file, load opens one. This just keeps decoded samples ready for playback and remembers whether the song has changed since the last save
	function prepareTick()
	{
		if (m_objEngine.rev !== m_varAutosaveRev)
		{
			m_varAutosaveRev = m_objEngine.rev;
			if (m_objPlayer.ctx)
			{
				m_varSynth.prepare(m_objPlayer.ctx, m_objEngine.song);
			}
		}
	}

	function dirty()
	{
		return m_objEngine.rev !== m_varCleanRev && (m_objEngine.song.sounds.length || m_objEngine.song.pads.some(function (varP_a)
		{
			return m_varEngine.padUsed(varP_a);
		}));
	}

	// ---------------------------------------------------------------- public
	this.engine = m_objEngine;
	this.player = m_objPlayer; // state only: started, ctx, analyser, data, ...
	this.Synth = m_varSynth;
	this.Engine = m_varEngine;
	this.log = log;
	this.submit = submit;
	this.submitBlock = submitBlock;
	this.current = playerCurrent;

	// the screen is built inside the host element, with classes only (no ids), so copies never clash
	var MARKUP = '<div class="gsTop geTop"></div>' +
		'<div class="gsView"><canvas class="gsSpec geSpec"></canvas><canvas class="gsLanes geLanes"></canvas><div class="gsPage gePage" hidden><pre></pre></div></div>' +
		'<div class="gsPads gePads"></div>' +
		'<div class="gsSide"><h3>SOUNDS</h3><ol class="gsSnds geSnds"></ol><h3>COMMANDS</h3><div class="gsCmds geCmds"></div></div>' +
		'<div class="gsCon geCon"><div class="gsLog geLog"></div><div class="gsInRow"><span class="gsPrompt gePrompt">me&gt;</span><input class="gsIn geIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div></div>' +
		'<input type="file" class="geFile" accept=".json,.cys,.kit,application/json" hidden>' +
		'<input type="file" class="geSfile" accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a" multiple hidden>' +
		'<button class="gsBtnKeys geBtnKeys" type="button" title="type notes: 1-9 octave, a-g notes (shift = sharp), space rest, esc leaves">KEYS</button>' +
		'<button class="gsBtnSnd geBtnSnd" type="button">SOUNDS</button>';

	// phone / wide / ultra come from the width of this copy's own box (not the window), so a small window on a big screen lays out small
	function sizeClass()
	{
		var varW = root().clientWidth,
			strC = varW < 700 ? 'gsPhone' : (varW >= 3600 ? 'gsUltra' : (varW >= 2400 ? 'gsWide' : ''));
		if (strC !== m_varSizeNow)
		{
			var varCl = root().classList;
			varCl.remove('gsPhone');
			varCl.remove('gsWide');
			varCl.remove('gsUltra');
			if (strC)
			{
				varCl.add(strC);
			}
			m_varSizeNow = strC;
		}
	}

	this.start = function ()
	{
		element('body', m_strFormID).classList.add('gsJsmm');
		element('body', m_strFormID).innerHTML = MARKUP;
		m_objEngine.onAction = onAction;
		m_objEngine.heard = playerHeard;
		m_objEngine.onRun = function (varLine_a, objR_a)
		{
			log(m_objEngine.user + '> ' + varLine_a, 'cmd');
			objR_a.out.forEach(function (varL_a)
			{
				log(varL_a, objR_a.ok ? 'ok' : 'err');
			});
		}; // a command the keyboard sent shows in the console like a typed one
		m_objEngine.onLog = function (varM_a)
		{
			log(varM_a, 'err');
		};
		m_varInp = element(m_strFormID, '.geIn');
		m_varInp.focus();
		element(m_strFormID, '.geLog').addEventListener('wheel', onWheel, { passive: false });
		element(m_strFormID, '.geLanes').addEventListener('click', onLaneClick);
		element(m_strFormID, '.geLanes').addEventListener('dblclick', onLaneDbl);
		element(m_strFormID, '.geSnds').addEventListener('dblclick', onSoundDbl);
		element(m_strFormID, '.geCmds').addEventListener('click', onCmdClick);
		element(m_strFormID, '.geTop').addEventListener('click', onCmdClick);
		buildCmds();
		element(m_strFormID, '.geLanes').addEventListener('wheel', onLanesWheel, { passive: false });
		element(m_strFormID, '.geLanes').addEventListener('touchstart', onLanesTouchStart, { passive: true });
		element(m_strFormID, '.geLanes').addEventListener('touchmove', onLanesTouchMove, { passive: false });
		m_varInp.addEventListener('keydown', onKeyDown);
		root().addEventListener('keydown', onKeysDown, true);
		element(m_strFormID, '.geBtnKeys').addEventListener('click', function (objEvent_a)
		{
			objEvent_a.stopPropagation();
			playerStart();
			submit(m_objEngine.keys.on ? 'keys off' : 'keys on');
		});
		m_varInp.addEventListener('paste', onPaste);
		root().addEventListener('pointerdown', function ()
		{
			playerStart();
		});
		root().addEventListener('keydown', function ()
		{
			playerStart();
		});
		root().addEventListener('click', function (objEvent_a)
		{
			var varT = objEvent_a.target,
				varOnPad = !!(varT && varT.getAttribute && varT.getAttribute('data-n'));
			if (window.getSelection().toString() === '' && !varOnPad && !(root().classList.contains('gsPhone') && !element(m_strFormID, '.geCon').contains(varT)))
			{
				m_varInp.focus();
			} // on a phone only the console brings up the keyboard
		});
		element(m_strFormID, '.gePage').addEventListener('click', hidePage);
		element(m_strFormID, '.geFile').addEventListener('change', onFileChosen);
		element(m_strFormID, '.geSfile').addEventListener('change', onSampleChosen);
		root().addEventListener('dragover', onDragOver);
		root().addEventListener('dragleave', onDragLeave);
		root().addEventListener('drop', onDrop);
		element(m_strFormID, '.geSnds').addEventListener('click', onSoundClick);
		buildPads();
		element(m_strFormID, '.gePads').addEventListener('click', onPadClick);
		element(m_strFormID, '.geBtnSnd').addEventListener('click', function (objEvent_a)
		{
			root().classList.toggle('gsShowSide');
			objEvent_a.stopPropagation();
		});
		requestAnimationFrame(frame);
		setInterval(prepareTick, 1500);
		window.addEventListener('beforeunload', function (objEvent_a)
		{
			var strResult;

			if (dirty())
			{
				objEvent_a.preventDefault();
				objEvent_a.returnValue = '';
				strResult = '';
			}

			return strResult;
		}); // the song is only in memory: warn before the page goes
		log('Cyborg Synthesizer  -  help lists the commands, demo loads a song, Tab completes, Up/Down is history, drop audio files on the screen', 'info');
		loadStore(function ()
		{
			try
			{
				m_varHist = JSON.parse(m_objStorage.get('jsmm.' + m_strFormID.substring(1) + '.hist') || '[]');
				m_intHistIdx = m_varHist.length;
			}
			catch (objE2)
			{
				m_varHist = [];
			}
			m_varAutosaveRev = m_objEngine.rev;
			m_varCleanRev = m_objEngine.rev;
			{
				log('try:  demo      or      snd kick ; ch 1 kick every 4', 'ok');
			}
		});
	};
}
