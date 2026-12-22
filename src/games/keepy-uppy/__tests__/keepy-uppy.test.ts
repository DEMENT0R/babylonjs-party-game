import { describe, it, expect } from 'vitest';
import { KeepyLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

const DT = 1 / 60;
const tilt = (x: number): PlayerInput => ({ kind: 'tilt', payload: { x } });

describe('KeepyLogic', () => {
  it('мяч падает под действием гравитации', () => {
    const logic = new KeepyLogic([p1], { roundTimeSec: 60 });
    const before = logic.getBroadcast().ball.y;
    logic.tick(DT);
    expect(logic.getBroadcast().ball.y).toBeLessThan(before);
  });

  it('касание подбрасывает мяч и начисляет очко', () => {
    const logic = new KeepyLogic([p1], { roundTimeSec: 60 });
    for (let i = 0; i < 60 * 5 && logic.getBroadcast().touches === 0; i++) logic.tick(DT);
    expect(logic.getBroadcast().touches).toBeGreaterThan(0);
    expect(logic.getScores()[p1.id]).toBeGreaterThan(0);
  });

  it('мяч упал — сброс и счётчик падений', () => {
    const logic = new KeepyLogic([p1], { roundTimeSec: 60 });
    logic.onInput(p1.id, tilt(1)); // уводим игрока от мяча
    for (let i = 0; i < 60 * 3; i++) logic.tick(DT);
    expect(logic.getBroadcast().drops).toBeGreaterThan(0);
  });

  it('завершается по таймеру', () => {
    const logic = new KeepyLogic([p1], { roundTimeSec: 1 });
    logic.tick(1.1);
    expect(logic.finished).toBe(true);
  });

  it('детерминирован при одинаковых входах', () => {
    const run = (): unknown => {
      const logic = new KeepyLogic([p1, p2], { roundTimeSec: 60 });
      logic.onInput(p1.id, tilt(0.5));
      logic.onInput(p2.id, tilt(-0.5));
      for (let i = 0; i < 180; i++) logic.tick(DT);
      return logic.getBroadcast().ball;
    };
    expect(run()).toEqual(run());
  });
});
