import type { GameModule } from '@/core/contracts/schema';

/** Точка входа игры в ростер: lazy `import()` + флаги доступности (§8.5). */
export interface GameEntry {
  load: () => Promise<GameModule>;
  enabled: boolean;
  beta?: boolean;
}

export const games = {} satisfies Record<string, GameEntry>;

export type GameId = keyof typeof games;
