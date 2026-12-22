import { describe, it, expect } from 'vitest';
import { TowerLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

const DT = 1 / 60;
const tap = (): PlayerInput => ({ kind: 'button', payload: {} });

describe('TowerLogic', () => {
  it('блок даёт очки и передаёт ход', () => {
    const logic = new TowerLogic([p1, p2]);
    expect(logic.currentPlayer).toBe('p1');
    logic.onInput(p1.id, tap());
    expect(logic.getScores()[p1.id]).toBe(1);
    expect(logic.currentPlayer).toBe('p2');
  });

  it('ползунок колеблется', () => {
    const logic = new TowerLogic([p1], { sliderSpeed: 2.5 });
    const a = logic.getBroadcast().sliderPos;
    logic.tick(0.3);
    const b = logic.getBroadcast().sliderPos;
    expect(a).not.toBe(b);
  });

  it('крен накапливается, обрушение при перекосе', () => {
    const logic = new TowerLogic([p1, p2], { maxLean: 0.5 });
    // доводим ползунок к краю (+1)
    for (let i = 0; i < 38; i++) logic.tick(DT);
    logic.onInput(logic.currentPlayer!, tap());
    expect(logic.getBroadcast().collapsed).toBe(true);
    expect(logic.finished).toBe(true);
  });

  it('таймер завершает игру', () => {
    const logic = new TowerLogic([p1], { roundTimeSec: 1 });
    logic.tick(1.1);
    expect(logic.finished).toBe(true);
  });
});
