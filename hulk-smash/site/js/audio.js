// Procedural Web Audio soundscape & heavy 2005 PS2 industrial-heroic soundtrack for HULK: ULTIMATE SMASH!

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.36;
      this.master.connect(this.ctx.destination);

      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        last = (last + 0.05 * (Math.random() * 2 - 1)) / 1.05;
        d[i] = last * 3.0;
      }
      this.noiseBuf = noiseBuf;
      this.unlocked = true;
    } catch {}
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  _tone(f0, f1, dur, type = 'sawtooth', vol = 0.24) {
    if (!this.unlocked || this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  _noise(freq, Q, dur, vol = 0.3) {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = Q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  playSmash(heavy = false) {
    this._noise(heavy ? 240 : 420, 0.7, heavy ? 0.34 : 0.16, heavy ? 0.56 : 0.38);
    this._tone(heavy ? 120 : 155, heavy ? 28 : 48, heavy ? 0.36 : 0.16, 'sawtooth', heavy ? 0.42 : 0.28);
  }

  playThunderclap() {
    // ICONIC SONIC BOOM THUNDERCLAP!
    this._noise(1400, 0.8, 0.42, 0.58);
    this._noise(260, 0.5, 0.55, 0.52);
    this._tone(210, 32, 0.48, 'sawtooth', 0.44);
    setTimeout(() => this._tone(95, 26, 0.35, 'square', 0.28), 70);
  }

  playDevastator() {
    this._noise(180, 0.45, 0.85, 0.65);
    this._tone(110, 22, 0.78, 'sawtooth', 0.5);
    setTimeout(() => this._tone(180, 42, 0.55, 'square', 0.34), 120);
  }

  playLeap(charged = 0.5) {
    this._noise(340, 0.9, 0.24, 0.36);
    this._tone(90 + charged * 50, 280 + charged * 260, 0.26, 'triangle', 0.30);
  }

  playMetalRip() {
    // Ripping a sedan in half into Steel Boxing Gloves!
    this._noise(1650, 1.4, 0.34, 0.48);
    this._tone(340, 110, 0.24, 'sawtooth', 0.30);
    setTimeout(() => this._tone(440, 660, 0.18, 'triangle', 0.22), 140);
  }

  playExplosion() {
    this._noise(260, 0.6, 0.52, 0.58);
    this._tone(130, 24, 0.5, 'sawtooth', 0.42);
  }

  playRoar() {
    this._noise(360, 1.4, 0.55, 0.36);
    this._tone(140, 62, 0.52, 'sawtooth', 0.34);
  }

  playOrb() {
    this._tone(440, 660, 0.14, 'triangle', 0.22);
    setTimeout(() => this._tone(660, 880, 0.2, 'sine', 0.22), 90);
  }

  playLaser() {
    this._tone(980, 220, 0.14, 'sawtooth', 0.16);
  }

  update(threatLevel, isBoss, dt) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const stepLen = isBoss ? 0.16 : (threatLevel >= 3 ? 0.18 : 0.22);
    this.musicTimer += dt;
    if (this.musicTimer < stepLen) return;
    this.musicTimer -= stepLen;
    const s = this.musicStep++;
    // Heavy 2005 PS2 Hulk Industrial-Rock / Orchestral Bass Riff!
    const riff = [73.42, 73.42, 87.31, 73.42, 110.0, 98.0, 82.41, 65.41];
    const b = riff[s % riff.length];
    this._tone(b, b * 0.96, stepLen * 0.85, 'sawtooth', isBoss ? 0.12 : 0.09);
    if (s % 2 === 0) this._noise(1200, 1.8, 0.05, 0.06);
    if (isBoss || threatLevel >= 3) {
      const brass = [293.66, 0, 349.23, 0, 440.0, 392.0, 329.63, 0];
      const n = brass[s % brass.length];
      if (n > 0) this._tone(n, n, stepLen * 0.82, 'square', 0.05);
    }
  }
}
