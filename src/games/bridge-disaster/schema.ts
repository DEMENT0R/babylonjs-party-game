import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

/** Ввод «Мост-катастрофы»: кнопка (секция) или выбор (ставка 0=доедет, 1=не доедет). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'button') {
      return { kind: 'button', payload: {} };
    }
    if (kind === 'select') {
      const index = asNumber(payload['index'], 'index');
      if (!Number.isInteger(index) || index < 0) throw new TypeError('index: целое ≥ 0');
      return { kind: 'select', payload: { index } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'button' },
};
