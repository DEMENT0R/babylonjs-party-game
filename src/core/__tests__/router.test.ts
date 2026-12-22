import { describe, it, expect } from 'vitest';
import { Router } from '../transport/router';
import { makeEnvelope } from '@/shared/protocol';
import type { PlayerInput } from '../contracts/types';

function collector(): { items: PlayerInput[]; sink: { onInput(p: string, i: PlayerInput): void } } {
  const items: PlayerInput[] = [];
  return { items, sink: { onInput: (_p, i) => items.push(i) } };
}

const parse = (payload: unknown): PlayerInput => {
  if (typeof payload !== 'object' || payload === null || !('v' in payload)) {
    throw new TypeError('нет v');
  }
  return { kind: 'button', payload };
};

describe('Router', () => {
  it('доставляет валидный ввод активной игре', () => {
    const router = new Router();
    const { items, sink } = collector();
    router.bind('g1', parse, sink);

    const ok = router.route('p1', makeEnvelope('game-input', { v: 1 }, 'g1'));
    expect(ok).toBe(true);
    expect(items).toHaveLength(1);
  });

  it('дропает ввод с чужим gameId', () => {
    const router = new Router();
    const { items, sink } = collector();
    router.bind('g1', parse, sink);

    expect(router.route('p1', makeEnvelope('game-input', { v: 1 }, 'g2'))).toBe(false);
    expect(items).toHaveLength(0);
  });

  it('дропает невалидный payload', () => {
    const router = new Router();
    const { items, sink } = collector();
    router.bind('g1', parse, sink);

    expect(router.route('p1', makeEnvelope('game-input', { nope: true }, 'g1'))).toBe(false);
    expect(items).toHaveLength(0);
  });

  it('дропает неигровые сообщения', () => {
    const router = new Router();
    const { items, sink } = collector();
    router.bind('g1', parse, sink);

    expect(router.route('p1', makeEnvelope('hello', { name: 'x' }))).toBe(false);
    expect(router.route('p1', { kind: 42 })).toBe(false);
    expect(items).toHaveLength(0);
  });

  it('дропает, когда игра не привязана', () => {
    const router = new Router();
    expect(router.route('p1', makeEnvelope('game-input', { v: 1 }, 'g1'))).toBe(false);
  });
});
