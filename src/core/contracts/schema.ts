import type { PlayerInput } from './types';
import type { MiniGame } from './MiniGame';

/** Схема сообщений игры (§5.3): валидирует payload ввода до доставки. */
export interface GameSchema {
  parseInput(payload: unknown): PlayerInput;
  /** Пример валидного payload — для conformance-проверки схемы. */
  sample: unknown;
}

/** Модуль игры: экземпляр MiniGame + схема для маршрутизации. */
export interface GameModule {
  default: MiniGame;
  schema: GameSchema;
}
