import { describe, it, expect } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { games } from '@/games/registry';
import type { GameEntry } from '@/games/registry';
import { Session, FIXED_DT } from '@/core/lifecycle/session';
import type { SessionEvents } from '@/core/lifecycle/session';
import { makeFakeGame } from '../helpers/fakeGame';
import type { PlayerRef } from '@/shared/types';

const PLAYERS: PlayerRef[] = [{ id: 'p1', name: 'A', avatar: '🦊' }];

function jsonRoundtrip(v: unknown): unknown {
  return JSON.parse(JSON.stringify(v));
}

function makeHarness() {
  const scene = new Scene(new NullEngine());
  const events: SessionEvents = {
    onPhaseChange: () => {},
    onEnd: () => {},
    broadcast: () => {},
    sendPrivate: () => {},
    announce: () => {},
    setTimer: () => {},
    setScores: () => {},
    createScene: () => scene,
  };
  return { session: new Session(events), scene };
}

describe('conformance: контракт MiniGame', () => {
  it('каждая зарегистрированная игра проходит жизненный цикл', async () => {
    for (const [id, entry] of Object.entries(games) as Array<[string, GameEntry]>) {
      if (!entry.meta.flags.enabled) continue;
      const h = makeHarness();
      h.session.setPlayers(PLAYERS);
      await h.session.startGame(entry, 12345);

      const mod = await entry.load();
      const meta = mod.default.meta;

      // мета-инварианты
      expect(meta.id).toBe(id);
      expect(meta.minPlayers).toBeGreaterThan(0);
      expect(meta.minPlayers).toBeLessThanOrEqual(meta.maxPlayers);
      expect(meta.durationSec).toBeGreaterThan(0);

      // схема принимает образец и отклоняет мусор
      const sample = mod.schema.parseInput(mod.schema.sample);
      expect(sample).toBeDefined();
      expect(() => mod.schema.parseInput({ nope: true })).toThrow();

      // broadcast/private — сериализуемы (§5.2)
      expect(jsonRoundtrip(mod.default.getBroadcastState())).toBeDefined();
      for (const p of PLAYERS) {
        expect(jsonRoundtrip(mod.default.getPrivateState(p.id))).toBeDefined();
      }

      h.session.advance(FIXED_DT);
      h.session.abort();
      h.session.reset();
    }
  });

  it('контракт-совместимая игра проходит полный цикл без утечек', async () => {
    const fake = makeFakeGame({ id: 'probe' });
    const h = makeHarness();
    h.session.setPlayers(PLAYERS);

    await h.session.startGame(fake.entry, 1);
    h.session.advance(FIXED_DT);
    h.session.abort();
    h.session.reset();

    expect(fake.calls).toContain('setup');
    expect(fake.calls).toContain('tick');
    expect(fake.calls).toContain('dispose');
  });
});
