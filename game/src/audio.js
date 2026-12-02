// Procedural sound for Crescent Grand Prix: no audio files, everything is
// synthesized with WebAudio after the first user gesture. The engine note
// follows revs, a filtered noise loop hisses while the tyres slide, and
// short beeps mark the countdown lights and the finish.

export function createAudioEngine() {
  const engine = {
    context: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    lastBeepStage: -1,
  };

  engine.ensureStarted = () => {
    if (engine.context) {
      if (engine.context.state === 'suspended') engine.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    engine.context = ctx;
    engine.master = ctx.createGain();
    engine.master.gain.value = engine.muted ? 0 : 0.5;
    engine.master.connect(ctx.destination);

    engine.engineOsc = ctx.createOscillator();
    engine.engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engine.engineGain = ctx.createGain();
    engine.engineGain.gain.value = 0;
    engine.engineOsc.connect(engineFilter);
    engineFilter.connect(engine.engineGain);
    engine.engineGain.connect(engine.master);
    engine.engineOsc.start();

    const noiseLength = ctx.sampleRate;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) channel[i] = Math.random() * 2 - 1;
    const skidSource = ctx.createBufferSource();
    skidSource.buffer = noiseBuffer;
    skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    engine.skidGain = ctx.createGain();
    engine.skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(engine.skidGain);
    engine.skidGain.connect(engine.master);
    skidSource.start();
  };

  engine.setMuted = (muted) => {
    engine.muted = muted;
    if (engine.master) engine.master.gain.value = muted ? 0 : 0.5;
  };

  engine.updateEngineSound = (rpmRatio, drifting, racing) => {
    if (!engine.context) return;
    const t = engine.context.currentTime;
    const freq = 55 + rpmRatio * 210;
    engine.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    engine.engineGain.gain.setTargetAtTime(racing ? 0.05 + rpmRatio * 0.05 : 0.015, t, 0.08);
    engine.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
  };

  engine.playBeep = (frequency, seconds) => {
    if (!engine.context) return;
    const ctx = engine.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(engine.master);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  };

  engine.playFinishJingle = () => {
    engine.playBeep(660, 0.16);
    window.setTimeout(() => engine.playBeep(880, 0.16), 170);
    window.setTimeout(() => engine.playBeep(1320, 0.3), 340);
  };

  return engine;
}
