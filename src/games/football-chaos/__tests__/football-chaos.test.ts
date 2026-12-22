import { describe, it, expect } from 'vitest';
import { FootballLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

const DT = 1 / 60;

function tickN(logic: FootballLogic, n: number, inputs?: Record<string, [number, number]>): void {
  for (let i = 0; i < n; i++) {
    if (inputs) {
      for (const [id, [x, y]] of Object.entries(inputs)) logic.setInput(id, x, y);
    }
    logic.tick(DT);
  }
}

describe('FootballLogic', () => {
  it('ввод двигает игрока', () => {
    const logic = new FootballLogic([p1]);
    tickN(logic, 60, { p1: [1, 0] });
    expect(logic.getBroadcast().players[0].x).toBeGreaterThan(-7);
  });

  it('касание мяча отбрасывает его и запоминает бьющего', () => {
    const logic = new FootballLogic([p1]);
    // p1 стартует слева (−8, 0), мяч в (0,0); движемся вправо к мячу
    tickN(logic, 60 * 3, { p1: [1, 0] });
    const b = logic.getBroadcast();
    expect(b.ball.x).toBeGreaterThan(0.5); // мяч отлетел вправо
    expect(b.lastScorer).toBe('p1');
  });

  it('гол засчитывается при попадании мяча в ворота', () => {
    const logic = new FootballLogic([p1], {
      roundDurationSec: 90,
      ballFriction: 0.05,
      kickPower: 20,
    });
    // ведём p1 под мяч (пропорционально к цели), затем бьём вверх — в ворота
    const drive = (tx: number, ty: number, ticks: number): void => {
      for (let i = 0; i < ticks && !logic.finished; i++) {
        const p = logic.getBroadcast().players.find((x) => x.id === p1.id)!;
        const dx = tx - p.x;
        const dy = ty - p.y;
        const len = Math.hypot(dx, dy) || 1;
        logic.setInput(p1.id, dx / len, dy / len);
        logic.tick(DT);
      }
    };
    drive(0, -3, 60 * 3);
    drive(0, 3, 60 * 2);
    expect(logic.getScores()[p1.id]).toBeGreaterThanOrEqual(1);
  });

  it('мяч отскакивает от стен арены', () => {
    const logic = new FootballLogic([p1], { arenaHalfWidth: 5 });
    tickN(logic, 60 * 3, { p1: [1, 0] });
    const b = logic.getBroadcast();
    expect(b.ball.x).toBeLessThanOrEqual(5 - 1.2 + 1e-6);
  });

  it('детерминирован при одинаковых входах', () => {
    const run = (): unknown => {
      const logic = new FootballLogic([p1, p2]);
      tickN(logic, 180, { p1: [1, 0.5], p2: [-0.4, 1] });
      return logic.getBroadcast().ball;
    };
    expect(run()).toEqual(run());
  });

  it('завершается по таймеру', () => {
    const logic = new FootballLogic([p1], { roundDurationSec: 1 });
    logic.tick(1.1);
    expect(logic.finished).toBe(true);
  });
});
