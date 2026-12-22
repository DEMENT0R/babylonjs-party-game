import { describe, it, expect } from 'vitest';
import { stepMovement, resolveCollisions, ARENA_ENGINE_VERSION, type ArenaBody } from '../index';

const DT = 1 / 60;

describe('Движок A (arena)', () => {
  it('экспортирует версию', () => {
    expect(ARENA_ENGINE_VERSION).toBe('A');
  });

  it('движение: ввод ускоряет, трение/лимит скорости работают', () => {
    const b: ArenaBody = { id: 'a', x: 0, y: 0, vx: 0, vy: 0 };
    const cfg = { accel: 20, maxSpeed: 5, friction: 1 };
    for (let i = 0; i < 60; i++) stepMovement([b], () => ({ x: 1, y: 0 }), cfg, DT);
    expect(b.x).toBeGreaterThan(0.5);
    expect(Math.hypot(b.vx, b.vy)).toBeLessThanOrEqual(5 + 1e-6);
  });

  it('столкновение: расталкивает без перекрытия и вызывает onContact', () => {
    const a: ArenaBody = { id: 'a', x: 0, y: 0, vx: 0, vy: 0 };
    const b: ArenaBody = { id: 'b', x: 0.5, y: 0, vx: 0, vy: 0 }; // перекрытие при radius 0.5
    const contacts: string[] = [];
    resolveCollisions([a, b], 0.5, (x, y) => contacts.push(`${x}-${y}`));
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(1 - 1e-6);
    expect(contacts).toContain('a-b');
  });
});
