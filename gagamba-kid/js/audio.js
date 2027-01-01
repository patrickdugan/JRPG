// Procedural Web Audio soundscape & PS2-inspired dynamic soundtrack for Gagamba Kid.
// Zero external audio files: synthesizes THWIP! web shots, rushing swing wind,
// web-boost bursts, Gagamba-Sense tingles, heroic swing groove, and Pandesal Delivery theme!

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.windGain = null;
    this.windFilter = null;
    this.musicTimer = 0;
    this.musicStep = 0;
    this.musicMode = 'hero'; // 'hero' | 'pandesal'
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

      // Continuous wind-rush noise buffer
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * w) / 1.04;
        data[i] = lastOut * 2.8;
      }
      this.noiseBuf = noiseBuf;

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 320;
      this.windFilter.Q.value = 1.4;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      this.unlocked = true;
    } catch {
      // Ignore audio init errors in headless environments
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  _tone(freq0, freq1, dur, type = 'triangle', vol = 0.22) {
    if (!this.unlocked || this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq0, t);
    if (freq1 !== freq0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), t + dur);
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noiseBurst(freq, Q, dur, vol = 0.25) {
    if (!this.unlocked || this.muted || !this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq, t);
    filt.frequency.exponentialRampToValueAtTime(freq * 1.9, t + dur);
    filt.Q.value = Q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // Iconic THWIP! web-shooter sound
  playThwip() {
    this._noiseBurst(1600, 2.2, 0.11, 0.42);
    this._tone(960, 290, 0.09, 'sawtooth', 0.18);
    this._tone(420, 1280, 0.07, 'triangle', 0.14);
  }

  playSwingBoost() {
    this._noiseBurst(680, 1.1, 0.22, 0.45);
    this._tone(180, 560, 0.19, 'sawtooth', 0.22);
  }

  playJump(charged = 0) {
    const f0 = 160 + charged * 140;
    const f1 = 380 + charged * 420;
    this._tone(f0, f1, 0.16 + charged * 0.1, 'triangle', 0.24);
    if (charged > 0.4) this._noiseBurst(900, 1.5, 0.14, 0.22);
  }

  playWallJump(chain = 1) {
    const pitch = 220 + Math.min(chain, 8) * 55;
    this._noiseBurst(760, 1.4, 0.09, 0.32);
    this._tone(pitch, pitch * 2.1, 0.15, 'triangle', 0.24);
  }

  playCarHorn() {
    this._tone(420, 420, 0.14, 'sawtooth', 0.18);
    this._tone(530, 530, 0.14, 'sawtooth', 0.14);
    setTimeout(() => {
      this._tone(420, 420, 0.18, 'sawtooth', 0.18);
      this._tone(530, 530, 0.18, 'sawtooth', 0.14);
    }, 170);
  }

  playCarSkid() {
    this._noiseBurst(2200, 4.2, 0.36, 0.34);
    this._tone(840, 520, 0.32, 'sawtooth', 0.14);
  }

  playCarCrash() {
    // Heavy metallic crunch + deep superhero impact slam!
    this._noiseBurst(380, 0.7, 0.38, 0.55);
    this._tone(135, 34, 0.34, 'sawtooth', 0.38);
    this._tone(210, 52, 0.26, 'square', 0.26);
    setTimeout(() => this._tone(523.25, 659.25, 0.18, 'triangle', 0.2), 110);
  }

  playFaceplant() {
    // Comedic glass/concrete SPLAT-THWACK + cartoon dizzy chime!
    this._noiseBurst(920, 0.9, 0.18, 0.52);
    this._tone(145, 48, 0.22, 'sawtooth', 0.34);
    setTimeout(() => this._tone(680, 420, 0.14, 'sine', 0.14), 85);
    setTimeout(() => this._tone(540, 320, 0.18, 'sine', 0.12), 175);
  }

  playBossSlam() {
    this._noiseBurst(220, 0.6, 0.45, 0.55);
    this._tone(95, 28, 0.45, 'sawtooth', 0.42);
    this._tone(160, 42, 0.35, 'square', 0.26);
  }

  playBossRoar() {
    this._noiseBurst(310, 1.4, 0.55, 0.36);
    this._tone(135, 72, 0.52, 'sawtooth', 0.32);
  }

  playSkinwalkerWhisper() {
    this._noiseBurst(2400, 4.5, 0.42, 0.26);
    this._tone(620, 410, 0.38, 'sine', 0.14);
    setTimeout(() => this._tone(585, 310, 0.34, 'triangle', 0.12), 110);
  }

  playSkinwalkerShriek() {
    this._noiseBurst(1900, 2.2, 0.48, 0.42);
    this._tone(420, 1280, 0.22, 'sawtooth', 0.26);
    setTimeout(() => this._tone(1180, 260, 0.34, 'sawtooth', 0.28), 160);
  }

  playSkinwalkerHowl() {
    this._noiseBurst(860, 1.8, 0.55, 0.36);
    this._tone(280, 740, 0.28, 'sawtooth', 0.24);
    setTimeout(() => this._tone(740, 185, 0.42, 'triangle', 0.26), 240);
  }

  playSkinwalkerDecoyPop() {
    this._noiseBurst(1600, 2.6, 0.18, 0.32);
    this._tone(520, 140, 0.22, 'sine', 0.22);
  }

  playUfoWebLatch() {
    // Classic sci-fi metallic magnetic THWIP + theremin sweep when webbing onto a UFO!
    this.playThwip();
    this._tone(360, 880, 0.18, 'sine', 0.20);
    setTimeout(() => this._tone(880, 620, 0.14, 'triangle', 0.16), 95);
  }

  playAlienLaser() {
    this._tone(1320, 260, 0.14, 'sawtooth', 0.18);
    this._noiseBurst(1800, 3.0, 0.08, 0.14);
  }

  playUfoExplode() {
    this._noiseBurst(420, 0.7, 0.55, 0.52);
    this._tone(210, 42, 0.48, 'sawtooth', 0.38);
    setTimeout(() => this._tone(640, 960, 0.24, 'triangle', 0.20), 140);
  }

  playCausticPickup() {
    // Dark venomous powerup chime + bubbling acid hiss!
    this._noiseBurst(2800, 3.8, 0.32, 0.34);
    this._tone(220, 440, 0.16, 'sawtooth', 0.22);
    setTimeout(() => this._tone(330, 660, 0.22, 'triangle', 0.24), 90);
    setTimeout(() => this._tone(554.37, 880, 0.26, 'sine', 0.20), 180);
  }

  playCausticThwip() {
    // Deeper venomous THWIP-TSSSSS with acid sizzle!
    this._noiseBurst(2900, 3.4, 0.18, 0.44);
    this._tone(620, 180, 0.11, 'sawtooth', 0.22);
    this._tone(310, 980, 0.09, 'triangle', 0.15);
  }

  playCausticSizzle() {
    this._noiseBurst(3400, 4.8, 0.16, 0.26);
    this._tone(290, 175, 0.12, 'sawtooth', 0.09);
  }

  playTrick(combo = 1) {
    const base = 440 * Math.pow(1.06, Math.min(combo, 8));
    this._tone(base, base * 1.25, 0.12, 'triangle', 0.2);
    setTimeout(() => this._tone(base * 1.5, base * 1.5, 0.15, 'sine', 0.18), 55);
  }

  playPunch(step = 1) {
    this._noiseBurst(420, 1.0, 0.09, 0.35);
    this._tone(150 + step * 35, 58, 0.11, 'square', 0.24);
  }

  playWebWrap() {
    this._noiseBurst(2200, 3.0, 0.16, 0.35);
    this._tone(780, 1620, 0.15, 'sine', 0.18);
  }

  playTingle() {
    this._tone(1480, 1860, 0.16, 'sine', 0.18);
    setTimeout(() => this._tone(1720, 2100, 0.16, 'sine', 0.15), 70);
  }

  playReflex(on) {
    if (on) this._tone(340, 85, 0.32, 'sine', 0.28);
    else this._tone(110, 380, 0.2, 'sine', 0.2);
  }

  playCheckpoint() {
    this._tone(523.25, 523.25, 0.11, 'triangle', 0.22);
    setTimeout(() => this._tone(659.25, 659.25, 0.11, 'triangle', 0.22), 75);
    setTimeout(() => this._tone(783.99, 783.99, 0.18, 'triangle', 0.24), 150);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => this._tone(f, f, 0.22, 'triangle', 0.24), idx * 95);
    });
  }

  update(speedKph, isSwinging, missionType, missionTimer, reflexActive, dt) {
    if (!this.unlocked || !this.ctx) return;

    // Speed-driven wind roar
    if (this.windGain && this.windFilter) {
      const t = Math.max(0, Math.min(1, (speedKph - 25) / 105));
      const targetVol = this.muted ? 0 : t * t * (isSwinging ? 0.36 : 0.24);
      const targetFreq = 260 + t * 1450;
      this.windGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
      this.windFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
    }

    if (this.muted) return;

    // Dynamic PS2 Soundtrack Sequencer
    const isDelivery = missionType === 'pandesal';
    const isBoss = missionType === 'boss';
    const isSkinwalker = missionType === 'skinwalker';
    const isAliens = missionType === 'aliens';
    const urgent = isDelivery && missionTimer > 0 && missionTimer < 20;
    const tempoScale = reflexActive ? 0.55 : (urgent ? 1.32 : (isBoss ? 1.18 : (isAliens ? 1.22 : (isSkinwalker ? 1.12 : (isDelivery ? 1.15 : 1.0)))));
    const stepLen = (isDelivery ? 0.155 : (isBoss ? 0.175 : (isAliens ? 0.165 : (isSkinwalker ? 0.185 : 0.21)))) / tempoScale;

    this.musicTimer += dt;
    if (this.musicTimer < stepLen) return;
    this.musicTimer -= stepLen;

    const s = this.musicStep++;
    if (isAliens) {
      // Retro PS2 Sci-Fi Alien Invasion Synth Wave!
      const alienBass = [110.0, 110.0, 130.81, 146.83, 164.81, 146.83, 130.81, 98.0];
      const theremin = [659.25, 0, 783.99, 880.0, 987.77, 0, 783.99, 659.25];
      const b = alienBass[s % alienBass.length];
      this._tone(b, b * 1.03, stepLen * 0.82, 'sawtooth', 0.095);
      if (s % 2 === 1) this._noiseBurst(2600, 3.2, 0.04, 0.055);
      const t = theremin[s % theremin.length];
      if (t > 0) this._tone(t, t * 1.06, stepLen * 0.85, 'sine', 0.065);
    } else if (isSkinwalker) {
      // Eerie PS2 horror-thriller stalking groove (minor tritone pulse + hollow bone chimes!)
      const swBass = [73.42, 0, 77.78, 73.42, 0, 103.83, 98.0, 0];
      const swEerie = [587.33, 0, 0, 622.25, 0, 830.61, 0, 554.37];
      const b = swBass[s % swBass.length];
      if (b > 0) this._tone(b, b * 0.98, stepLen * 0.9, 'sawtooth', 0.10);
      if (s % 4 === 0) this._noiseBurst(2100, 3.8, 0.06, 0.06);
      const e = swEerie[s % swEerie.length];
      if (e > 0) this._tone(e, e * 0.99, stepLen * 0.85, 'sine', 0.055);
    } else if (isBoss) {
      // Heavy 2004 PS2 Boss Battle Symbiote Metal/Orchestral Riff!
      const bossBass = [82.41, 82.41, 98.0, 82.41, 110.0, 103.83, 98.0, 73.42];
      const bossLead = [329.63, 0, 311.13, 329.63, 392.0, 0, 311.13, 293.66];
      const b = bossBass[s % bossBass.length];
      this._tone(b, b * 0.96, stepLen * 0.85, 'sawtooth', 0.12);
      if (s % 2 === 0) this._noiseBurst(1400, 1.8, 0.05, 0.07);
      const l = bossLead[s % bossLead.length];
      if (l > 0) this._tone(l, l, stepLen * 0.8, 'square', 0.055);
    } else if (isDelivery) {
      // Cheeky fast-tempo rondalla/tarantella Pandesal Express homage to Spider-Man 2 Pizza Theme!
      const melody = [
        659.25, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 0,
        783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99, 0,
        880.0, 987.77, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33,
        659.25, 587.33, 523.25, 493.88, 523.25, 0, 392.0, 0,
      ];
      const bass = [261.63, 196.0, 220.0, 196.0];
      const note = melody[s % melody.length];
      if (note > 0) this._tone(note, note, stepLen * 0.72, 'triangle', 0.11);
      if (s % 2 === 0) {
        const b = bass[Math.floor(s / 4) % bass.length];
        this._tone(b * 0.5, b * 0.5, stepLen * 0.9, 'sine', 0.10);
      }
    } else {
      // Upbeat 2004 PS2 heroic skyline swing groove (brass motif enters when swinging fast!)
      const bassLine = [110, 0, 110, 130.81, 146.83, 0, 130.81, 98, 110, 0, 110, 164.81, 146.83, 130.81, 98, 0];
      const heroLead = [440, 0, 523.25, 0, 659.25, 587.33, 523.25, 0, 440, 0, 523.25, 659.25, 783.99, 0, 659.25, 0];
      const b = bassLine[s % bassLine.length];
      if (b > 0) this._tone(b, b, stepLen * 0.78, 'triangle', 0.085);
      if (s % 4 === 2) this._noiseBurst(1900, 3.0, 0.04, 0.055);
      if (speedKph > 45 || isSwinging) {
        const lead = heroLead[s % heroLead.length];
        if (lead > 0) this._tone(lead, lead, stepLen * 0.85, 'sawtooth', 0.042);
      }
    }
  }
}
