import type { Scene } from '@babylonjs/core';
import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { EndReason } from './types';

/**
 * Песочница игры (§8.3): всё, к чему игра имеет доступ.
 * Нет доступа к другим играм, сырому транспорту, лобби или чужим private-данным.
 */
export interface GameContext {
  readonly gameId: string;
  readonly players: PlayerRef[];
  /** Своя изолированная Babylon-сцена. */
  createScene(): Scene;
  /** URL ассета внутри namespace игры: `games/<id>/assets/<path>`. */
  assets(path: string): string;
  broadcast(msg: unknown): void;
  sendPrivate(playerId: PlayerId, msg: unknown): void;
  announce(text: string): void;
  setTimer(seconds: number): void;
  setScores(scores: ScoreMap): void;
  requestEnd(scores: ScoreMap, reason: EndReason): void;
  /** Детерминированный ГСЧ (общий для всей симуляции игры). */
  random(): number;
}
