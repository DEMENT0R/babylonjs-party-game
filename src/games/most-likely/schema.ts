import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

/** Ввод «Кто из нас?»: выбор игрока (select по индексу игрока). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'select') {
      const index = asNumber(payload['index'], 'index');
      if (!Number.isInteger(index) || index < 0) throw new TypeError('index: целое ≥ 0');
      return { kind: 'select', payload: { index } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'select', index: 0 },
};
