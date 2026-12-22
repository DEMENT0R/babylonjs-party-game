import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

export const MAX_ANSWER_LENGTH = 140;

/** Ввод «Добивашки»: текст ответа (answering) или выбор ответа (voting). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'text') {
      const text = asString(payload['text'], 'text').trim();
      if (text.length === 0 || text.length > MAX_ANSWER_LENGTH) {
        throw new TypeError(`text: 1..${MAX_ANSWER_LENGTH} символов`);
      }
      return { kind: 'text', payload: { text } };
    }
    if (kind === 'select') {
      const index = asNumber(payload['index'], 'index');
      if (!Number.isInteger(index) || index < 0) throw new TypeError('index: целое ≥ 0');
      return { kind: 'select', payload: { index } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'text', text: 'привет' },
};
