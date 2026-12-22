import { describe, it, expect } from 'vitest';
import { MostLikelyLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const P = ['Кто из нас…?'];
const select = (i: number): PlayerInput => ({ kind: 'select', payload: { index: i } });

describe('MostLikelyLogic', () => {
  it('большинство голосов определяет победителя, очки победителю и угадавшим', () => {
    const logic = new MostLikelyLogic([p1, p2, p3], rng, {}, P);
    logic.onInput(p1.id, select(1)); // за p2
    logic.onInput(p2.id, select(1)); // за p2 (себя)
    logic.onInput(p3.id, select(1)); // за p2
    expect(logic.getBroadcast().phase).toBe('reveal');
    expect(logic.getBroadcast().winners).toEqual(['p2']);
    // p2: +1 за победу +1 как голосовавший (за себя = победителя)
    expect(logic.getScores()[p2.id]).toBe(2);
    // p1, p3: +1 как угадавшие большинство
    expect(logic.getScores()[p1.id]).toBe(1);
    expect(logic.getScores()[p3.id]).toBe(1);
  });

  it('таймаут голосования раскрывает результат', () => {
    const logic = new MostLikelyLogic([p1, p2], rng, { voteTimeSec: 5 }, P);
    logic.tick(5);
    expect(logic.getBroadcast().phase).toBe('reveal');
  });

  it('проходит раунды и завершается', () => {
    const logic = new MostLikelyLogic([p1, p2, p3], rng, { totalRounds: 2 }, [
      'Кто 1?',
      'Кто 2?',
    ]);
    logic.onInput(p1.id, select(0));
    logic.onInput(p2.id, select(0));
    logic.onInput(p3.id, select(0));
    expect(logic.getBroadcast().phase).toBe('reveal');
    logic.tick(4); // → раунд 2
    expect(logic.getBroadcast().round).toBe(2);
    logic.onInput(p1.id, select(0));
    logic.onInput(p2.id, select(0));
    logic.onInput(p3.id, select(0));
    logic.tick(4);
    expect(logic.finished).toBe(true);
  });
});
