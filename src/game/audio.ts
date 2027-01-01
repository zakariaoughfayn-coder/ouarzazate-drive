import type { SurfaceType } from '../shared/types';
import type { VehicleSpec } from './constants';

export class DrivingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private tireSource: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  private muted = false;
  private initialized = false;
  private lastBlinkerTick = 0;
  private lastWiperPhase = 0;

  private ensureInit(): void {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx();
    } catch {
      return;
    }
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Engine layered synth (sub rumble + harmonic sawtooth + triangle body)
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 320;
    engFilter.Q.value = 2.4;

    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;
    engFilter.connect(engGain);
    engGain.connect(master);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 65;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 130;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 42;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.36;

    osc1.connect(engFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(engFilter);
    sub.connect(subGain);
    subGain.connect(engFilter);

    osc1.start();
    osc2.start();
    sub.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineSub = sub;
    this.engineFilter = engFilter;
    this.engineGain = engGain;

    // Shared noise buffer for wind & tires
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.0;
    }

    // Wind noise
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windSource = windSrc;
    this.windFilter = windFilter;
    this.windGain = windGain;

    // Tire screech / gravel crunch
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuffer;
    tireSrc.loop = true;
    const tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1150;
    tireFilter.Q.value = 3.2;
    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter);
    tireFilter.connect(tireGain);
    tireGain.connect(master);
    tireSrc.start();
    this.tireSource = tireSrc;
    this.tireFilter = tireFilter;
    this.tireGain = tireGain;

    // Dual-tone automotive horn
    const hGain = ctx.createGain();
    hGain.gain.value = 0;
    hGain.connect(master);
    const h1 = ctx.createOscillator();
    h1.type = 'sawtooth';
    h1.frequency.value = 392;
    const h2 = ctx.createOscillator();
    h2.type = 'sawtooth';
    h2.frequency.value = 493.88;
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'lowpass';
    hFilter.frequency.value = 1200;
    h1.connect(hFilter);
    h2.connect(hFilter);
    hFilter.connect(hGain);
    h1.start();
    h2.start();
    this.hornOsc1 = h1;
    this.hornOsc2 = h2;
    this.hornGain = hGain;

    this.initialized = true;
  }

  public unlock(): void {
    this.ensureInit();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  public update(params: {
    active: boolean;
    spec: VehicleSpec;
    rpm: number;
    throttle: number;
    speedKmh: number;
    drift: number;
    surface: SurfaceType;
    isCockpit: boolean;
    horn: boolean;
    blinkerOn: boolean;
    blinkerActive: boolean;
    wipers: boolean;
    justShifted: boolean;
    time: number;
  }): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1, params.rpm / params.spec.maxRpm));
    const baseFreq = (42 + rpmNorm * 145) * params.spec.enginePitch;
    const cabinMuffle = params.isCockpit ? 0.62 : 1.0;

    if (this.engineOsc1 && this.engineOsc2 && this.engineSub && this.engineFilter && this.engineGain) {
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
      const secondRatio = params.spec.engineTimbre === 'flat6' ? 1.5 : params.spec.engineTimbre === 'v8' ? 2.0 : 1.33;
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * secondRatio, now, 0.04);
      this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(
        (220 + rpmNorm * 1100 + params.throttle * 420) * cabinMuffle,
        now,
        0.06
      );
      this.engineGain.gain.setTargetAtTime(
        (0.08 + rpmNorm * 0.14 + params.throttle * 0.12) * (params.isCockpit ? 0.72 : 1.0),
        now,
        0.05
      );
    }

    // Wind rush scaling smoothly with speed
    const spdNorm = Math.min(1, Math.abs(params.speedKmh) / 180);
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime((220 + spdNorm * 820) * cabinMuffle, now, 0.08);
      this.windGain.gain.setTargetAtTime(spdNorm * spdNorm * 0.34 * cabinMuffle, now, 0.08);
    }

    // Tire screech (asphalt) vs gravel/sand hiss
    if (this.tireFilter && this.tireGain) {
      const isOffroad = params.surface === 'sand' || params.surface === 'piste' || params.surface === 'rock';
      if (isOffroad) {
        const gravelVol = Math.min(0.28, (Math.abs(params.speedKmh) / 90) * 0.14 + params.drift * 0.18);
        this.tireFilter.frequency.setTargetAtTime(480 + spdNorm * 350, now, 0.06);
        this.tireFilter.Q.setTargetAtTime(0.85, now, 0.06);
        this.tireGain.gain.setTargetAtTime(gravelVol * cabinMuffle, now, 0.05);
      } else {
        const screechVol = params.drift > 0.24 ? Math.min(0.24, (params.drift - 0.24) * 0.38) : 0;
        this.tireFilter.frequency.setTargetAtTime(1450 + params.drift * 480, now, 0.05);
        this.tireFilter.Q.setTargetAtTime(5.2, now, 0.05);
        this.tireGain.gain.setTargetAtTime(screechVol * cabinMuffle, now, 0.04);
      }
    }

    // Horn
    if (this.hornGain) {
      this.hornGain.gain.setTargetAtTime(params.horn ? 0.16 : 0, now, 0.02);
    }

    // Blinker tick-tock click
    if (params.blinkerActive) {
      const tickIdx = Math.floor(params.time * 3.0);
      if (tickIdx !== this.lastBlinkerTick) {
        this.lastBlinkerTick = tickIdx;
        this.playClick(tickIdx % 2 === 0 ? 780 : 620, 0.06);
      }
    }

    // Wiper rubber swipe sound
    if (params.wipers) {
      const phase = Math.floor(params.time * 1.46);
      if (phase !== this.lastWiperPhase) {
        this.lastWiperPhase = phase;
        this.playClick(260, 0.035);
      }
    }

    if (params.justShifted) {
      this.playShiftThump();
    }
  }

  private playClick(freq: number, vol: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private playShiftThump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playInviteChime(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.075);
      gain.gain.setValueAtTime(0.001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.36);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSub?.stop();
      this.windSource?.stop();
      this.tireSource?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.initialized = false;
  }
}
