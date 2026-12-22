import type { GameModule } from '@/core/contracts/schema';
import type { GameMeta } from '@/core/contracts/types';
import { meta as dobivashkaMeta } from './dobivashka/meta';
import { meta as sumatorioMeta } from './sumatorio/meta';

/**
 * Точка входа игры в ростер (§8.5). `meta` — статическая сводка для фильтра
 * допустимости (§6.3): перечислять ростер без eager `load()` тяжёлого чанка.
 */
export interface GameEntry {
  load: () => Promise<GameModule>;
  meta: GameMeta;
}

export const games = {
  dobivashka: { load: () => import('./dobivashka'), meta: dobivashkaMeta },
  sumatorio: { load: () => import('./sumatorio'), meta: sumatorioMeta },
} satisfies Record<string, GameEntry>;

export type GameId = keyof typeof games;
