document.addEventListener("DOMContentLoaded", function() {

  // ─── Audio Context ───────────────────────────────────────────
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  const globalGain = audioCtx.createGain();
  globalGain.gain.setValueAtTime(0.5, audioCtx.currentTime);
  globalGain.connect(audioCtx.destination);

  // ─── Frequency Map ───────────────────────────────────────────
  const keyboardFrequencyMap = {
    '90': { freq: 261.625, note: 'C4',  label: 'Z', black: false },
    '83': { freq: 277.182, note: 'C#4', label: 'S', black: true  },
    '88': { freq: 293.664, note: 'D4',  label: 'X', black: false },
    '68': { freq: 311.126, note: 'D#4', label: 'D', black: true  },
    '67': { freq: 329.627, note: 'E4',  label: 'C', black: false },
    '86': { freq: 349.228, note: 'F4',  label: 'V', black: false },
    '71': { freq: 369.994, note: 'F#4', label: 'G', black: true  },
    '66': { freq: 391.995, note: 'G4',  label: 'B', black: false },
    '72': { freq: 415.304, note: 'G#4', label: 'H', black: true  },
    '78': { freq: 440.000, note: 'A4',  label: 'N', black: false },
    '74': { freq: 466.163, note: 'A#4', label: 'J', black: true  },
    '77': { freq: 493.883, note: 'B4',  label: 'M', black: false },
    '81': { freq: 523.251, note: 'C5',  label: 'Q', black: false },
    '50': { freq: 554.365, note: 'C#5', label: '2', black: true  },
    '87': { freq: 587.329, note: 'D5',  label: 'W', black: false },
    '51': { freq: 622.253, note: 'D#5', label: '3', black: true  },
    '69': { freq: 659.255, note: 'E5',  label: 'E', black: false },
    '82': { freq: 698.456, note: 'F5',  label: 'R', black: false },
    '53': { freq: 739.988, note: 'F#5', label: '5', black: true  },
    '84': { freq: 783.990, note: 'G5',  label: 'T', black: false },
    '54': { freq: 830.609, note: 'G#5', label: '6', black: true  },
    '89': { freq: 880.000, note: 'A5',  label: 'Y', black: false },
    '55': { freq: 932.327, note: 'A#5', label: '7', black: true  },
    '85': { freq: 987.766, note: 'B5',  label: 'U', black: false },
  };

  // ─── State ───────────────────────────────────────────────────
  let waveform   = 'sine';
  let synthMode  = 'additive';
  let lfoWave    = 'sine';
  let activeOscillators = {};

  // ─── LFO (global, always running) ────────────────────────────
  const lfoOsc   = audioCtx.createOscillator();
  const lfoGainNode = audioCtx.createGain();
  lfoOsc.type      = 'sine';
  lfoOsc.frequency.value = 4;
  lfoGainNode.gain.value = 0; // depth starts at 0
  lfoOsc.connect(lfoGainNode);
  lfoOsc.start();

  // ─── Build Keyboard UI ───────────────────────────────────────
  const keysWrapper = document.getElementById('keysWrapper');

  // Must be in musical order for the keyboard layout to render correctly
  const keyOrder = [
    '90','83','88','68','67','86','71','66','72','78','74','77',
    '81','50','87','51','69','82','53','84','54','89','55','85'
  ];

  // Render white keys as the base layer, then absolutely position black keys on top
  // We use a relative-positioned wrapper per white key to anchor its black key
  const whiteKeys = keyOrder.filter(c => !keyboardFrequencyMap[c].black);
  const blackKeys = keyOrder.filter(c =>  keyboardFrequencyMap[c].black);

  // Build a map: for each black key, which white key index sits to its left?
  // Piano layout: black key sits between white key N and N+1, overlapping the right side of N
  // White key indices (0-based): C=0 C#->after0, D=1 D#->after1, E=2, F=3 F#->after3, G=4 G#->after4, A=5 A#->after5, B=6
  // Then repeat for octave 2: C=7, C#->after7 ...
  const blackAfterWhite = {
    '83': 0,  // C#4 after C4
    '68': 1,  // D#4 after D4
    '71': 3,  // F#4 after F4
    '72': 4,  // G#4 after G4
    '74': 5,  // A#4 after A4
    '50': 7,  // C#5 after C5
    '51': 8,  // D#5 after D5
    '53': 10, // F#5 after F5
    '54': 11, // G#5 after G5
    '55': 12, // A#5 after A5
  };

  const KEY_W = 38;   // white key width px
  const KEY_GAP = 2;  // gap between white keys

  keysWrapper.style.position = 'relative';

  // Render white keys
  whiteKeys.forEach((code, i) => {
    const info = keyboardFrequencyMap[code];
    const el = document.createElement('div');
    el.className = 'key';
    el.id = 'key-' + code;
    el.innerHTML = `<span class="key-note">${info.note}</span><span class="key-shortcut">${info.label}</span>`;
    el.addEventListener('mousedown', () => triggerKey(code));
    el.addEventListener('mouseup',   () => releaseKey(code));
    el.addEventListener('mouseleave', () => { if (activeOscillators[code]) releaseKey(code); });
    keysWrapper.appendChild(el);
  });

  // Set wrapper height to white key height so black keys can overflow visually
  keysWrapper.style.height = '115px';

  // Render black keys absolutely positioned over the white keys
  blackKeys.forEach(code => {
    const info = keyboardFrequencyMap[code];
    const whiteIndex = blackAfterWhite[code];
    // Position: right edge of white key [whiteIndex], minus half the black key width
    const leftPos = (whiteIndex + 1) * (KEY_W + KEY_GAP) - 13;

    const el = document.createElement('div');
    el.className = 'key black-key';
    el.id = 'key-' + code;
    el.style.position = 'absolute';
    el.style.left = leftPos + 'px';
    el.style.top = '0';
    el.innerHTML = `<span class="key-note">${info.note}</span><span class="key-shortcut">${info.label}</span>`;
    el.addEventListener('mousedown', () => triggerKey(code));
    el.addEventListener('mouseup',   () => releaseKey(code));
    el.addEventListener('mouseleave', () => { if (activeOscillators[code]) releaseKey(code); });
    keysWrapper.appendChild(el);
  });

  // ─── Param getters ───────────────────────────────────────────
  const P = {
    attack:        () => parseFloat(document.getElementById('attack').value),
    decay:         () => parseFloat(document.getElementById('decay').value),
    sustain:       () => parseFloat(document.getElementById('sustain').value),
    release:       () => parseFloat(document.getElementById('release').value),
    numPartials:   () => parseInt(document.getElementById('numPartials').value),
    partialRolloff:() => parseFloat(document.getElementById('partialRolloff').value),
    amModFreq:     () => parseFloat(document.getElementById('amModFreq').value),
    amModDepth:    () => parseFloat(document.getElementById('amModDepth').value),
    fmModRatio:    () => parseFloat(document.getElementById('fmModRatio').value),
    fmModIndex:    () => parseFloat(document.getElementById('fmModIndex').value),
    lfoRate:       () => parseFloat(document.getElementById('lfoRate').value),
    lfoDepth:      () => parseFloat(document.getElementById('lfoDepth').value),
    lfoDest:       () => document.getElementById('lfoDestination').value,
  };

  // ─── Waveform buttons ─────────────────────────────────────────
  function setWaveform(w, activeBtn) {
    waveform = w;
    document.querySelectorAll('#sineButton, #sawtoothButton').forEach(b => b.classList.remove('active'));
    activeBtn.classList.add('active');
  }
  document.getElementById('sineButton').addEventListener('click', function() { setWaveform('sine', this); });
  document.getElementById('sawtoothButton').addEventListener('click', function() { setWaveform('sawtooth', this); });

  // ─── Synth mode buttons ───────────────────────────────────────
  function setSynthMode(mode, activeBtn) {
    synthMode = mode;
    ['additive','am','fm'].forEach(m => {
      document.getElementById(m+'Controls').style.display = 'none';
    });
    document.getElementById(mode+'Controls').style.display = 'block';
    document.querySelectorAll('#additiveButton, #amButton, #fmButton').forEach(b => b.classList.remove('active'));
    activeBtn.classList.add('active');
  }
  document.getElementById('additiveButton').addEventListener('click', function() { setSynthMode('additive', this); });
  document.getElementById('amButton').addEventListener('click', function() { setSynthMode('am', this); });
  document.getElementById('fmButton').addEventListener('click', function() { setSynthMode('fm', this); });

  // ─── LFO waveform buttons ─────────────────────────────────────
  function setLfoWave(w, btn) {
    lfoWave = w;
    lfoOsc.type = w;
    document.querySelectorAll('#lfoSineBtn,#lfoSquareBtn,#lfoTriBtn').forEach(b => b.classList.remove('active','green'));
    btn.classList.add('active','green');
  }
  document.getElementById('lfoSineBtn').addEventListener('click', function() { setLfoWave('sine', this); });
  document.getElementById('lfoSquareBtn').addEventListener('click', function() { setLfoWave('square', this); });
  document.getElementById('lfoTriBtn').addEventListener('click', function() { setLfoWave('triangle', this); });

  // ─── Slider display + live updates ───────────────────────────
  function bindSlider(id, valId, fmt, onChange) {
    const el  = document.getElementById(id);
    const out = document.getElementById(valId);
    const update = () => {
      out.textContent = fmt(parseFloat(el.value));
      if (onChange) onChange(parseFloat(el.value));
    };
    el.addEventListener('input', update);
    update();
  }

  bindSlider('attack',  'attackVal',  v => v.toFixed(2)+'s');
  bindSlider('decay',   'decayVal',   v => v.toFixed(2)+'s');
  bindSlider('sustain', 'sustainVal', v => v.toFixed(2));
  bindSlider('release', 'releaseVal', v => v.toFixed(2)+'s');
  bindSlider('masterVol','masterVolVal', v => Math.round(v*100)+'%', v => {
    globalGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.01);
  });
  bindSlider('numPartials',    'numPartialsVal',    v => Math.round(v));
  bindSlider('partialRolloff', 'partialRolloffVal', v => v.toFixed(2));
  bindSlider('amModFreq',  'amModFreqVal',  v => v.toFixed(0)+'Hz');
  bindSlider('amModDepth', 'amModDepthVal', v => v.toFixed(2));
  bindSlider('fmModRatio', 'fmModRatioVal', v => v.toFixed(2)+'×');
  bindSlider('fmModIndex', 'fmModIndexVal', v => v.toFixed(2));

  bindSlider('lfoRate',  'lfoRateVal',  v => v.toFixed(1)+'Hz', v => {
    lfoOsc.frequency.setTargetAtTime(v, audioCtx.currentTime, 0.01);
  });
  bindSlider('lfoDepth', 'lfoDepthVal', v => v.toFixed(2), v => {
    // LFO depth is applied per-note in playNote based on destination
    lfoGainNode.gain.setTargetAtTime(v, audioCtx.currentTime, 0.01);
  });

  // ─── Keyboard events ─────────────────────────────────────────
  window.addEventListener('keydown', e => {
    const key = (e.detail || e.which).toString();
    if (keyboardFrequencyMap[key] && !activeOscillators[key] && !e.repeat) {
      triggerKey(key);
    }
  });
  window.addEventListener('keyup', e => {
    const key = (e.detail || e.which).toString();
    if (keyboardFrequencyMap[key] && activeOscillators[key]) {
      releaseKey(key);
    }
  });

  function triggerKey(key) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => playNote(key));
    } else {
      playNote(key);
    }
    document.getElementById('key-'+key)?.classList.add('active-key');
    document.getElementById('noteDisplay').textContent = keyboardFrequencyMap[key].note;
  }

  function releaseKey(key) {
    if (!activeOscillators[key]) return;
    const { oscs, gainNode, releaseTime, extraNodes } = activeOscillators[key];
    const now = audioCtx.currentTime;

    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + releaseTime);

    oscs.forEach(o => o.stop(now + releaseTime));
    if (extraNodes) extraNodes.forEach(n => { try { n.stop(now + releaseTime); } catch(e){} });

    delete activeOscillators[key];
    document.getElementById('key-'+key)?.classList.remove('active-key');

    if (Object.keys(activeOscillators).length === 0) {
      document.getElementById('noteDisplay').textContent = '— —';
    }
  }

  // ─── Play Note ───────────────────────────────────────────────
  function playNote(key) {
    if (activeOscillators[key]) return;

    const now       = audioCtx.currentTime;
    const baseFreq  = keyboardFrequencyMap[key].freq;

    const attackTime  = P.attack();
    const decayTime   = P.decay();
    const sustainLevel= P.sustain();
    const releaseTime = P.release();
    const maxAmp      = 0.2;

    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(maxAmp, now + attackTime);
    gainNode.gain.exponentialRampToValueAtTime(maxAmp * sustainLevel, now + attackTime + decayTime);
    gainNode.connect(globalGain);

    let oscs = [];
    let extraNodes = [];

    // ── LFO routing ──────────────────────────────────────────
    const lfoDest = P.lfoDest();
    const lfoDepthVal = P.lfoDepth();

    if (synthMode === 'additive') {
      const n        = P.numPartials();
      const rolloff  = P.partialRolloff();
      let totalAmp   = 0;
      const ampArr   = [];
      for (let i = 1; i <= n; i++) {
        const a = 1 / Math.pow(i, rolloff);
        ampArr.push(a);
        totalAmp += a;
      }

      for (let i = 0; i < n; i++) {
        const o = audioCtx.createOscillator();
        const pg = audioCtx.createGain();
        o.type = waveform;
        o.frequency.setValueAtTime(baseFreq * (i + 1), now);
        pg.gain.value = ampArr[i] / totalAmp; // normalize so no clipping

        // LFO → pitch vibrato on all partials
        if (lfoDest === 'pitch' && lfoDepthVal > 0) {
          const lfoScaled = audioCtx.createGain();
          lfoGainNode.connect(lfoScaled);
          lfoScaled.gain.value = baseFreq * (i + 1) * lfoDepthVal * 0.05;
          lfoScaled.connect(o.frequency);
          extraNodes.push(lfoScaled);
        }

        o.connect(pg);
        pg.connect(gainNode);
        o.start();
        oscs.push(o);
      }

      // LFO → amplitude tremolo
      if (lfoDest === 'amplitude' && lfoDepthVal > 0) {
        const lfoAmpGain = audioCtx.createGain();
        lfoGainNode.connect(lfoAmpGain);
        lfoAmpGain.gain.value = lfoDepthVal;
        lfoAmpGain.connect(gainNode.gain);
        extraNodes.push(lfoAmpGain);
      }

    } else if (synthMode === 'am') {
      const carrier     = audioCtx.createOscillator();
      const carrierGain = audioCtx.createGain();
      carrierGain.gain.value = 0;

      const modulator = audioCtx.createOscillator();
      const modGain   = audioCtx.createGain();

      carrier.frequency.setValueAtTime(baseFreq, now);
      carrier.type = waveform;

      let modFreq = P.amModFreq();

      // LFO → AM mod frequency
      if (lfoDest === 'amModFreq' && lfoDepthVal > 0) {
        const lfoAMFreq = audioCtx.createGain();
        lfoGainNode.connect(lfoAMFreq);
        lfoAMFreq.gain.value = modFreq * lfoDepthVal * 2;
        lfoAMFreq.connect(modulator.frequency);
        extraNodes.push(lfoAMFreq);
      }

      modulator.frequency.setValueAtTime(modFreq, now);
      modGain.gain.value = P.amModDepth();

      const offset = audioCtx.createConstantSource();
      offset.offset.value = 1.0;

      modulator.connect(modGain);
      modGain.connect(carrierGain.gain);
      offset.connect(carrierGain.gain);

      carrier.connect(carrierGain);
      carrierGain.connect(gainNode);

      // LFO → pitch vibrato
      if (lfoDest === 'pitch' && lfoDepthVal > 0) {
        const lfoScaled = audioCtx.createGain();
        lfoGainNode.connect(lfoScaled);
        lfoScaled.gain.value = baseFreq * lfoDepthVal * 0.05;
        lfoScaled.connect(carrier.frequency);
        extraNodes.push(lfoScaled);
      }

      // LFO → amplitude tremolo
      if (lfoDest === 'amplitude' && lfoDepthVal > 0) {
        const lfoAmpGain = audioCtx.createGain();
        lfoGainNode.connect(lfoAmpGain);
        lfoAmpGain.gain.value = lfoDepthVal;
        lfoAmpGain.connect(gainNode.gain);
        extraNodes.push(lfoAmpGain);
      }

      carrier.start();
      modulator.start();
      offset.start();

      oscs.push(carrier, modulator);
      extraNodes.push(offset);

    } else if (synthMode === 'fm') {
      const carrier   = audioCtx.createOscillator();
      const modulator = audioCtx.createOscillator();
      const modGain   = audioCtx.createGain();

      carrier.frequency.setValueAtTime(baseFreq, now);
      carrier.type = waveform;

      const modRatio = P.fmModRatio();
      const modIndex = P.fmModIndex();

      modulator.frequency.setValueAtTime(baseFreq * modRatio, now);
      modGain.gain.value = baseFreq * modIndex; // classic FM: deviation = carrier * index

      // LFO → FM modulation index (makes it wobble in/out)
      if (lfoDest === 'fmModIndex' && lfoDepthVal > 0) {
        const lfoFMGain = audioCtx.createGain();
        lfoGainNode.connect(lfoFMGain);
        lfoFMGain.gain.value = baseFreq * modIndex * lfoDepthVal * 2;
        lfoFMGain.connect(modGain.gain);
        extraNodes.push(lfoFMGain);
      }

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(gainNode);

      // LFO → pitch vibrato
      if (lfoDest === 'pitch' && lfoDepthVal > 0) {
        const lfoScaled = audioCtx.createGain();
        lfoGainNode.connect(lfoScaled);
        lfoScaled.gain.value = baseFreq * lfoDepthVal * 0.05;
        lfoScaled.connect(carrier.frequency);
        extraNodes.push(lfoScaled);
      }

      // LFO → amplitude tremolo
      if (lfoDest === 'amplitude' && lfoDepthVal > 0) {
        const lfoAmpGain = audioCtx.createGain();
        lfoGainNode.connect(lfoAmpGain);
        lfoAmpGain.gain.value = lfoDepthVal;
        lfoAmpGain.connect(gainNode.gain);
        extraNodes.push(lfoAmpGain);
      }

      carrier.start();
      modulator.start();

      oscs.push(carrier, modulator);
    }

    activeOscillators[key] = { oscs, gainNode, releaseTime, extraNodes };
  }

});