import type { InputCapability, PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { GameEntry } from '@/games/registry';
import type { LobbyPhase, LobbyState, VoteOption } from '@/shared/lobby';

export interface LobbyConfig {
  voteDurationMs: number;
  recentExcludeCount: number;
  availableInputs: InputCapability[];
}

export const DEFAULT_LOBBY_CONFIG: LobbyConfig = {
  voteDurationMs: 15000,
  recentExcludeCount: 2,
  availableInputs: ['phone'],
};

export type ResolveMethod = 'majority' | 'roulette' | 'random' | 'forced' | 'skipped';

export interface VoteOutcome {
  gameId: string;
  method: ResolveMethod;
  counts: Record<string, number>;
  leaders: string[];
}

function hasAnyInput(gameInputs: InputCapability[], available: InputCapability[]): boolean {
  if (gameInputs.length === 0) return true;
  return gameInputs.some((i) => available.includes(i));
}

function countVotes(votes: Map<PlayerId, string>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const gameId of votes.values()) counts[gameId] = (counts[gameId] ?? 0) + 1;
  return counts;
}

function topLeaders(counts: Record<string, number>): string[] {
  const max = Math.max(0, ...Object.values(counts));
  if (max === 0) return [];
  return Object.keys(counts).filter((k) => counts[k] === max);
}

/**
 * Чистая логика лобби (§6): допустимость, голосование «одна за раз», рулетка,
 * ведущий, опоздавшие/отключившиеся, турнирная таблица. Не знает о сети/UI.
 */
export class LobbyEngine {
  private phase: LobbyPhase = 'waiting';
  private players: PlayerRef[] = [];
  private readonly spectators = new Set<PlayerId>();
  private directorId: PlayerId | null = null;
  private recentlyPlayed: string[] = [];
  private scores: ScoreMap = {};
  private options: VoteOption[] = [];
  private minPlayersNeeded = 0;
  private readonly votes = new Map<PlayerId, string>();
  private timerEndsAt: number | null = null;
  private nextGameId: string | null = null;
  private lastWinner: string | null = null;
  private lastResults: ScoreMap | null = null;
  private config: LobbyConfig;

  constructor(
    private readonly roomCode: string,
    config: Partial<LobbyConfig> = {},
  ) {
    this.config = { ...DEFAULT_LOBBY_CONFIG, ...config };
  }

  get currentPhase(): LobbyPhase {
    return this.phase;
  }

  get decidedGame(): string | null {
    return this.nextGameId;
  }

  configure(patch: Partial<LobbyConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  addPlayer(ref: PlayerRef): void {
    if (this.players.some((p) => p.id === ref.id)) return;
    this.players.push(ref);
    if (this.scores[ref.id] === undefined) this.scores[ref.id] = 0;
  }

  removePlayer(playerId: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== playerId);
    this.votes.delete(playerId);
    this.spectators.delete(playerId);
    if (this.directorId === playerId) this.directorId = null;
  }

  setDirector(playerId: PlayerId): void {
    this.directorId = playerId;
  }

  isSpectator(playerId: PlayerId): boolean {
    return this.spectators.has(playerId);
  }

  markSpectator(playerId: PlayerId): void {
    if (this.players.some((p) => p.id === playerId)) this.spectators.add(playerId);
  }

  activePlayers(): PlayerRef[] {
    return this.players.filter((p) => !this.spectators.has(p.id));
  }

  /** Минимальное число игроков, при котором появится хотя бы одна допустимая игра. */
  minPlayersFor(entries: Record<string, GameEntry>): number {
    let min = Infinity;
    for (const entry of Object.values(entries)) {
      const meta = entry.meta;
      if (!meta.flags.enabled) continue;
      if (!hasAnyInput(meta.inputs, this.config.availableInputs)) continue;
      min = Math.min(min, meta.minPlayers);
    }
    return min === Infinity ? 0 : min;
  }

  /** Допустимые игры (§6.3): enabled, min/max, ввод, не в «недавних», beta отдельно. */
  computeEligibility(entries: Record<string, GameEntry>): {
    standard: VoteOption[];
    beta: VoteOption[];
  } {
    const n = this.players.length;
    const recent = this.recentlyPlayed.slice(0, this.config.recentExcludeCount);
    const standard: VoteOption[] = [];
    const beta: VoteOption[] = [];
    for (const [id, entry] of Object.entries(entries)) {
      const meta = entry.meta;
      if (!meta.flags.enabled) continue;
      if (meta.minPlayers > n || n > meta.maxPlayers) continue;
      if (recent.includes(id)) continue;
      if (!hasAnyInput(meta.inputs, this.config.availableInputs)) continue;
      const option: VoteOption = { gameId: id, titleKey: meta.titleKey, beta: !!meta.flags.beta };
      (meta.flags.beta ? beta : standard).push(option);
    }
    return { standard, beta };
  }

