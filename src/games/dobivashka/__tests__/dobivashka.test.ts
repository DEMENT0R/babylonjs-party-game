import { describe, it, expect } from 'vitest';
import { DobivashkaLogic } from '../logic';
import type { PlayerInput } from '@/core/contracts/types';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };
const players = [p1, p2, p3];

const rng = () => 0.5; // детерминированный шаффл

const text = (s: string): PlayerInput => ({ kind: 'text', payload: { text: s } });
const select = (i: number): PlayerInput => ({ kind: 'select', payload: { index: i } });

function submitAll(logic: DobivashkaLogic, texts: string[]): void {
  texts.forEach((s, i) => logic.onInput(players[i].id, text(s)));
}

describe('DobivashkaLogic', () => {
  it('собирает ответы и переходит к reveal после всех', () => {
    const logic = new DobivashkaLogic(players, rng);
    submitAll(logic, ['a', 'b']);
    expect(logic.getBroadcast().phase).toBe('answering');

    logic.onInput(p3.id, text('c'));
    expect(logic.getBroadcast().phase).toBe('reveal');
    expect(logic.getBroadcast().answers).toHaveLength(3);
  });

  it('скрывает авторов в broadcast, раскрывает своё в private', () => {
    const logic = new DobivashkaLogic(players, rng);
    submitAll(logic, ['alpha', 'beta', 'gamma']);

    const b = logic.getBroadcast();
    expect(b.answers).toEqual(expect.arrayContaining(['alpha', 'beta', 'gamma']));
    // в broadcast нет привязки текст→автор (только массив строк)
    expect(b.answers.every((a) => typeof a === 'string')).toBe(true);

    const priv = logic.getPrivate(p1.id);
    expect(priv.myAnswer).toBe('alpha');
    expect(priv.myAnswerIndex).toBe(b.answers.indexOf('alpha'));
  });

  it('нельзя голосовать за свой ответ и дважды', () => {
    const logic = new DobivashkaLogic(players, rng);
    submitAll(logic, ['alpha', 'beta', 'gamma']);
    logic.tick(5); // reveal → voting

    const ownIndex = logic.getPrivate(p1.id).myAnswerIndex!;
    logic.onInput(p1.id, select(ownIndex)); // за свой — игнор
    expect(logic.getPrivate(p1.id).myVote).toBeNull();

    const otherIndex = logic.getPrivate(p2.id).myAnswerIndex!;
    logic.onInput(p1.id, select(otherIndex));
    logic.onInput(p1.id, select(otherIndex)); // повторно — игнор
    expect(logic.getPrivate(p1.id).myVote).toBe(otherIndex);
  });

  it('начисляет очки за голоса', () => {
    const logic = new DobivashkaLogic(players, rng);
    submitAll(logic, ['alpha', 'beta', 'gamma']);
    logic.tick(5); // voting

    const p1Index = logic.getPrivate(p1.id).myAnswerIndex!;
    const p2Index = logic.getPrivate(p2.id).myAnswerIndex!;
    logic.onInput(p2.id, select(p1Index));
    logic.onInput(p3.id, select(p1Index));
    logic.onInput(p1.id, select(p2Index));

    expect(logic.getBroadcast().phase).toBe('results');
    expect(logic.getScores()[p1.id]).toBe(2);
    expect(logic.getScores()[p2.id]).toBe(1);
    expect(logic.getScores()[p3.id]).toBe(0);
  });

  it('таймаут answering переводит к reveal', () => {
    const logic = new DobivashkaLogic(players, rng, { answerTimeSec: 10 });
    expect(logic.getBroadcast().phase).toBe('answering');
    logic.tick(10);
    expect(logic.getBroadcast().phase).toBe('reveal');
  });

  it('проходит все 3 раунда и завершается', () => {
    const logic = new DobivashkaLogic(players, rng);
    for (let round = 1; round <= 3; round++) {
      expect(logic.getBroadcast().phase).toBe('answering');
      submitAll(logic, [`a${round}`, `b${round}`, `c${round}`]);
      expect(logic.getBroadcast().phase).toBe('reveal');

      logic.tick(5); // voting
      const a = logic.getPrivate(p1.id).myAnswerIndex!;
      const b = logic.getPrivate(p2.id).myAnswerIndex!;
      logic.onInput(p2.id, select(a));
      logic.onInput(p3.id, select(b));
      logic.onInput(p1.id, select(b));
      expect(logic.getBroadcast().phase).toBe('results');

      if (round < 3) logic.tick(4); // → следующий раунд
    }
    expect(logic.finished).toBe(true);
    expect(logic.getBroadcast().round).toBe(3);
  });
});
