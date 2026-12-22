import type { GameModule } from '@/core/contracts/schema';
import type { GameMeta } from '@/core/contracts/types';
import { meta as dobivashkaMeta } from './dobivashka/meta';
import { meta as sumatorioMeta } from './sumatorio/meta';
import { meta as pravdaMeta } from './pravda-ili-lazha/meta';
import { meta as karakuliMeta } from './karakuli/meta';
import { meta as zombieTagMeta } from './zombie-tag/meta';
import { meta as footballChaosMeta } from './football-chaos/meta';
import { meta as racingChaosMeta } from './racing-chaos/meta';
import { meta as snowboardCrashMeta } from './snowboard-crash/meta';
import { meta as charadesMeta } from './charades/meta';
import { meta as hotBombMeta } from './hot-bomb/meta';
import { meta as towerMeta } from './tower/meta';
import { meta as bridgeDisasterMeta } from './bridge-disaster/meta';
import { meta as keepyUppyMeta } from './keepy-uppy/meta';
import { meta as triviaMeta } from './trivia/meta';
import { meta as justOneMeta } from './just-one/meta';
import { meta as mostLikelyMeta } from './most-likely/meta';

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
  'pravda-ili-lazha': { load: () => import('./pravda-ili-lazha'), meta: pravdaMeta },
  karakuli: { load: () => import('./karakuli'), meta: karakuliMeta },
  'zombie-tag': { load: () => import('./zombie-tag'), meta: zombieTagMeta },
  'football-chaos': { load: () => import('./football-chaos'), meta: footballChaosMeta },
  'racing-chaos': { load: () => import('./racing-chaos'), meta: racingChaosMeta },
  'snowboard-crash': { load: () => import('./snowboard-crash'), meta: snowboardCrashMeta },
  charades: { load: () => import('./charades'), meta: charadesMeta },
  'hot-bomb': { load: () => import('./hot-bomb'), meta: hotBombMeta },
  tower: { load: () => import('./tower'), meta: towerMeta },
  'bridge-disaster': { load: () => import('./bridge-disaster'), meta: bridgeDisasterMeta },
  'keepy-uppy': { load: () => import('./keepy-uppy'), meta: keepyUppyMeta },
  trivia: { load: () => import('./trivia'), meta: triviaMeta },
  'just-one': { load: () => import('./just-one'), meta: justOneMeta },
  'most-likely': { load: () => import('./most-likely'), meta: mostLikelyMeta },
} satisfies Record<string, GameEntry>;

export type GameId = keyof typeof games;
