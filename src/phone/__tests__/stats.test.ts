import { describe, it, expect } from 'vitest';
import {
  emptyStats,
  recordGame,
  earnedAchievements,
  winRate,
  ACHIEVEMENTS,
} from '../stats';

describe('статистика игрока (чистая логика)', () => {
  it('пустая статистика', () => {
    expect(emptyStats().gamesPlayed).toBe(0);
    expect(emptyStats().byGame).toEqual({});
  });

  it('recordGame накапливает игры/очки/победы и не мутирует исходник', () => {
    const a = emptyStats();
    const b = recordGame(a, 'dobivashka', 12, true);
    expect(b.gamesPlayed).toBe(1);
    expect(b.wins).toBe(1);
    expect(b.totalScore).toBe(12);
    expect(b.bestScore).toBe(12);
    expect(b.byGame['dobivashka']).toEqual({ played: 1, wins: 1, totalScore: 12, bestScore: 12 });
    expect(a.gamesPlayed).toBe(0); // исходник не изменён
  });

  it('серия побед растёт и сбрасывается на поражении', () => {
    let s = emptyStats();
    s = recordGame(s, 'a', 10, true);
    s = recordGame(s, 'a', 10, true);
    expect(s.currentStreak).toBe(2);
    expect(s.bestStreak).toBe(2);
    s = recordGame(s, 'a', 0, false);
    expect(s.currentStreak).toBe(0);
    expect(s.bestStreak).toBe(2); // лучшая сохраняется
  });

  it('процент побед', () => {
    let s = emptyStats();
    s = recordGame(s, 'a', 5, true);
    s = recordGame(s, 'a', 0, false);
    expect(winRate(s)).toBe(50);
    expect(winRate(emptyStats())).toBe(0);
  });

  it('достижения: пороги и уникальность id', () => {
    expect(earnedAchievements(emptyStats())).toEqual([]);
    let s = emptyStats();
    s = recordGame(s, 'a', 1, true);
    const first = earnedAchievements(s);
    expect(first).toContain('first-game');
    expect(first).toContain('first-win');
    expect(first).not.toContain('streak-3');

    // century
    let c = emptyStats();
    c = recordGame(c, 'a', 120, true);
    expect(earnedAchievements(c)).toContain('century');

    // all-rounder
    let r = emptyStats();
    for (const g of ['a', 'b', 'c', 'd', 'e']) r = recordGame(r, g, 1, false);
    expect(earnedAchievements(r)).toContain('all-rounder');

    // id уникальны
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
