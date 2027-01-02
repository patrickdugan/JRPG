// Journey to the Center of Arcanum — Procedural Victorian String Quartet & Steampunk SFX
// Homage to Ben Houge's iconic melancholic chamber string quartet score for Arcanum (2001).

const BIOME_SCORES = {
  tarant_outpost: {
    tempo: 0.72,
    cello: [146.83, 146.83, 130.81, 110.0, 116.54, 110.0, 130.81, 110.0], // D3 C3 A2 Bb2
    violin: [587.33, 659.25, 698.46, 659.25, 587.33, 523.25, 554.37, 587.33]
  },
  mycelial_caverns: {
    tempo: 0.85,
    cello: [130.81, 155.56, 146.83, 116.54, 130.81, 110.0, 123.47, 130.81],
    violin: [523.25, 622.25, 587.33, 783.99, 698.46, 622.25, 587.33, 523.25]
  },
  vendigroth_foundry: {
    tempo: 0.64,
    cello: [110.0, 110.0, 130.81, 123.47, 110.0, 98.0, 110.0, 164.81],
    violin: [440.0, 523.25, 659.25, 622.25, 587.33, 523.25, 493.88, 440.0]
  },
  hollow_sea: {
    tempo: 0.88,
    cello: [146.83, 174.61, 164.81, 130.81, 146.83, 196.0, 174.61, 146.83],
    violin: [587.33, 783.99, 880.0, 783.99, 698.46, 659.25, 587.33, 523.25]
  },
  crucible_core: {
    tempo: 0.58,
    cello: [110.0, 116.54, 130.81, 146.83, 130.81, 116.54, 110.0, 164.81],
    violin: [659.25, 698.46, 783.99, 880.0, 783.99, 698.46, 659.25, 587.33]
  }
};

export class ArcanumAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
    this.stepIdx = 0;
    this.zoneId = 'tarant_outpost';
    this._timer = null;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(this.ctx.destination);
      this.started = true;
      this._scheduleBeat();
    } catch {
      // Ignore audio block in headless contexts
    }
  }

  setZone(zoneId) {
    this.zoneId = BIOME_SCORES[zoneId] ? zoneId : 'tarant_outpost';
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.24, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  _playBowedString(freq, dur, gainPeak, type = 'sawtooth', cutoff = 1200) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.0035, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.Q.value = 1.6;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + dur * 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  _scheduleBeat() {
    if (!this.started) return;
    const score = BIOME_SCORES[this.zoneId] || BIOME_SCORES.tarant_outpost;
    const idx = this.stepIdx % score.cello.length;
    if (!this.muted && this.ctx && this.ctx.state === 'running') {
      const cFreq = score.cello[idx];
      const vFreq = score.violin[idx];
      this._playBowedString(cFreq, score.tempo * 1.65, 0.14, 'sawtooth', 620);
      if (idx % 2 === 0) {
        this._playBowedString(cFreq * 1.5, score.tempo * 1.4, 0.06, 'triangle', 980);
      }
      this._playBowedString(vFreq, score.tempo * 1.25, 0.075, 'sawtooth', 1650);
    }
    this.stepIdx++;
    this._timer = setTimeout(() => this._scheduleBeat(), score.tempo * 1000);
  }

  playSfx(kind) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'gun' || kind === 'explosion') {
      const dur = kind === 'explosion' ? 0.38 : 0.16;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.28));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = kind === 'explosion' ? 420 : 1400;
      const g = this.ctx.createGain();
      g.gain.value = kind === 'explosion' ? 0.52 : 0.35;
      src.connect(filt); filt.connect(g); g.connect(this.master);
      src.start(now);
      return;
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g); g.connect(this.master);

    if (kind === 'spell') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.25);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now); osc.stop(now + 0.32);
    } else if (kind === 'tesla') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(780, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.18);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now); osc.stop(now + 0.22);
    } else if (kind === 'melee') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.14);
    } else if (kind === 'heal') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now); osc.stop(now + 0.4);
    } else if (kind === 'click' || kind === 'tech') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(kind === 'tech' ? 660 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.06);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now); osc.stop(now + 0.08);
    }
  }
}
