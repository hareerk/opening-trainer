import { describe, expect, it, vi } from 'vitest';
import { FakeChessEngine } from '../domain/fakeEngine';
import { START_FEN } from '../domain/fen';
import { createLazyEngine } from './lazyEngine';

function setup() {
  const fake = new FakeChessEngine();
  const load = vi.fn(async () => ({ createStockfishEngine: () => fake }));
  return { fake, load, engine: createLazyEngine(load) };
}

describe('createLazyEngine', () => {
  it('loads nothing until it is used', () => {
    const { load } = setup();
    expect(load).not.toHaveBeenCalled();
  });

  it('loads once, on init, and delegates to the real engine', async () => {
    const { fake, load, engine } = setup();
    await Promise.all([engine.init(), engine.init()]);
    const move = await engine.getBestMove(START_FEN, { movetimeMs: 10 });
    expect(load).toHaveBeenCalledTimes(1);
    expect(fake.initCount).toBe(2);
    expect(move.bestMove).not.toBeNull();
  });

  it('disposing before use never loads the engine', async () => {
    const { load, engine } = setup();
    await engine.dispose();
    expect(load).not.toHaveBeenCalled();
    await expect(engine.init()).rejects.toThrow();
  });

  it('disposes the real engine once, however often it is called', async () => {
    const { fake, engine } = setup();
    await engine.init();
    await engine.dispose();
    await engine.dispose();
    expect(fake.disposeCount).toBe(1);
  });

  it('surfaces a failed load and tries again on the next use', async () => {
    const fake = new FakeChessEngine();
    let attempts = 0;
    const engine = createLazyEngine(async () => {
      attempts++;
      if (attempts === 1) throw new Error('offline');
      return { createStockfishEngine: () => fake };
    });
    await expect(engine.init()).rejects.toThrow('offline');
    await engine.init();
    expect(attempts).toBe(2);
  });
});
