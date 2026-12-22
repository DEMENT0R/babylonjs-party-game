import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asString, isRecord } from '@/shared/validate';

/** Ввод «Шарад» (только актёр): «угадали» или «пропустить». */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'button') {
      const action = asString(payload['action'], 'action');
      if (action !== 'guessed' && action !== 'skipped') throw new TypeError('action: guessed|skipped');
      return { kind: 'button', payload: { action } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'button', action: 'guessed' },
};
