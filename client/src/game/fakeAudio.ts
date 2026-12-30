/** Test double: counts the contexts and collects the notes (Hz) they were asked to play. */
export class FakeAudio {
  static made: FakeAudio[] = [];
  notes: number[] = [];
  state = 'running';
  currentTime = 0;
  destination = {};
  resumed = 0;
  closed = false;

  constructor() {
    FakeAudio.made.push(this);
  }

  resume() {
    this.resumed++;
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.closed = true;
    return Promise.resolve();
  }

  createOscillator() {
    return {
      type: 'sine',
      frequency: { setValueAtTime: (hz: number) => this.notes.push(hz) },
      connect: (node: unknown) => node,
      start: () => {},
      stop: () => {},
    };
  }

  createGain() {
    return {
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: (node: unknown) => node,
    };
  }
}
