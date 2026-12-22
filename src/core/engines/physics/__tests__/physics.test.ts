import { describe, it, expect } from 'vitest';
import { createSlowMo, triggerSlowMo, tickSlowMo, isSlowMo, PHYSICS_ENGINE_VERSION } from '../index';

describe('Движок B (физика)', () => {
  it('экспортирует версию', () => {
    expect(PHYSICS_ENGINE_VERSION).toBe('B');
  });

  it('slow-mo: триггер, активность и масштаб времени', () => {
    const s = createSlowMo(0.3);
    expect(isSlowMo(s)).toBe(false);
    expect(tickSlowMo(s, 1 / 60)).toBe(1);

    triggerSlowMo(s, 0.6);
    expect(isSlowMo(s)).toBe(true);
    expect(tickSlowMo(s, 0.2)).toBe(0.3); // ещё активно

    tickSlowMo(s, 0.5); // истекло
    expect(isSlowMo(s)).toBe(false);
    expect(tickSlowMo(s, 1 / 60)).toBe(1);
  });
});
