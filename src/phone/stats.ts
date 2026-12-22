import { isRecord } from '@/shared/validate';

/**
 * Индивидуальная статистика игрока. Хранится на устройстве (localStorage),
 * без регистрации и без бэкенда: телефон сам обновляет её по `game-end`
 * от хоста. Единица правды — этот файл + чистая логика `recordGame`.
 */

export interface GameStat {
  played: number;
  wins: number;
  totalScore: number;
  bestScore: number;
}

export interface PlayerStats {
  version: 1;
  gamesPlayed: number;
  wins: number;
  totalScore: number;
  bestScore: number;
  currentStreak: number;
  bestStreak: number;
  byGame: Record<string, GameStat>;
}

export const STATS_KEY = 'bpg.stats';

export function emptyStats(): PlayerStats {
  return {
    version: 1,
    gamesPlayed: 0,
    wins: 0,
    totalScore: 0,
    bestScore: 0,
    currentStreak: 0,
    bestStreak: 0,
    byGame: {},
  };
}

function num(v: unknown, d: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}

function normalize(v: unknown): PlayerStats {
  const base = emptyStats();
  if (!isRecord(v)) return base;
  const byGame: Record<string, GameStat> = {};
  if (isRecord(v['byGame'])) {
    for (const [k, g] of Object.entries(v['byGame'])) {
      if (!isRecord(g)) continue;
      byGame[k] = {
        played: num(g['played'], 0),
        wins: num(g['wins'], 0),
        totalScore: num(g['totalScore'], 0),
        bestScore: num(g['bestScore'], 0),
      };
    }
  }
  return {
    version: 1,
    gamesPlayed: num(v['gamesPlayed'], 0),
    wins: num(v['wins'], 0),
    totalScore: num(v['totalScore'], 0),
    bestScore: num(v['bestScore'], 0),
    currentStreak: num(v['currentStreak'], 0),
    bestStreak: num(v['bestStreak'], 0),
    byGame,
  };
}

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return emptyStats();
    return normalize(JSON.parse(raw));
  } catch {
    return emptyStats();
  }
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    /* приватный режим / нет доступа */
  }
}

/**
 * Чистая запись одной сыгранной игры. Не трогает localStorage — тестируема.
 * Возвращает новый объект статистики (исходный не мутируется).
 */
export function recordGame(stats: PlayerStats, gameId: string, myScore: number, won: boolean): PlayerStats {
  const g = stats.byGame[gameId] ?? { played: 0, wins: 0, totalScore: 0, bestScore: 0 };
  const currentStreak = won ? stats.currentStreak + 1 : 0;
  return {
    ...stats,
    gamesPlayed: stats.gamesPlayed + 1,
    wins: stats.wins + (won ? 1 : 0),
    totalScore: stats.totalScore + myScore,
    bestScore: Math.max(stats.bestScore, myScore),
    currentStreak,
    bestStreak: Math.max(stats.bestStreak, currentStreak),
    byGame: {
      ...stats.byGame,
      [gameId]: {
        played: g.played + 1,
        wins: g.wins + (won ? 1 : 0),
        totalScore: g.totalScore + myScore,
        bestScore: Math.max(g.bestScore, myScore),
      },
    },
  };
}

/** Локальные достижения (без сервера): id + проверка. Пороги понятные и достижимые. */
export const ACHIEVEMENTS: Array<{ id: string; check: (s: PlayerStats) => boolean }> = [
  { id: 'first-game', check: (s) => s.gamesPlayed >= 1 },
  { id: 'first-win', check: (s) => s.wins >= 1 },
  { id: 'streak-3', check: (s) => s.bestStreak >= 3 },
  { id: 'streak-5', check: (s) => s.bestStreak >= 5 },
  { id: 'century', check: (s) => s.bestScore >= 100 },
  { id: 'all-rounder', check: (s) => Object.keys(s.byGame).length >= 5 },
];

export function earnedAchievements(stats: PlayerStats): string[] {
  return ACHIEVEMENTS.filter((a) => a.check(stats)).map((a) => a.id);
}

/** Процент побед (0 при отсутствии игр). */
export function winRate(stats: PlayerStats): number {
  if (stats.gamesPlayed === 0) return 0;
  return Math.round((stats.wins / stats.gamesPlayed) * 100);
}
