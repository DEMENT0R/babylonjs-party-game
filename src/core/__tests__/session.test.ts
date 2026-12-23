import { describe, it, expect } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { Session, SNAPSHOT_DT } from '../lifecycle/session';
import type { SessionEvents, SessionPhase } from '../lifecycle/session';
import { makeFakeGame } from '../../../tests/helpers/fakeGame';
import { makeEnvelope } from '@/shared/protocol';
import type { PlayerRef } from '@/shared/types';

const PLAYERS: PlayerRef[] = [
  { id: 'p1', name: 'A', avatar: '🦊' },
  { id: 'p2', name: 'B', avatar: '🐸' },
];

interface Harness {
  session: Session;
  scene: Scene;
  phases: SessionPhase[];
  broadcasts: unknown[];
  privateMsgs: Array<{ id: string; msg: unknown }>;
  ended: unknown[];
}

function makeHarness(): Harness {
  const scene = new Scene(new NullEngine());
  const phases: SessionPhase[] = [];
  const broadcasts: unknown[] = [];
  const privateMsgs: Array<{ id: string; msg: unknown }> = [];
  const ended: unknown[] = [];

  const events: SessionEvents = {
    onPhaseChange: (p) => phases.push(p),
    onEnd: (r) => ended.push(r),
    broadcast: (m) => broadcasts.push(m),
    sendPrivate: (id, m) => privateMsgs.push({ id, msg: m }),
    announce: () => {},
    setTimer: () => {},
    setScores: () => {},
    createScene: () => scene,
  };

  const session = new Session(events);
  return { session, scene, phases, broadcasts, privateMsgs, ended };
}

describe('Session', () => {
  it('проходит lifecycle lobby→loading→running→results→lobby', async () => {
    const h = makeHarness();
    const fake = makeFakeGame();
    h.session.setPlayers(PLAYERS);

    expect(h.session.currentPhase).toBe('lobby');
    await h.session.startGame(fake.entry, 42);
    expect(h.session.currentPhase).toBe('running');
    expect(fake.calls).toContain('setup');
    expect(fake.calls).toContain('join');

    h.session.abort();
    expect(h.session.currentPhase).toBe('results');
    expect(h.ended).toHaveLength(1);

    h.session.reset();
    expect(h.session.currentPhase).toBe('lobby');
    expect(fake.calls).toContain('dispose');
    expect(h.session.activeGameId).toBeNull();
  });

  it('делает детерминированный фикс. шаг', async () => {
    const h = makeHarness();
    const fake = makeFakeGame();
    await h.session.startGame(fake.entry, 1);

    h.session.advance(0.05); // ровно 3 тика при FIXED_DT=1/60
    expect(fake.ticks()).toBe(3);
    expect(h.session.currentPhase).toBe('running');
  });

  it('завершается по requestEnd из игры', async () => {
    const h = makeHarness();
    const fake = makeFakeGame({ endOnTick: 2 });
    await h.session.startGame(fake.entry, 1);

    h.session.advance(0.05); // тики 1..3, но на 2-м игра просит конец
    expect(fake.ticks()).toBe(2);
    expect(h.session.currentPhase).toBe('results');
    expect(h.ended).toHaveLength(1);
  });

  it('шлёт снапшоты не чаще SNAPSHOT_DT', async () => {
    const h = makeHarness();
    const fake = makeFakeGame();
    h.session.setPlayers(PLAYERS);
    await h.session.startGame(fake.entry, 1);

    h.session.advance(SNAPSHOT_DT); // один период — один broadcast
    expect(h.broadcasts).toHaveLength(1);
    expect(h.privateMsgs).toHaveLength(PLAYERS.length);
  });

  it('маршрутизирует ввод только в активную игру', async () => {
    const h = makeHarness();
    const fake = makeFakeGame();
    await h.session.startGame(fake.entry, 1);

    const ok = h.session.handleMessage('p1', makeEnvelope('game-input', { kind: 'x' }, 'fake'));
    expect(ok).toBe(true);
    expect(fake.receivedInput).toHaveLength(1);

    const bad = h.session.handleMessage('p1', makeEnvelope('game-input', { kind: 'x' }, 'other'));
    expect(bad).toBe(false);
    expect(fake.receivedInput).toHaveLength(1);
  });

  it('аборт во время загрузки отменяет запуск', async () => {
    const h = makeHarness();
    const fake = makeFakeGame();
    const gate = Promise.withResolvers<typeof fake.mod>();
    const entry = { meta: fake.game.meta, load: () => gate.promise };
    h.session.setPlayers(PLAYERS);

    const starting = h.session.startGame(entry, 1);
    expect(h.session.currentPhase).toBe('loading');
    h.session.abort();
    expect(h.session.currentPhase).toBe('results');
    expect(h.ended).toHaveLength(1);

    gate.resolve(fake.mod);
    expect(await starting).toBe(false);
    expect(h.session.currentPhase).toBe('results');
    expect(h.session.activeGameId).toBeNull();
    expect(fake.calls).not.toContain('setup');
  });

  it('не тикает после конца (нет утечки тиков)', async () => {
    const h = makeHarness();
    const fake = makeFakeGame({ endOnTick: 1 });
    await h.session.startGame(fake.entry, 1);

    h.session.advance(0.1);
    expect(fake.ticks()).toBe(1);
  });
});
