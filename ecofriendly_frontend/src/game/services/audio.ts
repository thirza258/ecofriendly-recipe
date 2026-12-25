import { useSettingsStore } from "../stores/settingsStore";

const MUSIC_URL = `${import.meta.env.BASE_URL}audio/cozy-ember.mp3`;
export const MUSIC_TITLE = "Cozy Ember";
export const MUSIC_CREDIT = "an original DinnerBits waltz";

type SfxName =
  | "click"
  | "pop"
  | "remove"
  | "startCook"
  | "ready"
  | "serve"
  | "perfect"
  | "coin"
  | "error"
  | "customer"
  | "upgrade"
  | "dayEnd"
  | "achievement"
  | "talk";

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicLoadPromise: Promise<AudioBuffer> | null = null;
  private musicGeneration = 0;
  private started = false;
  private musicStep = 0;
  private unlocked = false;

  ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.musicBus = this.ctx.createGain();
        this.musicBus.connect(this.master);
        this.applyVolumes();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  applyVolumes() {
    const { masterVolume, musicVolume, sfxVolume } = useSettingsStore.getState();
    if (this.master) this.master.gain.value = masterVolume;
    if (this.musicBus) this.musicBus.gain.value = musicVolume * 0.62;
    if (this.sfxBus) this.sfxBus.gain.value = sfxVolume;
  }

  unlock() {
    if (this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    this.applyVolumes();
    this.startMusic();
  }

  private tone({
    frequency,
    duration = 0.12,
    type = "triangle",
    gain = 0.16,
    when = 0,
    endFrequency,
    bus = "sfx",
  }: {
    frequency: number;
    duration?: number;
    type?: OscillatorType;
    gain?: number;
    when?: number;
    endFrequency?: number;
    bus?: "sfx" | "music";
  }) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const targetBus = bus === "sfx" ? this.sfxBus : this.musicBus;
    if (!targetBus) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (endFrequency) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFrequency),
        start + duration,
      );
    }
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(targetBus);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise({
    duration = 0.4,
    gain = 0.05,
    frequency = 900,
  }: {
    duration?: number;
    gain?: number;
    frequency?: number;
  }) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    source.connect(filter);
    filter.connect(env);
    env.connect(this.sfxBus);
    source.start();
  }

  /** `pitch` gives every speaker their own voice. The other sounds ignore it. */
  play(name: SfxName, pitch = 1) {
    if (!this.unlocked) return;
    this.applyVolumes();
    switch (name) {
      case "click":
        this.tone({ frequency: 660, duration: 0.045, gain: 0.06, type: "square" });
        break;
      case "pop":
        this.tone({ frequency: 420, endFrequency: 880, duration: 0.09, gain: 0.12 });
        break;
      case "remove":
        this.tone({ frequency: 500, endFrequency: 260, duration: 0.08, gain: 0.08 });
        break;
      case "startCook":
        this.noise({ duration: 0.45, gain: 0.06, frequency: 1200 });
        this.tone({ frequency: 220, endFrequency: 330, duration: 0.18, gain: 0.06, type: "sine" });
        break;
      case "ready":
        this.tone({ frequency: 880, duration: 0.15, gain: 0.1 });
        this.tone({ frequency: 1320, duration: 0.22, gain: 0.09, when: 0.12 });
        break;
      case "serve":
        [523, 659, 784].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.22, gain: 0.09, when: index * 0.07 }),
        );
        break;
      case "perfect":
        [523, 659, 784, 1046, 1318].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.3, gain: 0.1, when: index * 0.08 }),
        );
        break;
      case "coin":
        this.tone({ frequency: 1046, duration: 0.09, gain: 0.07, type: "square" });
        this.tone({ frequency: 1568, duration: 0.12, gain: 0.06, type: "square", when: 0.07 });
        break;
      case "error":
        this.tone({ frequency: 220, endFrequency: 130, duration: 0.22, gain: 0.1, type: "sawtooth" });
        break;
      case "customer":
        this.tone({ frequency: 784, duration: 0.18, gain: 0.06 });
        this.tone({ frequency: 988, duration: 0.22, gain: 0.05, when: 0.12 });
        break;
      case "upgrade":
        [392, 523, 659, 784].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.25, gain: 0.08, when: index * 0.06 }),
        );
        break;
      case "dayEnd":
        [261, 329, 392, 523].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.8, gain: 0.055, type: "sine", when: index * 0.09 }),
        );
        break;
      case "achievement":
        [659, 784, 988, 1318].forEach((frequency, index) =>
          this.tone({ frequency, duration: 0.35, gain: 0.07, when: index * 0.11 }),
        );
        break;
      case "talk":
        this.tone({ frequency: 230 * pitch, endFrequency: 190 * pitch, duration: 0.04, gain: 0.035, type: "square" });
        break;
      default:
        break;
    }
  }

  startMusic() {
    if (this.started) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.started = true;
    void this.playRecordedMusic(ctx);
  }

  /**
   * Load and loop the original Cozy Ember waltz through the music bus. If the
   * asset cannot load or decode, fall back to the generative ambient loop.
   */
  private async playRecordedMusic(ctx: AudioContext) {
    const generation = ++this.musicGeneration;
    try {
      if (!this.musicLoadPromise) {
        this.musicLoadPromise = fetch(MUSIC_URL, { cache: "force-cache" })
          .then((response) => {
            if (!response.ok) throw new Error(`Music asset returned ${response.status}`);
            return response.arrayBuffer();
          })
          .then((data) => ctx.decodeAudioData(data));
      }
      const buffer = await this.musicLoadPromise;
      if (
        !this.started ||
        generation !== this.musicGeneration ||
        !this.musicBus
      ) {
        return;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;
      source.connect(this.musicBus);
      source.start();
      this.musicSource = source;
    } catch {
      this.musicLoadPromise = null;
      if (this.started && generation === this.musicGeneration) {
        this.startGenerativeMusic();
      }
    }
  }

  private startGenerativeMusic() {
    if (this.musicTimer !== null || !this.musicBus) return;
    const playStep = () => {
      if (!this.musicBus) return;
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
      const step = this.musicStep++;
      const chordRoot = scale[step % 4 === 0 ? 0 : step % 4 === 1 ? 3 : step % 4 === 2 ? 4 : 2];
      this.tone({
        frequency: chordRoot / 2,
        duration: 3.4,
        gain: 0.028,
        type: "sine",
        bus: "music",
      });
      this.tone({
        frequency: chordRoot * 1.5,
        duration: 3.0,
        gain: 0.016,
        type: "sine",
        bus: "music",
        when: 0.08,
      });
      if (step % 2 === 0) {
        const note = scale[(step * 3 + 2) % scale.length];
        this.tone({
          frequency: note,
          duration: 1.2,
          gain: 0.022,
          type: "triangle",
          bus: "music",
          when: 0.4,
        });
      }
      if (step % 8 === 3) {
        this.tone({
          frequency: scale[(step + 5) % scale.length] * 2,
          duration: 0.5,
          gain: 0.012,
          type: "sine",
          bus: "music",
          when: 1.2,
        });
      }
    };
    playStep();
    this.musicTimer = window.setInterval(playStep, 2400);
  }

  stopMusic() {
    this.musicGeneration += 1;
    this.started = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // The source may already be stopped; nothing to do.
      }
      this.musicSource.disconnect();
      this.musicSource = null;
    }
  }

  setMuted(muted: boolean) {
    if (!this.ctx || !this.master) return;
    this.master.gain.value = muted ? 0 : useSettingsStore.getState().masterVolume;
  }
}

export const audio = new AudioEngine();

export function unlockAudio() {
  audio.unlock();
}

export function playSfx(...sound: Parameters<AudioEngine["play"]>) {
  audio.play(...sound);
}

export function refreshAudioVolumes() {
  audio.applyVolumes();
}