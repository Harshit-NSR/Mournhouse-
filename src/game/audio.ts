import { AudioCue, EntityMode } from './types';

// Procedural atmospheric Web Audio synthesizer — adaptive exploration/chase horror score + rich spatial SFX.
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private normalMusicGain: GainNode | null = null;
  private chaseMusicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private initialized = false;
  private volume = 0.75;
  private muted = false;
  private heartbeatTimer = 0;
  private dripTimer = 4.5;
  private groanTimer = 8.0;
  private normalNoteTimer = 0.4;
  private normalStep = 0;
  private chasePulseTimer = 0;
  private chaseStep = 0;
  private chaseBlend = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Shared white/brown noise buffer for wind, wood creaks, shatter, footsteps
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      this.startAmbience();
      this.initialized = true;
    } catch {
      // Ignore audio init errors in restricted headless environments
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public pauseAmbience(paused: boolean): void {
    if (!this.ctx) return;
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(paused ? 0.0 : 0.34, this.ctx.currentTime, 0.08);
    }
    if (this.normalMusicGain) {
      this.normalMusicGain.gain.setTargetAtTime(paused ? 0.0 : 0.45 * (1 - this.chaseBlend * 0.85), this.ctx.currentTime, 0.12);
    }
    if (this.chaseMusicGain) {
      this.chaseMusicGain.gain.setTargetAtTime(paused ? 0.0 : 0.72 * this.chaseBlend, this.ctx.currentTime, 0.12);
    }
  }

  private startAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.34;
    this.ambienceGain.connect(this.masterGain);

    this.normalMusicGain = this.ctx.createGain();
    this.normalMusicGain.gain.value = 0.45;
    this.normalMusicGain.connect(this.masterGain);

    this.chaseMusicGain = this.ctx.createGain();
    this.chaseMusicGain.gain.value = 0.0;
    this.chaseMusicGain.connect(this.masterGain);

    // Sub-bass detuned eerie drone
    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc1.frequency.value = 39;

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 41.8;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 110;

    const droneG = this.ctx.createGain();
    droneG.gain.value = 0.24;

    this.droneOsc1.connect(droneFilter);
    this.droneOsc2.connect(droneFilter);
    droneFilter.connect(droneG);
    droneG.connect(this.ambienceGain);
    this.droneOsc1.start();
    this.droneOsc2.start();

    // Distant howling wind loop
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 2.6;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.28;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambienceGain);
    wind.start();
  }

  public updateTension(
    dt: number,
    entityDist: number,
    active: boolean,
    entityEnabled: boolean,
    entityMode: EntityMode = 'patrol'
  ): void {
    if (!this.initialized || !this.ctx || !active || this.muted) return;

    const isChasing = entityEnabled && (entityMode === 'chase' || entityMode === 'telegraph');
    const targetBlend = isChasing ? 1 : 0;
    this.chaseBlend += (targetBlend - this.chaseBlend) * Math.min(1, dt * (isChasing ? 6.5 : 2.2));
    if (this.normalMusicGain) {
      this.normalMusicGain.gain.setTargetAtTime(0.45 * (1 - this.chaseBlend * 0.88), this.ctx.currentTime, 0.08);
    }
    if (this.chaseMusicGain) {
      this.chaseMusicGain.gain.setTargetAtTime(0.72 * this.chaseBlend, this.ctx.currentTime, 0.08);
    }

    // Normal exploration background music: sparse, haunting gothic minor piano/music-box notes & bowed bass pad
    if (this.chaseBlend < 0.85) {
      this.normalNoteTimer -= dt;
      if (this.normalNoteTimer <= 0) {
        this.playNormalExplorationPhrase(this.normalStep++);
        this.normalNoteTimer = this.normalStep % 4 === 0 ? 2.4 : 1.05;
      }
    }

    // Intense chase music: urgent pulsing low ostinato + screeching dissonant string accents
    if (this.chaseBlend > 0.08) {
      this.chasePulseTimer -= dt;
      if (this.chasePulseTimer <= 0) {
        this.playChasePulse(this.chaseStep++);
        this.chasePulseTimer = 0.21;
      }
    }

    // Occasional distant mansion water drip / timber settle
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = 5.5 + Math.random() * 8.5;
      this.playDrip();
    }

    // Periodic eerie settling house timber groan
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) {
      this.groanTimer = 9.0 + Math.random() * 12.0;
      this.playWoodGroan(0.28 + Math.random() * 0.2);
    }

    // Dynamic heartbeat when entity draws near
    if (!entityEnabled || entityDist > 10.5) return;
    const proximity = Math.max(0, Math.min(1, 1 - entityDist / 10.5));
    const interval = 1.05 - proximity * 0.62;
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = interval;
      this.playHeartbeat(0.18 + proximity * 0.45);
    }
  }

  private playNormalExplorationPhrase(step: number): void {
    if (!this.ctx || !this.normalMusicGain) return;
    const t = this.ctx.currentTime;
    // Sparse D-harmonic-minor horror motif: D4, F4, A4, Bb4, C#5, A4, F4, E4
    const melody = [293.66, 349.23, 440.0, 466.16, 554.37, 440.0, 349.23, 329.63];
    const note = melody[step % melody.length];

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(note, t);
    osc.frequency.exponentialRampToValueAtTime(note * 0.994, t + 1.15);
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.normalMusicGain);
    osc.start(t);
    osc.stop(t + 1.35);

    // Subtle deep bowed cello undertone every 4 notes
    if (step % 4 === 0) {
      const bass = [73.42, 65.41, 58.27, 69.3][Math.floor(step / 4) % 4];
      const bOsc = this.ctx.createOscillator();
      const bFilt = this.ctx.createBiquadFilter();
      const bGain = this.ctx.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.value = bass;
      bFilt.type = 'lowpass';
      bFilt.frequency.value = 190;
      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.linearRampToValueAtTime(0.14, t + 0.6);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
      bOsc.connect(bFilt);
      bFilt.connect(bGain);
      bGain.connect(this.normalMusicGain);
      bOsc.start(t);
      bOsc.stop(t + 3.25);
    }
  }

  private playChasePulse(step: number): void {
    if (!this.ctx || !this.chaseMusicGain) return;
    const t = this.ctx.currentTime;
    const bassSeq = [73.42, 73.42, 77.78, 73.42, 87.31, 82.41, 77.78, 69.3];
    const freq = bassSeq[step % bassSeq.length];

    // Driving distorted bass ostinato
    const bOsc = this.ctx.createOscillator();
    const bFilt = this.ctx.createBiquadFilter();
    const bGain = this.ctx.createGain();
    bOsc.type = 'sawtooth';
    bOsc.frequency.setValueAtTime(freq, t);
    bFilt.type = 'lowpass';
    bFilt.frequency.setValueAtTime(420, t);
    bFilt.frequency.exponentialRampToValueAtTime(160, t + 0.18);
    bGain.gain.setValueAtTime(step % 2 === 0 ? 0.28 : 0.19, t);
    bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    bOsc.connect(bFilt);
    bFilt.connect(bGain);
    bGain.connect(this.chaseMusicGain);
    bOsc.start(t);
    bOsc.stop(t + 0.2);

    // Screeching dissonant high horror strings on offbeats & bar downbeats
    if (step % 4 === 0 || step % 8 === 6) {
      const sFreq = step % 8 === 6 ? 622.25 : 587.33;
      const sOsc = this.ctx.createOscillator();
      const sFilt = this.ctx.createBiquadFilter();
      const sGain = this.ctx.createGain();
      sOsc.type = 'sawtooth';
      sOsc.frequency.setValueAtTime(sFreq, t);
      sOsc.frequency.linearRampToValueAtTime(sFreq * 1.045, t + 0.28);
      sFilt.type = 'bandpass';
      sFilt.frequency.value = 1350;
      sFilt.Q.value = 2.6;
      sGain.gain.setValueAtTime(0.001, t);
      sGain.gain.linearRampToValueAtTime(0.11, t + 0.04);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      sOsc.connect(sFilt);
      sFilt.connect(sGain);
      sGain.connect(this.chaseMusicGain);
      sOsc.start(t);
      sOsc.stop(t + 0.36);
    }

    // Punchy chase drum strike
    if (step % 2 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(105, t);
      kOsc.frequency.exponentialRampToValueAtTime(36, t + 0.12);
      kGain.gain.setValueAtTime(0.32, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      kOsc.connect(kGain);
      kGain.connect(this.chaseMusicGain);
      kOsc.start(t);
      kOsc.stop(t + 0.15);
    }
  }

  private playWoodGroan(vol: number): void {
    if (!this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    const startF = 64 + Math.random() * 26;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.68, t + 1.1);
    flt.type = 'bandpass';
    flt.frequency.value = 180 + Math.random() * 90;
    flt.Q.value = 6.5;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.12 * vol, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.18);
    osc.connect(flt);
    flt.connect(g);
    this.connectPanned(g, Math.random() * 1.4 - 0.7);
    osc.start(t);
    osc.stop(t + 1.25);
  }

  private playDrip(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 720 + Math.random() * 340;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.08);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.ambienceGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  private playHeartbeat(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const thump = (offset: number, freq: number, amp: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(28, t + offset + 0.16);
      g.gain.setValueAtTime(amp, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.19);
    };
    thump(0, 68, vol);
    thump(0.18, 56, vol * 0.7);
  }

  private connectPanned(node: AudioNode, pan = 0): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      p.connect(this.masterGain);
    } else {
      node.connect(this.masterGain);
    }
  }

  private playNoiseBurst(dur: number, freq: number, q: number, vol: number, pan = 0, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq * (0.92 + Math.random() * 0.16);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(g);
    this.connectPanned(g, pan);
    src.start(t, Math.random() * 1.1, dur);
  }

  public playCue(cue: AudioCue): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = cue.volume ?? 0.6;
    const pan = cue.pan ?? 0;

    switch (cue.type) {
      case 'footstep_player':
        this.playNoiseBurst(0.085, 165, 1.3, vol * 0.28, 0, 'lowpass');
        this.playNoiseBurst(0.055, 580, 1.8, vol * 0.08, 0, 'bandpass');
        break;

      case 'footstep_creak': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145 + Math.random() * 34, t);
        osc.frequency.exponentialRampToValueAtTime(84, t + 0.36);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 340;
        f.Q.value = 4.5;
        g.gain.setValueAtTime(0.22 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(f);
        f.connect(g);
        this.connectPanned(g, 0);
        osc.start(t);
        osc.stop(t + 0.4);
        this.playNoiseBurst(0.12, 220, 1.4, vol * 0.24, 0, 'lowpass');
        break;
      }

      case 'footstep_entity': {
        // Distinct heavy wooden heel thud + slipper scuff + floorboard resonance so Granny's steps carry real spatial dread!
        const thud = this.ctx.createOscillator();
        const thudG = this.ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(98 + Math.random() * 14, t);
        thud.frequency.exponentialRampToValueAtTime(34, t + 0.16);
        thudG.gain.setValueAtTime(0.46 * vol, t);
        thudG.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        thud.connect(thudG);
        this.connectPanned(thudG, pan);
        thud.start(t);
        thud.stop(t + 0.19);
        this.playNoiseBurst(0.14, 155, 1.2, vol * 0.52, pan, 'lowpass');
        this.playNoiseBurst(0.11, 720, 1.8, vol * 0.22, pan, 'bandpass');
        break;
      }

      case 'door_open':
      case 'door_close': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const f0 = cue.type === 'door_open' ? 110 : 195;
        const f1 = cue.type === 'door_open' ? 225 : 88;
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(f1, t + 0.44);
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 460;
        flt.Q.value = 4.6;
        g.gain.setValueAtTime(0.16 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
        osc.connect(flt);
        flt.connect(g);
        this.connectPanned(g, pan);
        osc.start(t);
        osc.stop(t + 0.48);
        // Latch click
        this.playNoiseBurst(0.06, cue.type === 'door_open' ? 1200 : 280, 2.2, vol * 0.32, pan, 'bandpass');
        break;
      }

      case 'pickup': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(410, t);
        osc.frequency.exponentialRampToValueAtTime(640, t + 0.11);
        g.gain.setValueAtTime(0.18 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.17);
        this.playNoiseBurst(0.05, 1650, 2.5, vol * 0.16, 0, 'bandpass');
        break;
      }

      case 'drop':
        this.playNoiseBurst(0.14, 240, 2.0, vol * 0.45, 0, 'lowpass');
        break;

      case 'bottle_shatter':
        this.playNoiseBurst(0.32, 3200, 1.5, vol * 0.45, 0, 'highpass');
        for (let i = 0; i < 4; i++) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(2200 + Math.random() * 1900, t + i * 0.045);
          g.gain.setValueAtTime(0.07 * vol, t + i * 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.12);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(t + i * 0.045);
          osc.stop(t + i * 0.045 + 0.14);
        }
        break;

      case 'hammer_plank':
      case 'crowbar_pry':
        this.playNoiseBurst(0.28, 160, 0.9, vol * 0.72, 0, 'lowpass');
        this.playNoiseBurst(0.18, 920, 1.8, vol * 0.32, 0, 'bandpass');
        break;

      case 'wire_snip':
        this.playNoiseBurst(0.09, 2800, 2.4, vol * 0.35, 0, 'bandpass');
        break;

      case 'lock_open':
      case 'battery_use': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.setValueAtTime(620, t + 0.08);
        g.gain.setValueAtTime(0.18 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.3);
        break;
      }

      case 'keypad_beep':
        [520, 660, 820].forEach((freq, idx) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(0.06 * vol, t + idx * 0.075);
          g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.075 + 0.06);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(t + idx * 0.075);
          osc.stop(t + idx * 0.075 + 0.07);
        });
        break;

      case 'hide_enter':
      case 'hide_exit':
        this.playNoiseBurst(0.24, 210, 2.0, vol * 0.35, 0, 'bandpass');
        break;

      case 'locked_rattle':
        this.playNoiseBurst(0.09, 580, 3.0, vol * 0.32, 0, 'bandpass');
        this.playNoiseBurst(0.08, 490, 3.0, vol * 0.26, 0, 'bandpass');
        break;

      case 'entity_alert': {
        // Bowed dissonant horror sting!
        [311, 330, 622].forEach((freq) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          const flt = this.ctx.createBiquadFilter();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.linearRampToValueAtTime(freq * 1.18, t + 0.55);
          flt.type = 'bandpass';
          flt.frequency.value = 980;
          flt.Q.value = 2.1;
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.11 * vol, t + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
          osc.connect(flt);
          flt.connect(g);
          this.connectPanned(g, pan);
          osc.start(t);
          osc.stop(t + 0.88);
        });
        break;
      }

      case 'entity_stun': {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, t);
        osc.frequency.exponentialRampToValueAtTime(180, t + 0.9);
        g.gain.setValueAtTime(0.28 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 1.0);
        this.playNoiseBurst(0.55, 1900, 1.0, vol * 0.4, 0, 'highpass');
        break;
      }

      case 'entity_caught': {
        // Dramatic low slam + dissonant shriek
        this.playNoiseBurst(0.6, 120, 0.7, vol * 0.95, 0, 'lowpass');
        [155, 164, 466, 493].forEach((freq) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.95);
          g.gain.setValueAtTime(0.11 * vol, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 1.05);
        });
        break;
      }

      case 'cans_clatter': {
        // Metallic pantry tin cans tumbling onto stone floor
        for (let i = 0; i < 6; i++) {
          const delay = i * 0.065 + Math.random() * 0.03;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(620 + Math.random() * 900, t + delay);
          osc.frequency.exponentialRampToValueAtTime(280 + Math.random() * 240, t + delay + 0.08);
          const flt = this.ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.value = 1450;
          flt.Q.value = 3.2;
          g.gain.setValueAtTime(0.16 * vol * (1 - i * 0.1), t + delay);
          g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.14);
          osc.connect(flt);
          flt.connect(g);
          g.connect(this.masterGain);
          osc.start(t + delay);
          osc.stop(t + delay + 0.16);
        }
        this.playNoiseBurst(0.28, 1900, 1.4, vol * 0.35, 0, 'bandpass');
        break;
      }

      case 'bookcase_slide': {
        this.playNoiseBurst(0.75, 110, 1.2, vol * 0.65, 0, 'lowpass');
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(76, t);
        osc.frequency.linearRampToValueAtTime(62, t + 0.72);
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = 210;
        g.gain.setValueAtTime(0.14 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.78);
        break;
      }

      case 'clock_tick': {
        this.playNoiseBurst(0.03, 1800, 5.0, vol * 0.16, pan, 'bandpass');
        break;
      }

      case 'door_slam': {
        this.playNoiseBurst(0.24, 92, 0.85, vol * 0.95, pan, 'lowpass');
        this.playNoiseBurst(0.12, 420, 2.2, vol * 0.45, pan, 'bandpass');
        break;
      }

      case 'granny_laugh': {
        // Eerie raspy descending cackle bursts
        const notes = [510, 468, 412, 365, 318];
        notes.forEach((freq, idx) => {
          if (!this.ctx || !this.masterGain) return;
          const offset = idx * 0.13 + Math.random() * 0.02;
          const osc = this.ctx.createOscillator();
          const flt = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t + offset);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.8, t + offset + 0.11);
          flt.type = 'bandpass';
          flt.frequency.value = 1150 - idx * 95;
          flt.Q.value = 3.8;
          g.gain.setValueAtTime(0.001, t + offset);
          g.gain.linearRampToValueAtTime(0.12 * vol, t + offset + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
          osc.connect(flt);
          flt.connect(g);
          this.connectPanned(g, pan);
          osc.start(t + offset);
          osc.stop(t + offset + 0.13);
        });
        break;
      }

      case 'hit_slam': {
        // Heavy wooden rolling-pin impact + ear-ringing sub thud
        this.playNoiseBurst(0.32, 110, 0.7, vol * 1.0, 0, 'lowpass');
        this.playNoiseBurst(0.09, 680, 1.5, vol * 0.65, 0, 'bandpass');
        const sub = this.ctx.createOscillator();
        const subG = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(118, t);
        sub.frequency.exponentialRampToValueAtTime(30, t + 0.34);
        subG.gain.setValueAtTime(0.45 * vol, t);
        subG.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        sub.connect(subG);
        subG.connect(this.masterGain);
        sub.start(t);
        sub.stop(t + 0.4);
        break;
      }

      case 'wake_gasp': {
        // Bedsheet rustle + sharp intake breath on waking in Master Bedroom
        this.playNoiseBurst(0.55, 420, 1.4, vol * 0.28, 0, 'bandpass');
        const breath = this.ctx.createBufferSource();
        breath.buffer = this.noiseBuffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(480, t + 0.08);
        flt.frequency.exponentialRampToValueAtTime(1250, t + 0.42);
        flt.Q.value = 2.1;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t + 0.08);
        g.gain.linearRampToValueAtTime(0.24 * vol, t + 0.22);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
        breath.connect(flt);
        flt.connect(g);
        g.connect(this.masterGain);
        breath.start(t + 0.08, Math.random() * 0.8, 0.52);
        break;
      }

      case 'flashlight_click': {
        this.playNoiseBurst(0.032, 2400, 4.2, vol * 0.42, 0, 'bandpass');
        break;
      }

      case 'crouch_rustle': {
        this.playNoiseBurst(0.16, 360, 1.7, vol * 0.26, 0, 'bandpass');
        break;
      }

      case 'wood_groan': {
        this.playWoodGroan(vol);
        break;
      }

      case 'drawer_open':
      case 'drawer_close': {
        this.playNoiseBurst(0.24, cue.type === 'drawer_open' ? 310 : 210, 1.8, vol * 0.48, pan, 'bandpass');
        this.playNoiseBurst(0.12, 120, 1.2, vol * 0.34, pan, 'lowpass');
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(cue.type === 'drawer_open' ? 115 : 155, t);
        osc.frequency.exponentialRampToValueAtTime(cue.type === 'drawer_open' ? 185 : 82, t + 0.21);
        g.gain.setValueAtTime(0.16 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
        osc.connect(g);
        this.connectPanned(g, pan);
        osc.start(t);
        osc.stop(t + 0.24);
        break;
      }

      case 'dig_dirt': {
        this.playNoiseBurst(0.28, 360, 1.1, vol * 0.72, 0, 'lowpass');
        this.playNoiseBurst(0.18, 1250, 1.4, vol * 0.36, 0, 'bandpass');
        break;
      }

      case 'bear_trap_snap': {
        // Sharp heavy iron jaw clamp + metallic ring + low thud
        this.playNoiseBurst(0.08, 2200, 3.2, vol * 1.0, pan, 'bandpass');
        this.playNoiseBurst(0.16, 420, 1.2, vol * 0.9, pan, 'lowpass');
        [890, 1460, 2110].forEach((freq, i) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = i === 0 ? 'sawtooth' : 'square';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + 0.32);
          g.gain.setValueAtTime(0.09 * vol, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
          osc.connect(g);
          this.connectPanned(g, pan);
          osc.start(t);
          osc.stop(t + 0.36);
        });
        break;
      }

      case 'bear_trap_open': {
        this.playNoiseBurst(0.14, 1500, 2.8, vol * 0.45, pan, 'bandpass');
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(340, t + 0.16);
        g.gain.setValueAtTime(0.12 * vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g);
        this.connectPanned(g, pan);
        osc.start(t);
        osc.stop(t + 0.2);
        break;
      }

      case 'granny_heard': {
        // Low ominous floorboard groan + distant breathy "I hear you" motif
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(165, t);
        osc.frequency.exponentialRampToValueAtTime(98, t + 0.55);
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 340;
        flt.Q.value = 2.6;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14 * vol, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
        osc.connect(flt);
        flt.connect(g);
        this.connectPanned(g, pan);
        osc.start(t);
        osc.stop(t + 0.65);
        this.playNoiseBurst(0.28, 220, 1.8, vol * 0.22, pan, 'lowpass');
        break;
      }

      case 'escape_win': {
        // Relief dawn chord
        [261.6, 329.6, 392.0, 523.2].forEach((freq, idx) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(0.001, t + idx * 0.08);
          g.gain.linearRampToValueAtTime(0.1 * vol, t + idx * 0.08 + 0.15);
          g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(t + idx * 0.08);
          osc.stop(t + 2.2);
        });
        break;
      }
    }
  }

  public dispose(): void {
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup failures
    }
    this.ctx = null;
    this.initialized = false;
  }
}
