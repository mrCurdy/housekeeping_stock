/** The device's beeps, synthesized with Web Audio (no audio files). */
export type Sound = 'move' | 'rotate' | 'line' | 'fire' | 'eat' | 'crash' | 'over';

/** Notes played one after another: pitch (Hz) and length (s). */
const TUNES: Record<Sound, readonly (readonly [hz: number, seconds: number])[]> = {
  move: [[440, 0.03]],
  rotate: [[660, 0.04]],
  line: [
    [523, 0.06],
    [784, 0.06],
    [1047, 0.09],
  ],
  fire: [
    [880, 0.03],
    [220, 0.05],
  ],
  eat: [
    [784, 0.03],
    [1175, 0.04],
  ],
  crash: [
    [196, 0.06],
    [131, 0.12],
  ],
  over: [
    [392, 0.14],
    [294, 0.14],
    [196, 0.3],
  ],
};

/** Square waves are loud. */
const VOLUME = 0.08;

export interface Player {
  /** Call from a button press only: browsers let a context start there, and nowhere else. */
  unlock(): void;
  /** Silent until unlocked. */
  play(sound: Sound): void;
  /** Wakes a context the browser has suspended; it never makes one. */
  resume(): void;
  /** Releases the context. */
  close(): void;
}

export function createPlayer(): Player {
  let context: AudioContext | null = null;
  const resume = () => {
    if (context && context.state !== 'running') void context.resume().catch(() => {});
  };
  return {
    resume,
    unlock() {
      try {
        context ??= new AudioContext();
      } catch {
        return; // no Web Audio: the game stays silent
      }
      resume();
    },
    play(sound) {
      if (!context) return;
      let at = context.currentTime;
      for (const [hz, seconds] of TUNES[sound]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'square';
        oscillator.frequency.setValueAtTime(hz, at);
        gain.gain.setValueAtTime(VOLUME, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + seconds);
        at += seconds;
      }
    },
    close() {
      void context?.close().catch(() => {});
      context = null;
    },
  };
}
