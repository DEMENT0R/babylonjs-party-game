import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asString, isRecord } from '@/shared/validate';

/** Ввод «Горячей бомбы»: тап/кнопка — бросить бомбу. */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'button') {
      return { kind: 'button', payload: {} };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'button' },
};
