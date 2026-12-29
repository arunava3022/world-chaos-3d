// Keep the sound bank lazy. Every loop starts from a user gesture and is
// stopped when leaving Free Roam or when the tab is paused.
export function roamAudio(settings) {
  const clips = new Map();
  let voice,
    mode = 'car',
    unlocked = false,
    running = false,
    paused = false,
    engine,
    pace = 0;
  function clip(name, loop = true) {
    if (!clips.has(name)) {
      const file = name + '.mp3';
      const a = new Audio(window.localAssets?.[file] || 'assets/' + file);
      a.loop = loop;
      a.preservesPitch = false;
      clips.set(name, a);
    }
    return clips.get(name);
  }
  function play(a) {
    a.play().catch(() => {
      unlocked = false;
    });
  }
  function sync() {
    for (const a of clips.values()) a.pause();
    if (!running || !settings.sound || paused || !unlocked) return;
    const park = clip('park');
    park.volume = mode === 'walk' ? 0.33 : mode === 'plane' ? 0.02 : 0.12;
    play(park);
    engine = null;
    if (mode !== 'walk') {
      engine = clip({ car: 'road', plane: 'air', boat: 'marine' }[mode]);
      engine.volume = 0.085;
      play(engine);
    }
    if (voice && !voice.ended) play(voice);
  }
  function unlock() {
    if (!running || unlocked) return;
    unlocked = true;
    sync();
  }
  let context;
  function horn() {
    if (!running || paused || !settings.sound || !window.AudioContext) return;
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const now = context.currentTime,
      gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.049, now + 0.022);
    gain.gain.setValueAtTime(0.048, now + 0.245);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    gain.connect(context.destination);
    for (const frequency of [403, 496]) {
      const buzz = context.createOscillator();
      buzz.type = 'sawtooth';
      buzz.frequency.value = frequency;
      buzz.connect(gain);
      buzz.start(now);
      buzz.stop(now + 0.35);
    }
  }
  function stopNote() {
    if (voice) voice.pause();
    voice = null;
  }
  function note(id) {
    stopNote();
    if (!settings.sound || !running) return;
    voice = clip('job-' + id, false);
    voice.currentTime = 0;
    voice.volume = 0.94;
    if (!paused) play(voice);
  }
  function update(p, dt) {
    if (!running || paused || !engine || !settings.sound) return;
    const speed = Math.abs(p.speed);
    pace += (speed - pace) * (1 - Math.exp(-dt * 5));
    const limit = mode === 'plane' ? 48 : mode === 'boat' ? 15 : 18;
    const power = Math.min(1, pace / limit);
    const rate = mode === 'car' ? 0.7 + power * 1.17 : 0.83 + power * 0.43;
    if (Math.abs(engine.playbackRate - rate) > 0.023) engine.playbackRate = rate;
    engine.volume = (0.093 + 0.155 * power) * (voice && !voice.paused ? 0.4 : 1);
  }
  return {
    horn,
    unlock,
    note,
    stopNote,
    update,
    sync,
    start() {
      running = true;
      paused = false;
      mode = 'car';
      sync();
    },
    stop() {
      running = false;
      stopNote();
      sync();
    },
    vehicle(id) {
      mode = id;
      pace = 0;
      stopNote();
      sync();
    },
    pause(flag) {
      paused = flag;
      sync();
    },
  };
}
