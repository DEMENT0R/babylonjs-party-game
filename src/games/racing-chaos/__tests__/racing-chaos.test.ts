import { describe, it, expect } from 'vitest';
import { RacingLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const DT = 1 / 60;

function tickN(logic: RacingLogic, n: number): void {
  for (let i = 0; i < n; i++) logic.tick(DT);
}

describe('RacingLogic', () => {
  it('автогаз ускоряет машину', () => {
    const logic = new RacingLogic([p1], rng, { trackLength: 100 });
    const before = logic.getBroadcast().racers[0].speed;
    tickN(logic, 60);
    expect(logic.getBroadcast().racers[0].speed).toBeGreaterThan(before);
  });

  it('предмет даёт буст и кулдаун', () => {
    const logic = new RacingLogic([p1], rng);
    logic.useItem(p1.id);
    expect(logic.getPrivate(p1.id).boosted).toBe(true);
    expect(logic.getPrivate(p1.id).cooldown).toBeGreaterThan(0);

    logic.useItem(p1.id); // кулдаун — повторно нельзя
    expect(logic.getBroadcast().racers[0].boostTime).toBeGreaterThan(0);
  });

  it('круг засчитывается, гонка завершается по лидеру', () => {
    const logic = new RacingLogic([p1, p2], rng, { totalLaps: 1, trackLength: 10, baseSpeed: 5, autoAccel: 10 });
    for (let i = 0; i < 60 * 10 && !logic.finished; i++) logic.tick(DT);
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().winner).toBeTruthy();
    expect(logic.getBroadcast().racers.some((r) => r.lap >= 1)).toBe(true);
  });

  it('очки по местам', () => {
    const logic = new RacingLogic([p1, p2, p3], rng, { totalLaps: 1, trackLength: 10, baseSpeed: 5, autoAccel: 10 });
    for (let i = 0; i < 60 * 15 && !logic.finished; i++) logic.tick(DT);
    const scores = logic.getScores();
    const values = Object.values(scores).sort((a, b) => b - a);
    expect(values).toEqual([3, 2, 1]);
  });

  it('детерминирован при одном rng', () => {
    const run = (): unknown => {
      const logic = new RacingLogic([p1, p2], rng, { totalLaps: 1, trackLength: 20 });
      tickN(logic, 300);
      return logic.getBroadcast().racers.map((r) => [r.id, r.s, r.lap]);
    };
    expect(run()).toEqual(run());
  });
});
