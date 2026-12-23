import { describe, it, expect } from 'vitest';
import { LobbyEngine } from '../lobby/lobby';
import type { GameEntry } from '@/games/registry';
import type { GameMeta } from '../contracts/types';
import type { PlayerRef } from '@/shared/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

function entry(id: string, over: Partial<GameMeta> = {}): GameEntry {
  return {
    load: async () => {
      throw new Error(`не загружается в тесте (${id})`);
    },
    meta: {
      id,
      titleKey: `game.${id}.title`,
      minPlayers: 1,
      maxPlayers: 8,
      durationSec: 60,
      inputs: ['phone'],
      flags: { enabled: true },
      ...over,
    },
  };
}

const two = { a: entry('a'), b: entry('b') };

describe('LobbyEngine: допустимость', () => {
  it('фильтрует по enabled/min-max/вводу и отделяет beta', () => {
    const entries = {
      a: entry('a'),
      b: entry('b', { minPlayers: 3 }),
      c: entry('c', { flags: { enabled: false } }),
      d: entry('d', { flags: { enabled: true, beta: true } }),
      e: entry('e', { inputs: ['gamepad'] }),
    };
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2); // n = 2

    const { standard, beta } = engine.computeEligibility(entries);
    expect(standard.map((o) => o.gameId)).toEqual(['a']);
    expect(beta.map((o) => o.gameId)).toEqual(['d']);
  });

  it('исключает недавно сыгранные (2 раунда)', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.forcePick('a');
    engine.recordResult({}, null);

    const { standard } = engine.computeEligibility(two);
    expect(standard.map((o) => o.gameId)).not.toContain('a');
    expect(standard.map((o) => o.gameId)).toContain('b');
  });

  it('minPlayersFor — минимум игроков для хотя бы одной игры', () => {
    const engine = new LobbyEngine('T');
    expect(
      engine.minPlayersFor({
        a: entry('a', { minPlayers: 3 }),
        b: entry('b', { minPlayers: 2 }),
        c: entry('c', { flags: { enabled: false }, minPlayers: 1 }),
        d: entry('d', { inputs: ['gamepad'], minPlayers: 1 }),
      }),
    ).toBe(2);
  });

  it('returnToWaiting возвращает в ожидание, сохраняя очки', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.forcePick('a');
    engine.recordResult({ p1: 5, p2: 2 }, p1.id);
    engine.beginVoting(two);

    engine.returnToWaiting();
    expect(engine.currentPhase).toBe('waiting');
    expect(engine.snapshot().options).toEqual([]);
    expect(engine.snapshot().nextGameId).toBeNull();
    expect(engine.snapshot().scores).toEqual({ p1: 5, p2: 2 });
  });
});

describe('LobbyEngine: голосование', () => {
  it('большинство', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.beginVoting(two);
    engine.castVote(p1.id, 'a');
    engine.castVote(p2.id, 'a');

    const out = engine.resolveVoting(() => 0);
    expect(out?.method).toBe('majority');
    expect(out?.gameId).toBe('a');
  });

  it('голос можно менять, воздержание отзывается', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.beginVoting(two);

    engine.castVote(p1.id, 'a');
    engine.castVote(p1.id, 'b'); // сменил
    engine.castVote(p2.id, 'b');
    engine.castVote(p2.id, null); // воздержался

    const out = engine.resolveVoting(() => 0);
    expect(out?.counts['b']).toBe(1);
    expect(out?.gameId).toBe('b');
  });

  it('рулетка среди лидеров при ничьей', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.beginVoting(two);
    engine.castVote(p1.id, 'a');
    engine.castVote(p2.id, 'b');

    const out = engine.resolveVoting(() => 0);
    expect(out?.method).toBe('roulette');
    expect([...out!.leaders].sort()).toEqual(['a', 'b']);
    expect(['a', 'b']).toContain(out?.gameId);
  });

  it('никто не проголосовал — случайная допустимая', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.beginVoting(two);

    const out = engine.resolveVoting(() => 0);
    expect(out?.method).toBe('random');
    expect(out?.gameId).toBe('a'); // options[0]
  });

  it('таймер завершает голосование', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.beginVoting(two);
    const endsAt = engine.snapshot().timerEndsAt!;

    engine.tick(endsAt + 1, () => 0);
    expect(engine.currentPhase).toBe('countdown');
  });
});

describe('LobbyEngine: ведущий и игроки', () => {
  it('forcePick и skipVote', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);

    engine.forcePick('b');
    expect(engine.currentPhase).toBe('countdown');
    expect(engine.decidedGame).toBe('b');

    engine.beginVoting(two);
    engine.castVote(p1.id, 'a');
    const out = engine.skipVote(() => 0);
    expect(out?.gameId).toBe('a');
  });

  it('kick убирает игрока и его голос', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.beginVoting(two);
    engine.castVote(p2.id, 'a');

    engine.kick(p2.id);
    expect(engine.snapshot().players.map((p) => p.id)).toEqual(['p1']);
    expect(Object.keys(engine.snapshot().votes)).toEqual([]);
  });

  it('зритель не голосует до следующего выбора', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);
    engine.beginVoting(two);

    engine.markSpectator(p2.id);
    engine.castVote(p2.id, 'a');
    expect(engine.snapshot().votes['p2']).toBeUndefined();

    engine.beginVoting(two); // следующий выбор — снова активен
    engine.castVote(p2.id, 'a');
    expect(engine.snapshot().votes['p2']).toBe('a');
  });
});

describe('LobbyEngine: турнирная таблица', () => {
  it('накапливает очки и сортирует', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);

    engine.forcePick('a');
    engine.recordResult({ p1: 5, p2: 2 }, p1.id);
    expect(engine.currentPhase).toBe('results');
    expect(engine.standings()[0]).toMatchObject({ player: { id: 'p1' }, score: 5 });

    engine.forcePick('b');
    engine.recordResult({ p1: 1, p2: 3 }, p2.id);
    const s = engine.standings();
    expect(s.find((x) => x.player.id === 'p1')?.score).toBe(6);
    expect(s.find((x) => x.player.id === 'p2')?.score).toBe(5);
  });
});

describe('LobbyEngine: финал и реванш', () => {
  it('beginFinale → finale, podium отдаёт топ-3, очки в снапшоте', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);

    engine.forcePick('a');
    engine.recordResult({ p1: 5, p2: 2 }, p1.id);

    engine.beginFinale();
    expect(engine.currentPhase).toBe('finale');
    expect(engine.podium(3)[0]).toMatchObject({ player: { id: 'p1' }, score: 5 });
    expect(engine.snapshot().scores).toEqual({ p1: 5, p2: 2 });
  });

  it('rematch сбрасывает очки, историю и возвращает в waiting', () => {
    const engine = new LobbyEngine('T');
    engine.addPlayer(p1);
    engine.addPlayer(p2);

    engine.forcePick('a');
    engine.recordResult({ p1: 5, p2: 2 }, p1.id);
    engine.beginFinale();

    engine.rematch();
    expect(engine.currentPhase).toBe('waiting');
    expect(engine.snapshot().scores).toEqual({ p1: 0, p2: 0 });
    expect(engine.snapshot().recentlyPlayed).toEqual([]);
    expect(engine.snapshot().lastResults).toBeNull();
  });
});
