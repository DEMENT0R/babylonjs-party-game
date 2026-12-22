import type { PlayerId, PlayerRef } from '@/shared/types';
import type { EndResult, GameMeta, PlayerInput } from './types';
import type { GameContext } from './GameContext';

/**
 * Единственный контракт, который видит игра (§8.2).
 * Игры — плагины: реализуют этот интерфейс и больше ничего о хосте не знают.
 */
export interface MiniGame {
  readonly meta: GameMeta;
  setup(ctx: GameContext): Promise<void>;
  onPlayerJoin(player: PlayerRef): void;
  onPlayerLeave(playerId: PlayerId): void;
  onInput(playerId: PlayerId, input: PlayerInput): void;
  tick(dt: number): void;
  getBroadcastState(): unknown;
  getPrivateState(playerId: PlayerId): unknown;
  end(): EndResult;
  dispose(): void;
}
