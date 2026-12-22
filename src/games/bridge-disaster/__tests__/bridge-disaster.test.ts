import { describe, it, expect } from 'vitest';
import { BridgeLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

const DT = 1 / 60;
const tap = (): PlayerInput => ({ kind: 'button', payload: {} });
const bet = (i: number): PlayerInput => ({ kind: 'select', payload: { index: i } });

describe('BridgeLogic', () => {
  it('секция накапливает крен и передаёт ход', () => {
    const logic = new BridgeLogic([p1, p2], { sectionsTotal: 10 });
    expect(logic.currentPlayer).toBe('p1');
    logic.onInput(p1.id, tap());
    expect(logic.getBroadcast().sections).toBe(1);
    expect(logic.currentPlayer).toBe('p2');
  });

  it('после секций — ставки, тест «доедет», очки за успех и верную ставку', () => {
    const logic = new BridgeLogic([p1, p2], { sectionsTotal: 2 });
    logic.onInput(p1.id, tap());
    logic.onInput(p2.id, tap());
    expect(logic.getBroadcast().phase).toBe('betting');
    logic.onInput(p1.id, bet(0)); // доедет
    logic.onInput(p2.id, bet(0));
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().testResult).toBe('pass');
    expect(logic.getScores()[p1.id]).toBe(1 + 3 + 2); // секция + успех + верная ставка
  });

  it('перекос → манекен падает, верная ставка «не доедет» даёт очки', () => {
    const logic = new BridgeLogic([p1, p2], { sectionsTotal: 1, maxLean: 0.5 });
    for (let i = 0; i < 38; i++) logic.tick(DT); // ползунок к краю (+1)
    logic.onInput(p1.id, tap());
    expect(logic.getBroadcast().phase).toBe('betting');
    logic.onInput(p1.id, bet(1)); // не доедет — верно
    logic.onInput(p2.id, bet(1));
    expect(logic.getBroadcast().testResult).toBe('fail');
    expect(logic.getScores()[p1.id]).toBe(1 + 2); // секция + верная ставка
  });

  it('таймер ставок запускает тест без голосов', () => {
    const logic = new BridgeLogic([p1, p2], { sectionsTotal: 1, betTimeSec: 1 });
    logic.onInput(p1.id, tap());
    expect(logic.getBroadcast().phase).toBe('betting');
    for (let i = 0; i < 60 * 2; i++) logic.tick(DT);
    expect(logic.finished).toBe(true);
  });
});
