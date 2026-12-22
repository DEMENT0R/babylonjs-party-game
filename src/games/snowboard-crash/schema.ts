import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/** Ввод «Сноуборд-краш»: руль (tilt/стик), прыжок (button), оценка (select 1–5). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'tilt' || kind === 'gamepad') {
      const x = clamp(asNumber(payload['x'], 'x'));
      return { kind, payload: { x } };
    }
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
  sample: { kind: 'tilt', x: 0.3 },
};
