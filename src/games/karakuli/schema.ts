import type { GameSchema } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import type { StrokePoint } from '@/shared/types';
import { asString, isRecord } from '@/shared/validate';

export const MAX_GUESS_LENGTH = 60;
const MIN_POINTS = 2;
const MAX_POINTS = 400;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function parsePoints(v: unknown): StrokePoint[] {
  if (!Array.isArray(v) || v.length < MIN_POINTS || v.length > MAX_POINTS) {
    throw new TypeError(`points: массив ${MIN_POINTS}..${MAX_POINTS} точек`);
  }
  return v.map((raw) => {
    if (!isRecord(raw) || typeof raw['x'] !== 'number' || typeof raw['y'] !== 'number') {
      throw new TypeError('point: {x, y} числа');
    }
    if (!Number.isFinite(raw['x']) || !Number.isFinite(raw['y'])) {
      throw new TypeError('point: координаты конечны');
    }
    return { x: clamp01(raw['x']), y: clamp01(raw['y']) };
  });
}

/** Ввод «Каракулей»: штрих (полилиния), очистка холста или текстовая догадка. */
export const schema: GameSchema = {
  parseInput(payload: unknown): PlayerInput {
    if (!isRecord(payload)) throw new TypeError('payload должен быть объектом');
    const kind = asString(payload['kind'], 'kind');
    if (kind === 'stroke') {
      return { kind: 'stroke', payload: { points: parsePoints(payload['points']) } };
    }
    if (kind === 'clear') {
      return { kind: 'clear', payload: {} };
    }
    if (kind === 'text') {
      const text = asString(payload['text'], 'text').trim();
      if (text.length === 0 || text.length > MAX_GUESS_LENGTH) {
        throw new TypeError(`text: 1..${MAX_GUESS_LENGTH} символов`);
      }
      return { kind: 'text', payload: { text } };
    }
    throw new TypeError(`неизвестный kind: ${kind}`);
  },
  sample: { kind: 'stroke', points: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }] },
};
