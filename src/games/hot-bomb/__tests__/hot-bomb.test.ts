import { describe, it, expect } from 'vitest';
import { HotBombLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const DT = 1 / 60;

const throwIt = (): PlayerInput => ({ kind: 'button', payload: {} });

describe('HotBombLogic', () => {
  it('назначает держателя бомбы', () => {
    const logic = new HotBombLogic([p1, p2, p3], rng);
    expect(logic.getBroadcast().bombHolder).toBeTruthy();
  });

  it('бросок передаёт бомбу следующему живому', () => {
    const logic = new HotBombLogic([p1, p2, p3], () => 0);
    const holder = logic.getBroadcast().bombHolder!;
    logic.onInput(holder, throwIt());
    expect(logic.getBroadcast().bombHolder).not.toBe(holder);
  });

  it('взрыв выбивает держателя', () => {
    const logic = new HotBombLogic([p1, p2, p3], () => 0, { fuseMinSec: 0.5, fuseMaxSec: 0.5 });
    const holder = logic.getBroadcast().bombHolder!;
    logic.tick(0.6);
    expect(logic.getBroadcast().lastEliminated).toBe(holder);
    expect(logic.getBroadcast().alive).not.toContain(holder);
  });

  it('победитель раунда получает очки', () => {
    const logic = new HotBombLogic([p1, p2, p3], rng, { totalRounds: 1, fuseMinSec: 0.5, fuseMaxSec: 0.5 });
    for (let i = 0; i < 60 * 10 && !logic.finished; i++) logic.tick(DT);
    expect(logic.finished).toBe(true);
    expect(Object.values(logic.getScores()).some((s) => s > 0)).toBe(true);
  });

  it('проходит все 3 раунда', () => {
    const logic = new HotBombLogic([p1, p2, p3], rng, { totalRounds: 3, fuseMinSec: 0.5, fuseMaxSec: 0.5 });
    for (let i = 0; i < 60 * 30 && !logic.finished; i++) logic.tick(DT);
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().round).toBe(3);
  });
});
