import { describe, it, expect } from 'vitest';
import { TriviaLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };

const rng = () => 0.5;
const Q = [{ question: 'Q?', options: ['a', 'b', 'c', 'd'], correctIndex: 1 }];
const select = (i: number): PlayerInput => ({ kind: 'select', payload: { index: i } });

describe('TriviaLogic', () => {
  it('верный ответ + бонус первому верному', () => {
    const logic = new TriviaLogic([p1, p2, p3], rng, {}, Q);
    logic.onInput(p1.id, select(1)); // верный, первый
    logic.onInput(p2.id, select(1)); // верный
    logic.onInput(p3.id, select(0)); // неверный
    expect(logic.getBroadcast().phase).toBe('reveal');
    expect(logic.getBroadcast().firstCorrect).toBe('p1');
    expect(logic.getBroadcast().correctAnswerers).toEqual(expect.arrayContaining(['p1', 'p2']));
    expect(logic.getScores()[p1.id]).toBe(2); // 1 верный + 1 скорость
    expect(logic.getScores()[p2.id]).toBe(1);
    expect(logic.getScores()[p3.id]).toBe(0);
  });

  it('таймаут answering раскрывает ответ', () => {
    const logic = new TriviaLogic([p1], rng, { answerTimeSec: 5 }, Q);
    logic.tick(5);
    expect(logic.getBroadcast().phase).toBe('reveal');
  });

  it('проходит все вопросы и завершается', () => {
    const logic = new TriviaLogic([p1], rng, { totalQuestions: 2 }, [
      { question: 'Q1', options: ['a', 'b', 'c', 'd'], correctIndex: 0 },
      { question: 'Q2', options: ['a', 'b', 'c', 'd'], correctIndex: 3 },
    ]);
    expect(logic.getBroadcast().phase).toBe('answering');
    logic.onInput(p1.id, select(0));
    expect(logic.getBroadcast().phase).toBe('reveal');
    logic.tick(4); // reveal → следующий
    expect(logic.getBroadcast().phase).toBe('answering');
    logic.onInput(p1.id, select(3));
    expect(logic.getBroadcast().phase).toBe('reveal');
    logic.tick(4);
    expect(logic.finished).toBe(true);
  });
});
