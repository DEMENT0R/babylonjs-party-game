import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asString, isRecord } from '@/shared/validate';

export const MAX_TEXT = 40;

/** Ввод «Одного слова»: текстовая подсказка (clue) или догадка (guess). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'text') {
      const text = asString(payload['text'], 'text').trim();
      if (text.length === 0 || text.length > MAX_TEXT) {
        throw new TypeError(`text: 1..${MAX_TEXT} символов`);
      }
      return { kind: 'text', payload: { text } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'text', text: 'пушистый' },
};
