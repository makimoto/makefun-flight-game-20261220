// WebAudio synthesis only — no audio assets, no network. The engine is a
// detuned saw pair through a lowpass (note follows throttle), the wind is
// filtered noise (gain follows airspeed), and every event sound is a short
// envelope. The context is created lazily on the first user gesture, as
// browsers require; until then every method is a silent no-op.
export function createAudio() {
  let ac = null, master = null, engineOsc = null, engineOsc2 = null, engineGain = null;
  let windGain = null, hornOsc = null, hornGain = null, muted = false;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
      engineOsc = ac.createOscillator(); engineOsc.type = 'sawtooth';
      engineOsc2 = ac.createOscillator(); engineOsc2.type = 'square';
      const engineFilter = ac.createBiquadFilter();
      engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2;
      engineGain = ac.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(engineFilter); engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain); engineGain.connect(master);
      engineOsc.start(); engineOsc2.start();
      const noise = ac.createBufferSource();
      const buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer; noise.loop = true;
      const windFilter = ac.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 640; windFilter.Q.value = 0.6;
      windGain = ac.createGain(); windGain.gain.value = 0;
      noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
      noise.start();
      hornOsc = ac.createOscillator(); hornOsc.type = 'square'; hornOsc.frequency.value = 392;
      hornGain = ac.createGain(); hornGain.gain.value = 0;
      hornOsc.connect(hornGain); hornGain.connect(master);
      hornOsc.start();
    } catch {
      ac = null;
    }
  }

  function blip(freqA, freqB, seconds, gain = 0.2, type = 'sine') {
    if (!ac) return;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), ac.currentTime + seconds);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
    osc.connect(g); g.connect(master);
    osc.start(); osc.stop(ac.currentTime + seconds + 0.02);
  }

  return {
    init,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    update(p, dt) {
      if (!ac) return;
      const t = ac.currentTime;
      const rpm = 52 + p.throttle * 68;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 3, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + p.throttle * 0.10, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.22, Math.max(0, (p.speed - 18) / 320)), t, 0.12);
      hornGain.gain.setTargetAtTime(p.stall && p.phase !== 'landed' ? 0.06 : 0, t, 0.05);
      void dt;
    },
    ring() { blip(1320, 1760, 0.16, 0.22); setTimeout(() => blip(1760, 2200, 0.14, 0.16), 60); },
    mail() { blip(880, 660, 0.2, 0.2, 'triangle'); },
    strike() { blip(160, 60, 0.28, 0.3, 'sawtooth'); },
    touchdown() { blip(120, 45, 0.32, 0.34, 'sine'); },
    fail() { blip(300, 55, 0.7, 0.3, 'sawtooth'); },
  };
}
