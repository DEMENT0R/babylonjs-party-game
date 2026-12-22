import type { MiniGame } from '@/core/contracts/MiniGame';
import type { GameContext } from '@/core/contracts/GameContext';
import type { GameSchema, GameModule } from '@/core/contracts/schema';
import type { PlayerInput } from '@/core/contracts/types';
import type { GameEntry } from '@/games/registry';
import { isRecord } from '@/shared/validate';

export interface FakeGameOptions {
  id?: string;
  endOnTick?: number;
}

export interface FakeGameHarness {
  game: MiniGame;
  schema: GameSchema;
  mod: GameModule;
  entry: GameEntry;
  calls: string[];
  receivedInput: PlayerInput[];
  ticks(): number;
  ctx(): GameContext | null;
}

/** Минимально совместимая с контрактом игра для тестов lifecycle/router. */
export function makeFakeGame(opts: FakeGameOptions = {}): FakeGameHarness {
  const id = opts.id ?? 'fake';
  const calls: string[] = [];
  const receivedInput: PlayerInput[] = [];
  let context: GameContext | null = null;
  let tickCount = 0;

  const game: MiniGame = {
    meta: {
      id,
      titleKey: 'game.fake.title',
      minPlayers: 1,
      maxPlayers: 8,
      durationSec: 30,
      inputs: ['phone'],
      flags: { enabled: true },
    },
    async setup(c: GameContext) {
      calls.push('setup');
      context = c;
      c.createScene();
    },
    onPlayerJoin() {
      calls.push('join');
    },
    onPlayerLeave() {
      calls.push('leave');
    },
    onInput(_pid, input) {
      calls.push('input');
      receivedInput.push(input);
    },
    tick() {
      calls.push('tick');
      tickCount += 1;
      if (opts.endOnTick !== undefined && tickCount >= opts.endOnTick && context) {
        context.requestEnd({}, 'completed');
      }
    },
    getBroadcastState() {
      return { id, ticks: tickCount };
    },
    getPrivateState() {
      return { secret: 'x' };
    },
    end() {
      return { scores: { p1: 1 }, reason: 'completed' };
    },
    dispose() {
      calls.push('dispose');
    },
  };

  const schema: GameSchema = {
    parseInput(payload) {
      if (!isRecord(payload) || typeof payload['kind'] !== 'string') {
        throw new TypeError('payload без kind');
      }
      return { kind: 'button', payload };
    },
    sample: { kind: 'button', value: 1 },
  };

  const mod: GameModule = { default: game, schema };
  const entry: GameEntry = { load: async () => mod, meta: game.meta };

  return {
    game,
    schema,
    mod,
    entry,
    calls,
    receivedInput,
    ticks: () => tickCount,
    ctx: () => context,
  };
}
