import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

/** Ввод «Тривии»: выбор варианта (select 0..3). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'select') {
      const index = asNumber(payload['index'], 'index');
      if (!Number.isInteger(index) || index < 0 || index > 3) throw new TypeError('index: 0..3');
      return { kind: 'select', payload: { index } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'select', index: 0 },
};
