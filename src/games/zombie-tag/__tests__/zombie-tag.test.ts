import { describe, it, expect } from 'vitest';
import { ZombieLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const DT = 1 / 60;

function tickN(logic: ZombieLogic, n: number, inputs?: Record<string, [number, number]>): void {
  for (let i = 0; i < n; i++) {
    if (inputs) {
      for (const [id, [x, y]] of Object.entries(inputs)) logic.setInput(id, x, y);
    }
    logic.tick(DT);
  }
}

describe('ZombieLogic', () => {
  it('случайный зомби детерминирован по rng', () => {
    const first = new ZombieLogic([p1, p2, p3], () => 0);
    expect(first.getBroadcast().bodies.find((b) => b.id === 'p1')?.role).toBe('zombie');

    const last = new ZombieLogic([p1, p2, p3], () => 0.99);
    expect(last.getBroadcast().bodies.find((b) => b.id === 'p3')?.role).toBe('zombie');
  });

  it('ввод двигает игрока', () => {
    const logic = new ZombieLogic([p1, p2], () => 0);
    tickN(logic, 60, { p1: [1, 0] });
    const body = logic.getBroadcast().bodies.find((b) => b.id === 'p1')!;
    expect(body.x).toBeGreaterThan(0.15);
  });

  it('касание зомби заражает человека', () => {
    const logic = new ZombieLogic([p1, p2], () => 0); // p1 — зомби, p2 — человек
    tickN(logic, 60 * 4, { p1: [-1, 0] }); // p1 движется к p2 (−x)
    const b = logic.getBroadcast();
    expect(b.bodies.find((x) => x.id === 'p2')?.role).toBe('zombie');
    expect(b.zombieCount).toBe(2);
  });

  it('люди побеждают, если выжил хоть один к таймеру', () => {
    const logic = new ZombieLogic([p1, p2], () => 0, { roundDurationSec: 1 });
    logic.tick(1.1); // без контакта — p2 выжил
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().winner).toBe('humans');
    expect(logic.getScores()[p2.id]).toBeGreaterThan(0);
    expect(logic.getScores()[p1.id]).toBe(0);
  });

  it('зомби побеждают, когда заражены все', () => {
    const logic = new ZombieLogic([p1, p2], () => 0, { roundDurationSec: 60 });
    // p1 (зомби) догоняет p2 — все заражены → зомби победили
    for (let i = 0; i < 60 * 30 && !logic.finished; i++) {
      logic.setInput(p1.id, -1, 0);
      logic.tick(DT);
    }
    expect(logic.getBroadcast().humanCount).toBe(0);
    expect(logic.getBroadcast().winner).toBe('zombies');
    expect(logic.finished).toBe(true);
    expect(logic.getScores()[p1.id]).toBeGreaterThan(0);
  });

  it('столкновение не даёт телам перекрыться', () => {
    const logic = new ZombieLogic([p1, p2], () => 0, { roundDurationSec: 60 });
    let minDist = Infinity;
    for (let i = 0; i < 600; i++) {
      logic.setInput(p1.id, 1, 0);
      logic.setInput(p2.id, -1, 0);
      logic.tick(DT);
      const [a, b] = logic.getBroadcast().bodies;
      minDist = Math.min(minDist, Math.hypot(a.x - b.x, a.y - b.y));
    }
    expect(minDist).toBeGreaterThanOrEqual(0.85);
  });
});
