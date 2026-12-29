/**
 * 100% Procedural Web Audio API Billiards Foley Studio (Zero External MP3/WAV Files)
 *
 * Synthesizes:
 * - Phenolic Aramith ball-to-ball clacks (high-Q multi-band resonant modes at 2.6kHz–5.4kHz + sharp transient)
 * - Cue leather tip thump (soft touch -> explosive break) & sharp dry Miscue screech
 * - Continuous felt rolling rumble modulated smoothly by aggregate ball rolling velocity
 * - Vulcanized rubber cushion thud (low-mid damped resonance)
 * - Pocket leather rattle & ball drop into pocket net / return track
 * - Chalking ritual grit noise (bandpass filtered brush strokes)
 * - Shot Clock final-5-seconds tension tick
 * - Polite tournament arena applause for frame wins & high runs
 */

import { PhysicsEvent } from '../core/physicsEngine';

export class BilliardsFoleyEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous rolling sound nodes
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private rollSource: AudioBufferSourceNode | null = null;

  public muted = false;
  public volume = 0.78;
  private lastBallClickTime = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
        this.initRollingBed();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private initRollingBed(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.rollSource = src;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  /** Update smooth felt rolling noise proportional to total rolling speed */
  public updateRollingSpeed(totalSpeed: number): void {
    if (!this.ctx || !this.rollGain || !this.rollFilter) return;
    if (this.muted || totalSpeed < 0.05) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const clamped = Math.min(1, totalSpeed / 12);
    this.rollGain.gain.setTargetAtTime(clamped * 0.075, this.ctx.currentTime, 0.04);
    this.rollFilter.frequency.setTargetAtTime(140 + clamped * 290, this.ctx.currentTime, 0.05);
  }

  /** Route physics engine events directly to synthesized foley */
  public playPhysicsEvent(ev: PhysicsEvent): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    switch (ev.type) {
      case 'cue_hit':
        this.playCueStrike(ev.speed);
        break;
      case 'miscue':
        this.playMiscue();
        break;
      case 'ball_ball':
        this.playPhenolicBallClick(ev.speed);
        break;
      case 'cushion':
        this.playCushionThud(ev.speed);
        break;
      case 'pocket_jaw':
        this.playPocketJawRattle(ev.speed);
        break;
      case 'pocket_drop':
        this.playPocketDrop(ev.speed);
        break;
    }
  }

  /** High-Q multi-band phenolic resin clack (2.6kHz - 5.4kHz) */
  public playPhenolicBallClick(speed: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Slight micro-throttle on massive 15-ball break clusters to avoid clipping
    if (now - this.lastBallClickTime < 0.008 && speed < 1.2) return;
    this.lastBallClickTime = now;

    const norm = Math.min(1, Math.max(0.06, speed / 5.5));
    const gainLevel = Math.pow(norm, 0.85) * 0.65;

    // 1. Short crisp impulse burst filtered through 3 high-Q phenolic modal bands
    const modes = [2680, 3920, 5240];
    const jitter = 0.96 + Math.random() * 0.08;

    for (let i = 0; i < modes.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(modes[i] * jitter * (0.94 + norm * 0.1), now);
      osc.frequency.exponentialRampToValueAtTime(modes[i] * jitter * 0.86, now + 0.018);

      const g = this.ctx.createGain();
      const bandWeight = i === 0 ? 0.55 : i === 1 ? 0.35 : 0.22;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainLevel * bandWeight, now + 0.0009);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016 + i * 0.004);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.025);
    }

    // 2. Crisp contact click transient (bandpass noise)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3600 + norm * 1400;
    bp.Q.value = 4.5;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(gainLevel * 0.8, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.011);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.015);
  }

  /** Leather cue tip impact ("Póc / Bụp") */
  public playCueStrike(speed: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.1, speed / 6.5));

    // Low wooden shaft punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + norm * 160, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.048);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45 * norm + 0.08, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);

    // Tip crisp leather snap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350 + norm * 900;
    bp.Q.value = 2.2;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32 * norm + 0.06, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 1.1, 0.03);
  }

  /** Dry harsh tip slip sound ("Tạch cơ!") */
  public playMiscue(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.065);

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1850;
    hp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Warm rubber cushion thud */
  public playCushionThud(speed: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.08, speed / 5.0));

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132 + norm * 42, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38 * norm, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** Leather pocket jaw rattle */
  public playPocketJawRattle(speed: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.1, speed / 4.0));

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 + norm * 90, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.05);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24 * norm, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Ball dropping into pocket net & rolling down return rail ("Lọc cọc") */
  public playPocketDrop(speed: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.25, speed / 4.0));

    // Double muffled drop knock
    const offsets = [0, 0.09, 0.19];
    const freqs = [180, 145, 118];
    const gains = [0.34 * norm, 0.24 * norm, 0.14 * norm];

    offsets.forEach((off, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + off;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], t);
      osc.frequency.exponentialRampToValueAtTime(64, t + 0.065);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(gains[i], t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  /** Realistic chalk rubbing ("Sột-soạt" gritty brush strokes) */
  public playChalkRitual(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    for (let stroke = 0; stroke < 3; stroke++) {
      const start = now + stroke * 0.115;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + stroke * 220, start);
      bp.Q.value = 2.6;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.095);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(start, stroke * 0.3, 0.1);
    }
  }

  /** Tense Shot Clock final-5-seconds tick */
  public playShotClockTick(secondsLeft: number): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(secondsLeft <= 2 ? 1240 : 880, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Subtle tactile wooden detent click as direct stroke crosses 25% / 50% / 75% / 100% */
  public playStrokeNotch(percent: number): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 480 + (percent / 100) * 340;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.022);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(percent >= 100 ? 0.095 : 0.06, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Soft muffled abort click when player safely cancels a charged shot */
  public playStrokeCancel(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.065);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Polite championship tournament applause */
  public playArenaApplause(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Layer staggered bandpass claps over 1.7s
    for (let i = 0; i < 18; i++) {
      const start = now + (i / 18) * 1.1 + Math.random() * 0.14;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950 + Math.random() * 900;
      bp.Q.value = 1.6;

      const env = this.ctx.createGain();
      const swell = Math.sin(((i + 1) / 19) * Math.PI);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.055 * swell, start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.18 + Math.random() * 0.12);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.masterGain);
      src.start(start, Math.random() * 1.4, 0.35);
    }
  }

  public dispose(): void {
    try {
      this.rollSource?.stop();
      this.rollSource?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.masterGain = null;
    this.rollGain = null;
    this.rollFilter = null;
    this.rollSource = null;
  }
}
