import type { Scene } from '@babylonjs/core';
import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { GameContext } from './contracts/GameContext';
import type { EndReason } from './contracts/types';

/** Зависимости фабрики — поставляются lifecycle-ом; игра их не видит. */
export interface GameContextDeps {
  gameId: string;
  players: PlayerRef[];
  createScene: () => Scene;
  assetsBase: (path: string) => string;
  broadcast: (msg: unknown) => void;
  sendPrivate: (playerId: PlayerId, msg: unknown) => void;
  announce: (text: string) => void;
  setTimer: (seconds: number) => void;
  setScores: (scores: ScoreMap) => void;
  requestEnd: (scores: ScoreMap, reason: EndReason) => void;
  random: () => number;
}

/** Фабрика песочницы (§8.3): игра получает только этот узкий объект. */
export function createGameContext(deps: GameContextDeps): GameContext {
  return {
    gameId: deps.gameId,
    players: deps.players,
    createScene: deps.createScene,
    assets: deps.assetsBase,
    broadcast: deps.broadcast,
    sendPrivate: deps.sendPrivate,
    announce: deps.announce,
    setTimer: deps.setTimer,
    setScores: deps.setScores,
    requestEnd: deps.requestEnd,
    random: deps.random,
  };
}
