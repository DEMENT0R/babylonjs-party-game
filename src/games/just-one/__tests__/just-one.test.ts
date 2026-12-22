import { describe, it, expect } from 'vitest';
import { JustOneLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const WORDS = ['КОТ'];
const text = (s: string): PlayerInput => ({ kind: 'text', payload: { text: s } });

describe('JustOneLogic', () => {
  it('слово видно только подсказывающим', () => {
    const logic = new JustOneLogic([p1, p2, p3], rng, {}, WORDS);
    expect(logic.guesserId).toBe('p1');
    expect(logic.getPrivate(p2.id).word).toBe('КОТ');
    expect(logic.getPrivate(p1.id).word).toBeNull();
    expect(logic.getBroadcast().word).toBeNull();
  });

  it('дедуп одинаковых подсказок', () => {
    const logic = new JustOneLogic([p1, p2, p3], rng, {}, WORDS);
    logic.onInput(p2.id, text('пушистый'));
    logic.onInput(p3.id, text('пушистый')); // дубль
    expect(logic.getBroadcast().phase).toBe('guess');
    expect(logic.getBroadcast().clues).toEqual(['пушистый']);
  });

  it('совпадение подсказки со словом убирается', () => {
    const logic = new JustOneLogic([p1, p2, p3], rng, {}, WORDS);
    logic.onInput(p2.id, text('кот')); // == слово
    logic.onInput(p3.id, text('пушистый'));
    expect(logic.getBroadcast().clues).toEqual(['пушистый']);
  });

  it('верная догадка даёт очки отгадавшему и авторам подсказок', () => {
    const logic = new JustOneLogic([p1, p2, p3], rng, {}, WORDS);
    logic.onInput(p2.id, text('пушистый'));
    logic.onInput(p3.id, text('мурлычет'));
    expect(logic.getBroadcast().phase).toBe('guess');
    logic.onInput(p1.id, text('кот'));
    expect(logic.getBroadcast().phase).toBe('reveal');
    expect(logic.getBroadcast().correct).toBe(true);
    expect(logic.getScores()[p1.id]).toBe(2);
    expect(logic.getScores()[p2.id]).toBe(1);
    expect(logic.getScores()[p3.id]).toBe(1);
  });

  it('ротация отгадывающего и завершение', () => {
    const logic = new JustOneLogic([p1, p2, p3], rng, { clueTimeSec: 1, guessTimeSec: 1, revealTimeSec: 0.1 }, WORDS);
    expect(logic.guesserId).toBe('p1');
    logic.tick(1.1); // clue → guess
    logic.tick(1.1); // guess → reveal (мимо)
    logic.tick(0.2); // reveal → round 2
    expect(logic.guesserId).toBe('p2');
    logic.tick(1.1);
    logic.tick(1.1);
    logic.tick(0.2);
    expect(logic.guesserId).toBe('p3');
    logic.tick(1.1);
    logic.tick(1.1);
    logic.tick(0.2);
    expect(logic.finished).toBe(true);
  });
});
