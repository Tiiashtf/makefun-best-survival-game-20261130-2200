// Ashen Vale — every sound is synthesized with WebAudio: no audio files, no
// network, just oscillators and filtered noise shaped into chops, pickups,
// howls and fire crackle.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.fireGain = null;
    this.fireNodes = null;
  }

  /** Browsers only let audio start after a gesture; call from any input. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** One short oscillator note with an exponential fade. */
  tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** A burst of filtered noise (impacts, crackle, rain patter). */
  noise(dur, filterFreq = 1200, gain = 0.15, type = 'bandpass', delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  click() { this.tone(660, 0.06, 'triangle', 0.12); }
  chop() { this.noise(0.09, 900, 0.28, 'lowpass'); this.tone(180, 0.08, 'square', 0.1, 90); }
  pickup() { this.tone(520, 0.09, 'sine', 0.16, 780); }
  swing() { this.noise(0.12, 2400, 0.1, 'bandpass'); }
  hit() { this.tone(220, 0.12, 'sawtooth', 0.18, 110); this.noise(0.08, 500, 0.2, 'lowpass'); }
  hurt() { this.tone(160, 0.25, 'sawtooth', 0.22, 70); }
  eat() { this.tone(440, 0.08, 'sine', 0.14, 520); this.tone(520, 0.1, 'sine', 0.12, 640, 0.09); }
  craft() { this.tone(392, 0.1, 'triangle', 0.16); this.tone(523, 0.12, 'triangle', 0.16, null, 0.1); this.tone(659, 0.16, 'triangle', 0.16, null, 0.2); }
  build() { this.noise(0.16, 700, 0.22, 'lowpass'); this.tone(140, 0.14, 'triangle', 0.16, 90); }

  /** A wolf's howl: a slow rising sine with a trembling tail. */
  howl() {
    if (!this.ctx || this.muted) return;
    this.tone(420, 1.1, 'sine', 0.07, 640);
    this.tone(630, 0.9, 'sine', 0.05, 520, 0.15);
  }

  /** A dawn bird: two quick chirps at a random high pitch. */
  bird() {
    const f = 2200 + Math.random() * 900;
    this.tone(f, 0.09, 'sine', 0.05, f * 1.3);
    this.tone(f * 1.1, 0.08, 'sine', 0.045, f * 1.4, 0.12);
  }

  /** Start or stop the campfire's looping crackle, following the nearest fire. */
  setFireLevel(level) {
    if (!this.ctx || this.muted) {
      if (this.fireNodes) this._stopFire();
      return;
    }
    if (level <= 0.02) {
      if (this.fireNodes) this._stopFire();
      return;
    }
    if (!this.fireNodes) {
      const len = this.ctx.sampleRate * 1.2;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start();
      this.fireNodes = { src, g };
      // Random pops on top of the loop.
      this.fireNodes.popTimer = window.setInterval(() => {
        if (!this.muted && Math.random() < 0.6) this.noise(0.05, 1800, 0.05 + Math.random() * 0.06, 'bandpass');
      }, 420);
    }
    this.fireNodes.g.gain.setTargetAtTime(level * 0.14, this.ctx.currentTime, 0.2);
  }

  _stopFire() {
    try { this.fireNodes.src.stop(); } catch { /* already stopped */ }
    window.clearInterval(this.fireNodes.popTimer);
    this.fireNodes = null;
  }
}
