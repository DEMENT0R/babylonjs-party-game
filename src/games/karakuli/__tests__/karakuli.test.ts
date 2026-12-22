import { describe, it, expect } from 'vitest';
import { KarakuliLogic } from '../logic';
import type { PlayerInput } from '@/core/contracts/types';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };
const players = [p1, p2, p3];

const rng = () => 0.5;
const WORDS = ['КОТ'];

const text = (s: string): PlayerInput => ({ kind: 'text', payload: { text: s } });
const stroke = (): PlayerInput => ({
  kind: 'stroke',
  payload: { points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
});
const clear = (): PlayerInput => ({ kind: 'clear', payload: {} });

describe('KarakuliLogic', () => {
  it('слово видит только художник', () => {
    const logic = new KarakuliLogic(players, rng, {}, WORDS);
    expect(logic.artistId).toBe('p1');

    expect(logic.getPrivate(p1.id).word).toBe('КОТ');
    expect(logic.getPrivate(p2.id).word).toBeNull();
    expect(logic.getBroadcast().word).toBeNull();
  });

  it('штрихи рисует только художник и очищает холст', () => {
    const logic = new KarakuliLogic(players, rng, {}, WORDS);
    logic.onInput(p1.id, stroke());
    logic.onInput(p2.id, stroke()); // не художник — игнор
    expect(logic.getBroadcast().strokes).toHaveLength(1);

    logic.onInput(p2.id, clear()); // не художник — игнор
    expect(logic.getBroadcast().strokes).toHaveLength(1);

    logic.onInput(p1.id, clear());
    expect(logic.getBroadcast().strokes).toHaveLength(0);
  });

  it('начисляет очки угадавшим и художнику, раньше — больше', () => {
    const logic = new KarakuliLogic(players, rng, {}, WORDS);

    logic.onInput(p2.id, text('собака')); // мимо
    expect(logic.getScores()[p2.id]).toBe(0);

    logic.onInput(p2.id, text('кот')); // первый угадал
    expect(logic.getScores()[p2.id]).toBe(5);
    expect(logic.getScores()[p1.id]).toBe(2); // художник

    logic.onInput(p3.id, text('КОТ')); // второй угадал — меньше
    expect(logic.getScores()[p3.id]).toBe(4);
    expect(logic.getScores()[p1.id]).toBe(4);
  });

  it('все угадали — раунд завершается досрочно', () => {
    const logic = new KarakuliLogic(players, rng, {}, WORDS);
    logic.onInput(p2.id, text('кот'));
    logic.onInput(p3.id, text('кот'));
    expect(logic.getBroadcast().phase).toBe('roundEnd');
  });

  it('таймаут drawing завершает раунд', () => {
    const logic = new KarakuliLogic(players, rng, { roundDurationSec: 10 }, WORDS);
    expect(logic.getBroadcast().phase).toBe('drawing');
    logic.tick(10);
    expect(logic.getBroadcast().phase).toBe('roundEnd');
    expect(logic.getBroadcast().word).toBe('КОТ'); // раскрыто
  });

  it('ротация художника по раундам и завершение', () => {
    const logic = new KarakuliLogic(players, rng, { roundDurationSec: 1, intermissionSec: 1 }, WORDS);
    const artists = [logic.artistId];
    for (let round = 1; round <= 3; round++) {
      expect(logic.getBroadcast().phase).toBe('drawing');
      artists.push(logic.artistId!);
      logic.tick(1); // drawing → roundEnd
      expect(logic.getBroadcast().phase).toBe('roundEnd');
      logic.tick(1); // roundEnd → next / finished
    }
    expect(logic.finished).toBe(true);
    expect(artists).toEqual(['p1', 'p1', 'p2', 'p3']);
  });
});
