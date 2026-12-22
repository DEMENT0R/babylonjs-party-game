import type { GameModule } from '@/core/contracts/schema';
import type { GameMeta } from '@/core/contracts/types';

/**
 * Точка входа игры в ростер (§8.5). `meta` — статическая сводка для фильтра
 * допустимости (§6.3): перечислять ростер без eager `load()` тяжёлого чанка.
 */
export interface GameEntry {
  load: () => Promise<GameModule>;
  meta: GameMeta;
}

export const games = {} satisfies Record<string, GameEntry>;

export type GameId = keyof typeof games;
