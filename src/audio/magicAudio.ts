import type { CameraFocus } from '../game/chapter2Data';
import type { GamePhase } from '../game/rules';

export interface ObservatoryAtmosphereProfile {
  phase: GamePhase;
  label: string;
  windGain: number;
  windFilterHz: number;
  windLfoHz: number;
  starShimmerGain: number;
  starIntervalMs: number;
  clockGain: number;
  clockIntervalMs: number;
}

export function getObservatoryAtmosphereProfile(
  phase: GamePhase,
  cameraFocus: CameraFocus = 'hall',
): ObservatoryAtmosphereProfile {
  let base: ObservatoryAtmosphereProfile;

  switch (phase) {
    case 'portal':
    case 'cafe_minsk':
      base = {
        phase,
        label: 'Ночной ветер у портала',
        windGain: 0.032,
        windFilterHz: 290,
        windLfoHz: 0.09,
        starShimmerGain: 0.026,
        starIntervalMs: 1180,
        clockGain: 0.024,
        clockIntervalMs: 960,
      };
      break;
    case 'cache1':
      base = {
        phase,
        label: 'Часовая башня и звёзды',
        windGain: 0.036,
        windFilterHz: 330,
        windLfoHz: 0.11,
        starShimmerGain: 0.032,
        starIntervalMs: 960,
        clockGain: 0.042,
        clockIntervalMs: 860,
      };
      break;
    case 'cache2':
      base = {
        phase,
        label: 'Переливы зала и сквозняк башни',
        windGain: 0.042,
        windFilterHz: 375,
        windLfoHz: 0.14,
        starShimmerGain: 0.04,
        starIntervalMs: 810,
        clockGain: 0.048,
        clockIntervalMs: 780,
      };
      break;
    case 'cache3':
      base = {
        phase,
        label: 'Предгрозовое дыхание башни',
        windGain: 0.048,
        windFilterHz: 435,
        windLfoHz: 0.17,
        starShimmerGain: 0.048,
        starIntervalMs: 650,
        clockGain: 0.056,
        clockIntervalMs: 680,
      };
      break;
    case 'victory':
      base = {
        phase,
        label: 'Сияние Патронуса',
        windGain: 0.024,
        windFilterHz: 245,
        windLfoHz: 0.07,
        starShimmerGain: 0.055,
        starIntervalMs: 600,
        clockGain: 0,
        clockIntervalMs: 1000,
      };
      break;
  }

  if (cameraFocus === 'room') {
    return {
      ...base,
      windGain: Number((base.windGain * 0.65).toFixed(4)),
      windFilterHz: Math.max(180, base.windFilterHz - 45),
      clockGain: Number((base.clockGain * 0.85).toFixed(4)),
    };
  }

  return base;
}

class MagicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private paused = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private crackleTimer: number | null = null;
  private hasStartedMusic = false;
  private ducked = false;

  // Observatory Atmosphere Layer ('атмосфера обсерватории')
  private currentPhase: GamePhase = 'portal';
  private currentFocus: CameraFocus = 'hall';
  private atmosphereActive = false;
  private atmosphereBusGain: GainNode | null = null;
  private windBuffer: AudioBuffer | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windLfoOsc: OscillatorNode | null = null;
  private windLfoGain: GainNode | null = null;
  private tickImpulseBuffer: AudioBuffer | null = null;
  private clockTimer: number | null = null;
  private clockTockToggle = false;
  private starTimer: number | null = null;
  private starStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.ducked ? 0.24 : 0.85;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getOrCreateWindBuffer(ctx: AudioContext): AudioBuffer {
    if (this.windBuffer && this.windBuffer.sampleRate === ctx.sampleRate) {
      return this.windBuffer;
    }
    const durationSec = 4;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered brown/pink-ish noise with seamless edge crossfade for wind gusts
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.035 * white) / 1.035;
      data[i] = lastOut * 2.8;
    }
    const fadeSamples = Math.floor(ctx.sampleRate * 0.25);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const head = data[i];
      const tail = data[length - fadeSamples + i];
      data[i] = head * t + tail * (1 - t);
      data[length - fadeSamples + i] = tail * t + head * (1 - t);
    }

    this.windBuffer = buffer;
    return buffer;
  }

  private getOrCreateTickImpulseBuffer(ctx: AudioContext): AudioBuffer {
    if (
      this.tickImpulseBuffer &&
      this.tickImpulseBuffer.sampleRate === ctx.sampleRate
    ) {
      return this.tickImpulseBuffer;
    }
    const length = Math.max(64, Math.floor(ctx.sampleRate * 0.022));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.22));
    }
    this.tickImpulseBuffer = buffer;
    return buffer;
  }

  public setAtmospherePhase(
    phase: GamePhase,
    cameraFocus: CameraFocus = this.currentFocus,
  ) {
    this.currentPhase = phase;
    this.currentFocus = cameraFocus;

    if (this.atmosphereActive) {
      this.applyAtmosphereProfile(1.1);
    }
  }

  private applyAtmosphereProfile(timeConstant = 1.1) {
    if (!this.ctx || !this.windFilter || !this.windGain || !this.windLfoOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    const profile = getObservatoryAtmosphereProfile(
      this.currentPhase,
      this.currentFocus,
    );

    this.windFilter.frequency.setTargetAtTime(
      profile.windFilterHz,
      now,
      timeConstant,
    );
    this.windGain.gain.setTargetAtTime(
      Math.max(0.0001, profile.windGain),
      now,
      timeConstant,
    );
    this.windLfoOsc.frequency.setTargetAtTime(
      profile.windLfoHz,
      now,
      timeConstant,
    );
  }

  public startAtmosphere() {
    this.atmosphereActive = true;
    if (this.muted || this.paused || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const profile = getObservatoryAtmosphereProfile(
      this.currentPhase,
      this.currentFocus,
    );

    if (!this.atmosphereBusGain) {
      this.atmosphereBusGain = ctx.createGain();
      this.atmosphereBusGain.gain.setValueAtTime(0.0001, now);
      this.atmosphereBusGain.connect(this.masterGain);
    }
    this.atmosphereBusGain.gain.setTargetAtTime(1.0, now, 0.9);

    // Continuous nocturnal tower wind loop
    if (!this.windSource) {
      const src = ctx.createBufferSource();
      src.buffer = this.getOrCreateWindBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(profile.windFilterHz, now);
      filter.Q.setValueAtTime(2.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.0001, profile.windGain), now);

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(profile.windLfoHz, now);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(135, now);

      lfoOsc.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.atmosphereBusGain);

      src.start(now);
      lfoOsc.start(now);

      this.windSource = src;
      this.windFilter = filter;
      this.windGain = gain;
      this.windLfoOsc = lfoOsc;
      this.windLfoGain = lfoGain;
    } else {
      this.applyAtmosphereProfile(1.1);
    }

    // Adaptive astronomical clock escapement tick-tock
    if (this.clockTimer === null) {
      const scheduleNextTick = () => {
        if (!this.atmosphereActive || this.muted || this.paused) {
          this.clockTimer = null;
          return;
        }
        const p = getObservatoryAtmosphereProfile(
          this.currentPhase,
          this.currentFocus,
        );
        if (p.clockGain > 0.0005) {
          this.playObservatoryClockTick(p.clockGain, this.clockTockToggle);
          this.clockTockToggle = !this.clockTockToggle;
        }
        this.clockTimer = window.setTimeout(
          scheduleNextTick,
          p.clockIntervalMs,
        );
      };
      this.clockTimer = window.setTimeout(
        scheduleNextTick,
        profile.clockIntervalMs,
      );
    }

    // Adaptive crystalline star shimmer chimes
    if (this.starTimer === null) {
      const scheduleNextStar = () => {
        if (!this.atmosphereActive || this.muted || this.paused) {
          this.starTimer = null;
          return;
        }
        const p = getObservatoryAtmosphereProfile(
          this.currentPhase,
          this.currentFocus,
        );
        if (p.starShimmerGain > 0.0005) {
          this.playStarShimmerGlint(p.starShimmerGain);
        }
        const jitter = 0.72 + Math.random() * 0.56;
        this.starTimer = window.setTimeout(
          scheduleNextStar,
          Math.round(p.starIntervalMs * jitter),
        );
      };
      this.starTimer = window.setTimeout(scheduleNextStar, 450);
    }
  }

  private teardownAtmosphereNodes() {
    if (this.clockTimer !== null) {
      window.clearTimeout(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.starTimer !== null) {
      window.clearTimeout(this.starTimer);
      this.starTimer = null;
    }
    if (this.windSource) {
      try {
        this.windSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.windSource.disconnect();
      this.windSource = null;
    }
    if (this.windLfoOsc) {
      try {
        this.windLfoOsc.stop();
      } catch {
        // Ignore already stopped oscillator
      }
      this.windLfoOsc.disconnect();
      this.windLfoOsc = null;
    }
    if (this.windLfoGain) {
      this.windLfoGain.disconnect();
      this.windLfoGain = null;
    }
    if (this.windFilter) {
      this.windFilter.disconnect();
      this.windFilter = null;
    }
    if (this.windGain) {
      this.windGain.disconnect();
      this.windGain = null;
    }
  }

  public stopAtmosphere(preserveActiveIntent = false) {
    if (!preserveActiveIntent) {
      this.atmosphereActive = false;
    }
    if (this.atmosphereBusGain && this.ctx) {
      this.atmosphereBusGain.gain.setTargetAtTime(
        0.0001,
        this.ctx.currentTime,
        0.12,
      );
    }
    this.teardownAtmosphereNodes();
  }

  private playObservatoryClockTick(volume: number, isTock: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.atmosphereBusGain || this.muted || this.paused) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getOrCreateTickImpulseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isTock ? 1680 : 2280, now);
    filter.Q.setValueAtTime(5.2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(volume * (isTock ? 0.85 : 1.0), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.atmosphereBusGain);
    src.start(now);

    // Subtle brass clockwork resonance ping
    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(isTock ? 790 : 980, now);
    pg.gain.setValueAtTime(Math.max(0.0002, volume * 0.28), now);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    ping.connect(pg);
    pg.connect(this.atmosphereBusGain);
    ping.start(now);
    ping.stop(now + 0.03);
  }

  private playStarShimmerGlint(volume: number) {
    const ctx = this.ctx;
    if (!ctx || !this.atmosphereBusGain || this.muted || this.paused) return;

    // Celestial high overtone notes in E-minor / G-major astronomical scale
    const starNotes = [
      1567.98, // G6
      1760.0, // A6
      1975.53, // B6
      2093.0, // C7
      2349.32, // D7
      2637.02, // E7
      2959.96, // F#7
      3135.96, // G7
    ];
    const baseFreq = starNotes[this.starStep % starNotes.length];
    this.starStep = (this.starStep + 3) % starNotes.length;

    const now = ctx.currentTime;
    const duration = 1.45 + Math.random() * 0.65;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * 1.004, now);

    const g2 = ctx.createGain();
    g2.gain.value = 0.45;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * 0.55, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.atmosphereBusGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  public setDucking(ducked: boolean) {
    this.ducked = ducked;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        ducked ? 0.24 : 0.85,
        this.ctx.currentTime,
        0.16,
      );
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0.0001 : this.ducked ? 0.24 : 0.85,
        this.ctx.currentTime,
        0.05,
      );
    }
    if (muted) {
      this.stopMusic();
      this.stopAtmosphere(true);
    } else if (!this.paused && this.atmosphereActive) {
      this.startAtmosphere();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.stopMusic();
      this.stopAtmosphere(true);
    } else if (!this.muted) {
      if (this.hasStartedMusic) {
        this.startMusic();
      }
      if (this.atmosphereActive) {
        this.startAtmosphere();
      }
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    slideToFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playCelestaNote(freq: number, volume = 0.045, duration = 1.2) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Fundamental bell tone + soft crystalline 2x harmonic overtone
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = ctx.createGain();
    g2.gain.value = 0.16;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  private playHarpPluck(freq: number, volume = 0.032) {
    this.playTone(freq, 0.9, 'triangle', volume, 0);
  }

  public startMusic() {
    this.hasStartedMusic = true;
    if (this.muted || this.paused || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.startAtmosphere();

    if (this.musicTimer !== null) return;

    // Gentle 3/4 whimsical celesta & harp waltz motif (original E-minor/G-major progression)
    const celestaMelody = [
      659.25, // E5
      783.99, // G5
      739.99, // F#5
      659.25, // E5
      987.77, // B5
      880.0, // A5
      739.99, // F#5
      659.25, // E5
      783.99, // G5
      739.99, // F#5
      587.33, // D5
      659.25, // E5
      493.88, // B4
      659.25, // E5
      783.99, // G5
      987.77, // B5
      880.0, // A5
      783.99, // G5
    ];

    const harpBass = [
      164.81, // E3
      246.94, // B3
      329.63, // E4
      196.0, // G3
      293.66, // D4
      392.0, // G4
      146.83, // D3
      220.0, // A3
      293.66, // D4
    ];

    const tickMusic = () => {
      if (this.muted || this.paused) return;
      const mFreq = celestaMelody[this.musicStep % celestaMelody.length];
      const hFreq = harpBass[this.musicStep % harpBass.length];
      this.playCelestaNote(mFreq, 0.032, 1.35);
      if (this.musicStep % 2 === 0) {
        this.playHarpPluck(hFreq, 0.022);
      }
      this.musicStep++;
    };

    tickMusic();
    this.musicTimer = window.setInterval(tickMusic, 620);

    if (this.crackleTimer === null) {
      this.crackleTimer = window.setInterval(() => {
        if (this.muted || this.paused || !this.ctx || !this.masterGain) return;
        const c = this.ctx;
        const bufferSize = Math.floor(c.sampleRate * 0.04);
        const buf = c.createBuffer(1, bufferSize, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
        }
        const src = c.createBufferSource();
        src.buffer = buf;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 1400;
        const g = c.createGain();
        g.gain.value = 0.014;
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start();
      }, 950);
    }
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
  }

  public playWaxSealBreak() {
    this.startMusic();
    this.playTone(190, 0.14, 'triangle', 0.09, 0, 95);
    this.playCelestaNote(783.99, 0.07, 0.8);
    this.playTone(1046.5, 0.45, 'sine', 0.06, 0.08);
    this.playTone(1318.5, 0.55, 'triangle', 0.055, 0.16);
  }

  public playHoverSpark() {
    const jitter = 0.96 + Math.random() * 0.08;
    this.playTone(920 * jitter, 0.11, 'sine', 0.022);
  }

  public playSelectArtifact() {
    this.startMusic();
    this.playTone(523.25, 0.2, 'triangle', 0.055, 0);
    this.playTone(659.25, 0.22, 'triangle', 0.05, 0.05);
    this.playTone(783.99, 0.28, 'sine', 0.045, 0.1);
  }

  public playSuccessChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.48, 'triangle', 0.07, idx * 0.065);
    });
  }

  public playWrongHint() {
    this.playTone(261.63, 0.22, 'sine', 0.05, 0, 220);
  }

  public playSortingFanfare() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.42, 'triangle', 0.065, idx * 0.075);
    });
  }

  public playLumosSpark(litCount: number) {
    const freqs = [659.25, 880, 1174.66];
    const base = freqs[Math.min(freqs.length - 1, Math.max(0, litCount - 1))];
    this.playCelestaNote(base, 0.075, 1.1);
    this.playTone(base * 1.5, 0.4, 'sine', 0.045, 0.05);
  }

  public playOwlArrival() {
    // Gentle magical owl chime + soft whistle
    this.playTone(587.33, 0.28, 'sine', 0.06, 0, 493.88);
    this.playTone(659.25, 0.36, 'sine', 0.055, 0.34, 587.33);
    this.playCelestaNote(1046.5, 0.05, 1.0);
  }

  public playPendantCharge(isSecond: boolean) {
    const base = isSecond ? 587.33 : 440;
    this.playTone(base, 0.55, 'sine', 0.075, 0, base * 1.5);
    this.playTone(base * 1.25, 0.55, 'triangle', 0.06, 0.08);
  }

  public playFireworkBurst() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Soft pop + shimmering sparkles
    this.playTone(210, 0.16, 'sine', 0.07, 0, 68);
    const sparkleNotes = [880, 1046.5, 1318.5, 1567.98];
    sparkleNotes.forEach((f, idx) => {
      this.playTone(
        f * (0.95 + Math.random() * 0.1),
        0.38,
        'sine',
        0.035,
        0.03 + idx * 0.035,
      );
    });

    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playVictoryFanfare() {
    const fanfare = [
      { f: 493.88, d: 0.25, t: 0 },
      { f: 659.25, d: 0.3, t: 0.14 },
      { f: 783.99, d: 0.26, t: 0.34 },
      { f: 739.99, d: 0.22, t: 0.5 },
      { f: 659.25, d: 0.35, t: 0.66 },
      { f: 987.77, d: 0.48, t: 0.92 },
      { f: 880.0, d: 0.65, t: 1.22 },
      { f: 1174.66, d: 1.0, t: 1.5 },
    ];
    for (const n of fanfare) {
      this.playTone(n.f, n.d, 'triangle', 0.08, n.t);
      this.playTone(n.f * 0.5, n.d, 'sine', 0.045, n.t);
    }
  }

  public playCauldronBubble() {
    this.startMusic();
    // Ascending whimsical cauldron pops + crystal shimmer
    const pops = [
      { start: 220, end: 440, d: 0.11, t: 0 },
      { start: 295, end: 610, d: 0.12, t: 0.08 },
      { start: 340, end: 720, d: 0.13, t: 0.16 },
      { start: 420, end: 880, d: 0.14, t: 0.25 },
    ];
    for (const p of pops) {
      this.playTone(p.start, p.d, 'sine', 0.055, p.t, p.end);
    }
    this.playCelestaNote(1046.5, 0.045, 0.9);
  }

  public playPortraitChime() {
    this.startMusic();
    this.playTone(392.0, 0.24, 'triangle', 0.055, 0);
    this.playTone(493.88, 0.28, 'triangle', 0.05, 0.06);
    this.playCelestaNote(783.99, 0.05, 0.85);
  }

  public playDobbySnap() {
    this.startMusic();
    // Crisp house-elf finger snap + cheerful celesta sparkle
    this.playTone(1480, 0.055, 'triangle', 0.085, 0, 520);
    this.playTone(2350, 0.04, 'sine', 0.05, 0.015, 980);
    this.playCelestaNote(1174.66, 0.065, 0.75);
    this.playTone(1567.98, 0.35, 'sine', 0.045, 0.09);
  }

  public playSnitchCatch() {
    this.startMusic();
    const glitter = [1046.5, 1318.51, 1567.98, 1975.53, 2093.0, 2637.02];
    glitter.forEach((freq, i) => {
      this.playTone(freq, 0.36, 'triangle', 0.06, i * 0.045);
    });
    this.playCelestaNote(2093.0, 0.065, 1.15);
  }

  public playPeevesLaugh() {
    this.startMusic();
    // Playful mischievous poltergeist chuckle notes
    const cackle = [622.25, 554.37, 659.25, 523.25, 739.99];
    cackle.forEach((freq, i) => {
      this.playTone(freq, 0.14, 'triangle', 0.048, i * 0.09, freq * 0.84);
    });
  }

  public playPeevesBanish() {
    this.startMusic();
    this.playTone(440, 0.24, 'sine', 0.06, 0, 1244.5);
    this.playTone(587.33, 0.32, 'triangle', 0.055, 0.07);
    this.playTone(880, 0.42, 'sine', 0.055, 0.14);
    this.playCelestaNote(1318.51, 0.06, 0.9);
  }

  public playOwlPostChime() {
    this.startMusic();
    this.playTone(698.46, 0.26, 'sine', 0.048, 0, 587.33);
    this.playTone(880.0, 0.34, 'sine', 0.045, 0.22, 783.99);
    this.playCelestaNote(1318.51, 0.05, 0.95);
  }

  public playPigmanInteract() {
    this.startMusic();
    // Low playful snort + heavy iron shield clank + brass chime
    this.playTone(135, 0.14, 'sawtooth', 0.045, 0, 108);
    this.playTone(165, 0.12, 'triangle', 0.04, 0.1, 130);
    this.playTone(440, 0.2, 'triangle', 0.042, 0.18, 523.25);
  }

  public playGoblinGateUnlock() {
    this.startMusic();
    // Keyhole click -> ancient stone rumble -> luminous vault unlock chord
    this.playTone(1174.66, 0.12, 'triangle', 0.07, 0);
    this.playTone(1567.98, 0.16, 'triangle', 0.06, 0.08);
    this.playTone(98, 0.65, 'sawtooth', 0.05, 0.16, 72);
    this.playTone(146.83, 0.58, 'triangle', 0.055, 0.2, 110);
    this.playCelestaNote(783.99, 0.065, 1.15);
    this.playCelestaNote(1046.5, 0.065, 1.3);
    this.playTone(1318.51, 0.55, 'sine', 0.06, 0.32);
  }
}

export const magicAudio = new MagicAudioEngine();
