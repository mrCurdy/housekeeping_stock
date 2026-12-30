import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudio } from './fakeAudio';
import { createPlayer, type Sound } from './sound';

beforeEach(() => {
  FakeAudio.made = [];
  vi.stubGlobal('AudioContext', FakeAudio);
});
afterEach(() => vi.unstubAllGlobals());

const SOUNDS: Sound[] = ['move', 'rotate', 'line', 'fire', 'eat', 'crash', 'over'];

describe('sound player', () => {
  it('makes no context and plays nothing until it is unlocked', () => {
    const player = createPlayer();
    SOUNDS.forEach((name) => player.play(name));
    player.resume();
    player.close();
    expect(FakeAudio.made).toHaveLength(0);
  });

  it('plays a different tune for every sound, on one context', () => {
    const player = createPlayer();
    player.unlock();
    player.unlock();
    const tunes = SOUNDS.map((name) => {
      const notes = FakeAudio.made[0]!.notes;
      const from = notes.length;
      player.play(name);
      return notes.slice(from).join();
    });
    expect(FakeAudio.made).toHaveLength(1);
    expect(tunes.every(Boolean)).toBe(true);
    expect(new Set(tunes).size).toBe(SOUNDS.length);
  });

  it('resumes a suspended context and releases it on close', () => {
    const player = createPlayer();
    player.unlock();
    const context = FakeAudio.made[0]!;
    context.state = 'suspended';
    player.resume();
    expect(context.resumed).toBe(1);
    player.close();
    expect(context.closed).toBe(true);
    player.play('move');
    expect(context.notes).toEqual([]);
  });

  it('stays silent where there is no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    const player = createPlayer();
    expect(() => {
      player.unlock();
      player.play('line');
      player.close();
    }).not.toThrow();
  });
});
