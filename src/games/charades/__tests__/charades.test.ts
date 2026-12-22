import { describe, it, expect } from 'vitest';
import { CharadesLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const WORDS = ['КОТ', 'ДОМ', 'ЛЕС'];

const guessed = (): PlayerInput => ({ kind: 'button', payload: { action: 'guessed' } });
const skipped = (): PlayerInput => ({ kind: 'button', payload: { action: 'skipped' } });

describe('CharadesLogic', () => {
  it('слово видит только актёр', () => {
    const logic = new CharadesLogic([p1, p2, p3], rng, {}, WORDS);
    expect(logic.actorId).toBe('p1');
    expect(logic.getPrivate(p1.id).word).toBeTruthy();
    expect(logic.getPrivate(p2.id).word).toBeNull();
    expect(logic.getBroadcast()).not.toHaveProperty('word');
  });

  it('«угадали» даёт очки и следующее слово', () => {
    const logic = new CharadesLogic([p1, p2], rng, {}, WORDS);
    const first = logic.getPrivate(p1.id).word;
    logic.onInput(p1.id, guessed());
    expect(logic.getScores()[p1.id]).toBe(2);
    expect(logic.getPrivate(p1.id).word).not.toBe(first);
  });

  it('«пропустить» меняет слово без очков', () => {
    const logic = new CharadesLogic([p1, p2], rng, {}, WORDS);
    const first = logic.getPrivate(p1.id).word;
    logic.onInput(p1.id, skipped());
    expect(logic.getScores()[p1.id]).toBe(0);
    expect(logic.getPrivate(p1.id).word).not.toBe(first);
  });

  it('только актёр может действовать', () => {
    const logic = new CharadesLogic([p1, p2], rng, {}, WORDS);
    logic.onInput(p2.id, guessed()); // не актёр — игнор
    expect(logic.getScores()[p1.id]).toBe(0);
  });

  it('таймер завершает раунд, ротация актёра, финал', () => {
    const logic = new CharadesLogic([p1, p2, p3], rng, { roundTimeSec: 1 }, WORDS);
    expect(logic.actorId).toBe('p1');
    logic.tick(1.1);
    expect(logic.actorId).toBe('p2');
    logic.tick(1.1);
    expect(logic.actorId).toBe('p3');
    logic.tick(1.1);
    expect(logic.finished).toBe(true);
  });
});