  beginVoting(entries: Record<string, GameEntry>): void {
    this.spectators.clear();
    this.votes.clear();
    this.nextGameId = null;
    const { standard, beta } = this.computeEligibility(entries);
    this.options = [...standard, ...beta];
    this.minPlayersNeeded = this.minPlayersFor(entries);
    this.phase = 'voting';
    this.timerEndsAt = Date.now() + this.config.voteDurationMs;
  }

  castVote(playerId: PlayerId, gameId: string | null): void {
    if (this.phase !== 'voting') return;
    if (this.spectators.has(playerId)) return;
    if (!this.players.some((p) => p.id === playerId)) return;
    if (gameId === null) {
      this.votes.delete(playerId); // воздержался — голос отзывается
      return;
    }
    if (!this.options.some((o) => o.gameId === gameId)) return;
    this.votes.set(playerId, gameId);
  }

  /** Время вышло → определить игру (большинство/рулетка/случайная). */
  tick(now: number, rng: () => number): void {
    if (this.phase === 'voting' && this.timerEndsAt !== null && now >= this.timerEndsAt) {
      this.resolveVoting(rng);
    }
  }

  resolveVoting(rng: () => number): VoteOutcome | null {
    if (this.phase !== 'voting') return null;
    const counts = countVotes(this.votes);
    const leaders = topLeaders(counts);
    let gameId: string | null;
    let method: ResolveMethod;
    if (leaders.length === 1) {
      gameId = leaders[0];
      method = 'majority';
    } else if (leaders.length > 1) {
      gameId = leaders[Math.floor(rng() * leaders.length)];
      method = 'roulette';
    } else if (this.options.length > 0) {
      gameId = this.options[Math.floor(rng() * this.options.length)].gameId;
      method = 'random';
    } else {
      gameId = null;
      method = 'random';
    }
    if (gameId === null) return null;
    this.nextGameId = gameId;
    this.phase = 'countdown';
    this.timerEndsAt = null;
    return { gameId, method, counts, leaders };
  }

  /** Ведущий: принудительный выбор (пропускает голосование). */
  forcePick(gameId: string): void {
    this.votes.clear();
    this.nextGameId = gameId;
    this.phase = 'countdown';
    this.timerEndsAt = null;
  }

  /** Ведущий: пропустить таймер голосования и решить сейчас. */
  skipVote(rng: () => number): VoteOutcome | null {
    return this.resolveVoting(rng);
  }

  kick(playerId: PlayerId): void {
    this.removePlayer(playerId);
  }

  /** Ведущий: завершить сессию → финальный подиум (§6.5). */
  beginFinale(): void {
    this.phase = 'finale';
    this.timerEndsAt = null;
    this.nextGameId = null;
  }

  /** Вернуться в ожидание игроков, не трогая счёт (например, слишком мало игроков). */
  returnToWaiting(): void {
    this.phase = 'waiting';
    this.options = [];
    this.votes.clear();
    this.timerEndsAt = null;
    this.nextGameId = null;
    this.spectators.clear();
  }

  /** Реванш: новая сессия с теми же игроками, очки сброшены. */
  rematch(): void {
    for (const id of Object.keys(this.scores)) this.scores[id] = 0;
    this.recentlyPlayed = [];
    this.lastResults = null;
    this.lastWinner = null;
    this.nextGameId = null;
    this.spectators.clear();
    this.phase = 'waiting';
  }

  /** Топ-N турнирной таблицы для подиума. */
  podium(n = 3): Array<{ player: PlayerRef; score: number }> {
    return this.standings().slice(0, n);
  }

  /** Итоги игры → турнирная таблица, «недавние», results. */
  recordResult(scores: ScoreMap, winner: PlayerId | null): void {
    for (const [id, s] of Object.entries(scores)) {
      this.scores[id] = (this.scores[id] ?? 0) + s;
    }
    this.lastResults = scores;
    this.lastWinner = winner;
    if (this.nextGameId) {
      this.recentlyPlayed.push(this.nextGameId);
      this.recentlyPlayed = this.recentlyPlayed.slice(-this.config.recentExcludeCount);
    }
    this.nextGameId = null;
    this.phase = 'results';
  }

  standings(): Array<{ player: PlayerRef; score: number }> {
    return this.players
      .map((p) => ({ player: p, score: this.scores[p.id] ?? 0 }))
      .sort((a, b) => b.score - a.score);
  }

  snapshot(): LobbyState {
    const votes: Record<string, string> = {};
    for (const [k, v] of this.votes) votes[k] = v;
    return {
      phase: this.phase,
      roomCode: this.roomCode,
      players: [...this.players],
      spectators: [...this.spectators],
      directorId: this.directorId,
      options: [...this.options],
      votes,
      minPlayersNeeded: this.minPlayersNeeded,
      timerEndsAt: this.timerEndsAt,
      recentlyPlayed: [...this.recentlyPlayed],
      lastResults: this.lastResults,
      lastWinner: this.lastWinner,
      nextGameId: this.nextGameId,
      scores: { ...this.scores },
    };
  }
}
