import { describe, it, expect } from 'vitest';
import { PravdaLogic } from '../logic';
import type { PlayerInput } from '@/core/contracts/types';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };
const p3: PlayerRef = { id: 'p3', name: 'C', avatar: '🐙' };
const players = [p1, p2, p3];

const rng = () => 0.5;

const FACTS = [
  { prompt: 'Факт ____', answer: 'РЕАЛ1' },
  { prompt: 'Факт2 ____', answer: 'РЕАЛ2' },
  { prompt: 'Факт3 ____', answer: 'РЕАЛ3' },
];

const text = (s: string): PlayerInput => ({ kind: 'text', payload: { text: s } });
const select = (i: number): PlayerInput => ({ kind: 'select', payload: { index: i } });

function submitFakes(logic: PravdaLogic, texts: string[]): void {
  texts.forEach((s, i) => logic.onInput(players[i].id, text(s)));
}

describe('PravdaLogic', () => {
  it('собирает фейки и переходит к guessing после всех', () => {
    const logic = new PravdaLogic(players, rng, {}, FACTS);
    logic.onInput(p1.id, text('f1'));
    logic.onInput(p2.id, text('f2'));
    expect(logic.getBroadcast().phase).toBe('answering');

    logic.onInput(p3.id, text('f3'));
    expect(logic.getBroadcast().phase).toBe('guessing');
  });

  it('скрывает авторов, настоящий ответ вперемешку', () => {
    const logic = new PravdaLogic(players, rng, {}, FACTS);
    submitFakes(logic, ['f1', 'f2', 'f3']);

    const b = logic.getBroadcast();
    expect(b.options).toHaveLength(4);
    expect(b.options).toContain('РЕАЛ1');
    expect(b.options).toEqual(expect.arrayContaining(['f1', 'f2', 'f3']));
    expect(b.answer).toBeNull(); // до reveal настоящий скрыт

    const priv = logic.getPrivate(p1.id);
    expect(priv.myFake).toBe('f1');
    expect(priv.myFakeIndex).toBe(b.options.indexOf('f1'));
  });

  it('нельзя выбрать свой фейк и выбрать дважды', () => {
    const logic = new PravdaLogic(players, rng, {}, FACTS);
    submitFakes(logic, ['f1', 'f2', 'f3']);

    const ownIndex = logic.getPrivate(p1.id).myFakeIndex!;
    logic.onInput(p1.id, select(ownIndex)); // свой — игнор
    expect(logic.getPrivate(p1.id).myChoice).toBeNull();

    const otherIndex = logic.getPrivate(p2.id).myFakeIndex!;
    logic.onInput(p1.id, select(otherIndex));
    logic.onInput(p1.id, select(otherIndex)); // повторно — игнор
    expect(logic.getPrivate(p1.id).myChoice).toBe(otherIndex);
  });

  it('начисляет очки за угаданный настоящий и за обманутых', () => {
    const logic = new PravdaLogic(players, rng, {}, FACTS);
    submitFakes(logic, ['f1', 'f2', 'f3']);

    const realIdx = logic.getBroadcast().options.indexOf('РЕАЛ1');
    const p1FakeIdx = logic.getPrivate(p1.id).myFakeIndex!;

    logic.onInput(p1.id, select(realIdx)); // p1 угадал настоящий
    logic.onInput(p2.id, select(p1FakeIdx)); // p2 обманут фейком p1
    logic.onInput(p3.id, select(realIdx)); // p3 угадал настоящий

    expect(logic.getBroadcast().phase).toBe('reveal');
    expect(logic.getScores()[p1.id]).toBe(3); // 2 (угадал) + 1 (обманул p2)
    expect(logic.getScores()[p2.id]).toBe(0);
    expect(logic.getScores()[p3.id]).toBe(2);
    expect(logic.getPrivate(p1.id).deceivedByMine).toBe(1);
  });

  it('таймаут answering переводит к guessing', () => {
    const logic = new PravdaLogic(players, rng, { answerTimeSec: 10 }, FACTS);
    expect(logic.getBroadcast().phase).toBe('answering');
    logic.tick(10);
    expect(logic.getBroadcast().phase).toBe('guessing');
  });

  it('проходит все 3 раунда и завершается', () => {
    const logic = new PravdaLogic(players, rng, { totalRounds: 3 }, FACTS);
    for (let round = 1; round <= 3; round++) {
      expect(logic.getBroadcast().phase).toBe('answering');
      submitFakes(logic, [`f${round}-1`, `f${round}-2`, `f${round}-3`]);
      expect(logic.getBroadcast().phase).toBe('guessing');

      // Каждый выбирает валидный вариант, не свой фейк (порядок фактов перемешан).
      const optsCount = logic.getBroadcast().options.length;
      for (const p of players) {
        const mine = logic.getPrivate(p.id).myFakeIndex!;
        logic.onInput(p.id, select((mine + 1) % optsCount));
      }
      expect(logic.getBroadcast().phase).toBe('reveal');

      logic.tick(6); // reveal → results
      expect(logic.getBroadcast().phase).toBe('results');
      if (round < 3) {
        logic.tick(4); // results → next round
      }
    }
    expect(logic.finished).toBe(true);
  });
});
