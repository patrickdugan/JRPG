// Procedural Web Audio API Soundscape & SFX Synthesizer (zero external audio files!)
// Generates gentle Rainbow Ocean waves, Yggdrasil wind-chime ambience, Cocoa Puff crunch,
// Rainbow Cereal sugar-bell sparkle, soft hoofbeats, herd calls, horn magic, and foal birth chords.

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.oceanGain = null;
    this.oceanFilter = null;
    this.started = false;
  }

  unlock() {
    if (this.started || this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.started = true;
      this._startOceanAmbience();
    } catch {
      // Headless or restricted audio contexts silently skip
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.oceanGain && this.ctx) {
      this.oceanGain.gain.setTargetAtTime(this.muted ? 0.0 : 0.05, this.ctx.currentTime, 0.15);
    }
    return this.muted;
  }

  _startOceanAmbience() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.oceanFilter = filter;
    this.oceanGain = gain;
  }

  updateAmbience(surgeStrength, time, stormIntensity = 0, tsunamiStrength = 0) {
    if (!this.ctx || !this.oceanGain || this.muted) return;
    const now = this.ctx.currentTime;
    const swell = 0.5 + 0.5 * Math.sin(time * (0.7 + stormIntensity * 0.45));
    const cutoff = 280 + swell * 220 + surgeStrength * 520 + stormIntensity * 680 + tsunamiStrength * 450;
    const gain = 0.032 + swell * 0.025 + surgeStrength * 0.055 + stormIntensity * 0.065 + tsunamiStrength * 0.075;
    this.oceanFilter.frequency.setTargetAtTime(cutoff, now, 0.15);
    this.oceanGain.gain.setTargetAtTime(gain, now, 0.15);
  }

  playEvent(code) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    switch (code) {
      case 1: this._playCocoaCrunch(); break;
      case 2: this._playRainbowCerealChime(); break;
      case 3: this._playNatureGraze(); break;
      case 4: this._playJumpWhoosh(); break;
      case 5: this._playHerdCall(); break;
      case 6: this._playHornMagic(); break;
      case 7: this._playBreedFanfare(); break;
      case 8: this._playRainbowWaveSurge(); break;
      case 9: this._playHoof(); break;
      case 10: this._playHoofDig(); break;
      case 11: this._playWaterSplash(); break;
      case 12: this._playSpireRaise(); break;
      case 13: this._playNewWorldArp(); break;
      case 14: this._playPoopBuild(); break;
      case 15: this._playTurtleMount(); break;
      case 16: this._playThunder(); break;
      case 17: this._playTsunamiSiren(); break;
      case 18: this._playCandyPickup(); break;
      case 19: this._playNuclearBuild(); break;
      case 20: this._playBossRoar(); break;
      case 21: this._playBossHit(); break;
      case 22: this._playBossVictory(); break;
    }
  }

  _tone(freq, dur, type = 'sine', vol = 0.08, delay = 0, slideTo = null) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noiseBurst(dur, cutoff, vol, delay = 0) {
    const ctx = this.ctx;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = cutoff;
    flt.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  _playCocoaCrunch() {
    this._noiseBurst(0.08, 1250, 0.14, 0.0);
    this._noiseBurst(0.09, 980, 0.12, 0.07);
    this._tone(240, 0.14, 'triangle', 0.07, 0.02, 360);
    this._tone(360, 0.16, 'sine', 0.06, 0.10, 480);
  }

  _playRainbowCerealChime() {
    this._noiseBurst(0.06, 2200, 0.08, 0.0);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, 0.24, 'sine', 0.055, i * 0.045);
    });
  }

  _playNatureGraze() {
    this._tone(392.0, 0.22, 'sine', 0.05, 0.0);
    this._tone(587.3, 0.28, 'triangle', 0.045, 0.07);
  }

  _playJumpWhoosh() {
    this._tone(190, 0.24, 'sine', 0.06, 0.0, 420);
    this._noiseBurst(0.16, 700, 0.05, 0.0);
  }

  _playHerdCall() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this._tone(f, 0.55, 'triangle', 0.055, i * 0.08, f * 1.02);
    });
  }

  _playHornMagic() {
    [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
      this._tone(f, 0.52, 'sine', 0.05, i * 0.04, f * 1.05);
    });
  }

  _playBreedFanfare() {
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this._tone(f, 0.65, 'triangle', 0.06, i * 0.065);
    });
  }

  _playRainbowWaveSurge() {
    this._noiseBurst(0.85, 520, 0.09, 0.0);
    [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      this._tone(f, 0.9, 'sine', 0.045, i * 0.09, f * 1.12);
    });
  }

  _playHoof() {
    this._noiseBurst(0.035, 380 + Math.random() * 140, 0.035, 0.0);
  }

  _playHoofDig() {
    this._noiseBurst(0.11, 520, 0.14, 0.0);
    this._noiseBurst(0.13, 340, 0.13, 0.08);
    this._tone(125, 0.18, 'triangle', 0.08, 0.0, 72);
  }

  _playWaterSplash() {
    this._noiseBurst(0.22, 1350, 0.11, 0.0);
    this._noiseBurst(0.28, 860, 0.09, 0.06);
    this._tone(580, 0.20, 'sine', 0.04, 0.02, 920);
    this._tone(740, 0.24, 'sine', 0.035, 0.08, 1180);
  }

  _playSpireRaise() {
    this._noiseBurst(0.24, 240, 0.12, 0.0);
    [220, 329.63, 440, 659.25].forEach((f, i) => {
      this._tone(f, 0.42, 'triangle', 0.055, i * 0.055, f * 1.06);
    });
  }

  _playNewWorldArp() {
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, 0.55, 'sine', 0.05, i * 0.05);
    });
  }

  _playPoopBuild() {
    // Cheeky pop + satisfying Minecraft-style concrete/metal block snap thud!
    this._tone(165, 0.11, 'sine', 0.10, 0.0, 92);
    this._noiseBurst(0.08, 420, 0.15, 0.06);
    this._tone(210, 0.13, 'triangle', 0.08, 0.07, 130);
    this._tone(620, 0.09, 'sine', 0.04, 0.10, 880);
  }

  _playTurtleMount() {
    // Bubbly ocean splash + magical harmonic surfer chord!
    this._noiseBurst(0.24, 1100, 0.11, 0.0);
    [329.63, 440.0, 554.37, 659.25, 880.0].forEach((f, i) => {
      this._tone(f, 0.34, 'sine', 0.055, i * 0.045, f * 1.04);
    });
  }

  _playThunder() {
    // Sharp electric lightning crack followed by rolling deep storm thunder
    this._noiseBurst(0.14, 2400, 0.18, 0.0);
    this._noiseBurst(1.15, 165, 0.22, 0.08);
    this._tone(78, 0.95, 'sawtooth', 0.06, 0.08, 36);
  }

  _playTsunamiSiren() {
    // Colossal deep ocean horn & rising tidal rumble
    this._noiseBurst(1.4, 310, 0.18, 0.0);
    this._tone(98, 1.35, 'sawtooth', 0.065, 0.0, 146.8);
    this._tone(196, 1.20, 'triangle', 0.055, 0.12, 293.66);
  }

  _playCandyPickup() {
    // Sparkling crystalline purple-candy chime arpeggio!
    [783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      this._tone(f, 0.22, 'sine', 0.055, i * 0.036, f * 1.03);
    });
  }

  _playNuclearBuild() {
    // Geiger clicks + resonant nuclear reactor & server rack power-up hum!
    [0.0, 0.04, 0.09, 0.13].forEach((d) => this._noiseBurst(0.02, 3200, 0.10, d));
    this._tone(110, 0.55, 'sawtooth', 0.065, 0.08, 220);
    this._tone(330, 0.48, 'triangle', 0.06, 0.14, 660);
    this._tone(660, 0.42, 'sine', 0.05, 0.24, 987.77);
  }

  _playBossRoar() {
    // Dramatic cyber-synth bass drop + AI Unicorn singularity awakening chord!
    this._noiseBurst(0.6, 520, 0.18, 0.0);
    this._tone(82.4, 1.1, 'sawtooth', 0.095, 0.0, 55.0);
    [220, 277.18, 329.63, 466.16, 659.25].forEach((f, i) => {
      this._tone(f, 0.85, 'sawtooth', 0.045, 0.06 + i * 0.06, f * 0.94);
    });
  }

  _playBossHit() {
    // Punchy plasma laser strike + reactor overload crunch!
    this._noiseBurst(0.18, 1600, 0.16, 0.0);
    this._tone(880, 0.22, 'sawtooth', 0.075, 0.0, 140);
    this._tone(320, 0.25, 'triangle', 0.07, 0.04, 640);
  }

  _playBossVictory() {
    // Glorious polyphonic rainbow-purple boss victory fanfare!
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      this._tone(f, 0.72, 'triangle', 0.068, i * 0.07);
      this._tone(f * 0.5, 0.72, 'sine', 0.045, i * 0.07);
    });
  }
}
