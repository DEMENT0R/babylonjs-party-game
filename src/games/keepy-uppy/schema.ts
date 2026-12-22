import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import { asNumber, asString, isRecord } from '@/shared/validate';

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

/** Ввод «Кипи мяч»: горизонтальный наклон (tilt/стик). */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'tilt' || kind === 'gamepad') {
      const x = clamp(asNumber(payload['x'], 'x'));
      return { kind, payload: { x } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'tilt', x: 0.5 },
};
