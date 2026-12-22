import { describe, it, expect } from 'vitest';
import { SumatorioLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const DT = 1 / 60;

function tickN(logic: SumatorioLogic, n: number, inputs?: Record<string, [number, number]>): void {
  for (let i = 0; i < n; i++) {
    if (inputs) {
      for (const [id, [x, y]] of Object.entries(inputs)) logic.setInput(id, x, y);
    }
    logic.tick(DT);
  }
}

describe('SumatorioLogic', () => {
  it('детерминирован при одном seed и входах', () => {
    const run = (): unknown => {
      const logic = new SumatorioLogic([p1, p2, p3], rng);
      tickN(logic, 180, { p1: [1, 0], p2: [-0.4, 0.2], p3: [0, -1] });
      return logic.getBroadcast().bodies;
    };
    expect(run()).toEqual(run());
  });

  it('ввод двигает игрока', () => {
    const logic = new SumatorioLogic([p1], rng);
    tickN(logic, 60, { p1: [1, 0] });
    expect(logic.getBroadcast().bodies[0].x).toBeGreaterThan(0.15);
  });

  it('столкновение не даёт телам перекрыться', () => {
    const logic = new SumatorioLogic([p1, p2], rng);
    let minDist = Infinity;
    for (let i = 0; i < 600; i++) {
      logic.setInput(p1.id, 1, 0);
      logic.setInput(p2.id, -1, 0);
      logic.tick(DT);
      const [a, b] = logic.getBroadcast().bodies;
      if (a.alive && b.alive) {
        minDist = Math.min(minDist, Math.hypot(a.x - b.x, a.y - b.y));
      }
    }
    expect(minDist).toBeGreaterThanOrEqual(0.85);
  });

  it('кольцо сжимается со временем', () => {
    const logic = new SumatorioLogic([p1], rng, { roundDurationSec: 10, ringStart: 6, ringEnd: 2 });
    logic.tick(5);
    expect(logic.currentRingRadius).toBeLessThan(6);
    expect(logic.currentRingRadius).toBeGreaterThan(2);
  });

  it('последний выживший получает очко, игра завершается', () => {
    const logic = new SumatorioLogic([p1], rng, { totalRounds: 1, roundDurationSec: 1, ringEnd: 4 });
    logic.tick(1.1);
    expect(logic.finished).toBe(true);
    expect(logic.getScores()[p1.id]).toBe(1);
  });

  it('выталкивание даёт очко толкнувшему и завершает раунд', () => {
    const logic = new SumatorioLogic([p1, p2], () => 0, {
      totalRounds: 1,
      roundDurationSec: 60,
      ringStart: 6,
      ringEnd: 6, // статичное кольцо — только выталкивание
    });
    for (let i = 0; i < 60 * 20 && logic.getBroadcast().phase === 'running'; i++) {
      logic.setInput(p1.id, -1, 0); // p1 толкает p2 к краю −x
      logic.tick(DT);
    }
    const b = logic.getBroadcast();
    expect(b.phase).toBe('finished');
    expect(b.bodies.find((x) => x.id === p2.id)?.alive).toBe(false);
    expect(logic.getScores()[p1.id]).toBeGreaterThanOrEqual(1);
  });

  it('проходит несколько раундов', () => {
    const logic = new SumatorioLogic([p1, p2], rng, {
      totalRounds: 3,
      roundDurationSec: 1,
      ringEnd: 6,
      intermissionSec: 0.1,
    });
    // доводим до конца: каждый раунд кончается по таймеру (2 живых)
    for (let i = 0; i < 60 * 10 && !logic.finished; i++) logic.tick(DT);
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().round).toBe(3);
  });
});
