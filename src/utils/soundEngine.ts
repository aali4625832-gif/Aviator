const AVIATOR_MUSIC_SRC = '/assets/aistudio/u_o0a9yfwhsr-aviator-music-394813_5db91892.mp3';

class AviatorSoundEngine {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio(AVIATOR_MUSIC_SRC);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.6;
      this.audio = el;
    }
    return this.audio;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlockAndStartMusic() {
    if (this.muted) return;
    const el = this.ensureAudio();
    if (el && el.paused) {
      el.muted = false;
      el.play().catch(() => {});
    }
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    const el = this.ensureAudio();
    if (el) {
      el.muted = muted;
      if (muted) {
        el.pause();
      } else {
        el.play().catch(() => {});
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startBackgroundMusic() {
    if (this.muted) return;
    const el = this.ensureAudio();
    if (el && el.paused) {
      el.muted = false;
      el.play().catch(() => {});
    }
  }

  public stopBackgroundMusic() {
    if (this.audio) {
      this.audio.pause();
    }
  }

  public playTakeoff() {
    // Keep flight clean with the main Aviator soundtrack (no extra sounds)
  }

  public playCrash() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Briefly duck background music so the Flew Away! fly-by cuts through cleanly
    const musicEl = this.audio;
    if (musicEl && !musicEl.paused) {
      musicEl.volume = 0.25;
      window.setTimeout(() => {
        if (musicEl && !this.muted) {
          musicEl.volume = 0.6;
        }
      }, 750);
    }

    const now = ctx.currentTime;
    const dur = 0.78;

    // 1. Air / wind jet fly-by noise sweep (doppler effect)
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bandFilter = ctx.createBiquadFilter();
    bandFilter.type = 'bandpass';
    bandFilter.frequency.setValueAtTime(1450, now);
    bandFilter.frequency.exponentialRampToValueAtTime(150, now + dur);
    bandFilter.Q.value = 1.25;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bandFilter);
    bandFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.03);

    // 2. Warm descending propeller / turbine doppler tone
    const engOsc = ctx.createOscillator();
    const engFilter = ctx.createBiquadFilter();
    const engGain = ctx.createGain();

    engOsc.type = 'sawtooth';
    engOsc.frequency.setValueAtTime(240, now);
    engOsc.frequency.exponentialRampToValueAtTime(62, now + 0.68);

    engFilter.type = 'lowpass';
    engFilter.frequency.setValueAtTime(520, now);
    engFilter.frequency.exponentialRampToValueAtTime(110, now + 0.68);

    engGain.gain.setValueAtTime(0.001, now);
    engGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
    engGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    engOsc.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(ctx.destination);
    engOsc.start(now);
    engOsc.stop(now + 0.72);
  }
}

export const soundEngine = new AviatorSoundEngine();
