import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type MostLikelyPhase = 'voting' | 'reveal' | 'finished';

export interface MostLikelyBroadcast {
  phase: MostLikelyPhase;
  round: number;
  totalRounds: number;
  prompt: string;
  /** Число голосов за каждого игрока (reveal). */
  voteCounts: Record<PlayerId, number>;
  winners: PlayerId[];
  /** Упорядоченный список игроков (индекс = вариант голосования). */
  playerIds: PlayerId[];
  scores: ScoreMap;
}

export interface MostLikelyPrivate {
  phase: MostLikelyPhase;
  hasVoted: boolean;
  myVote: number | null;
  score: number;
}

export interface MostLikelyConfig {
  totalRounds: number;
  voteTimeSec: number;
  revealTimeSec: number;
  pointsForWinning: number;
  pointsForVoter: number;
}

const DEFAULT_CONFIG: MostLikelyConfig = {
  totalRounds: 3,
  voteTimeSec: 15,
  revealTimeSec: 4,
  pointsForWinning: 1,
  pointsForVoter: 1,
};

export const DEFAULT_PROMPTS = [
  'Кто из нас скорее всего станет миллионером?',
  'Кто из нас проспит завтра?',
  'Кто из нас первым закажет пиццу?',
  'Кто из нас выиграет в казино?',
  'Кто из нас забывает дни рождения?',
  'Кто из нас станет знаменитым?',
  'Кто из нас самый авантюрный?',
  'Кто из нас последним уйдёт с вечеринки?',
];

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

/** Чистая логика «Кто из нас?» (§7.3): суперлативы, голосование за игрока. */
export class MostLikelyLogic {
  private players: PlayerRef[];
  private readonly config: MostLikelyConfig;
  private readonly prompts: string[];

  private phase: MostLikelyPhase = 'voting';
  private round = 1;
  private votes = new Map<PlayerId, number>();
  private voteCounts: Record<PlayerId, number> = {};
  private winners: PlayerId[] = [];
  private scores: ScoreMap = {};
  private timer = 0;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<MostLikelyConfig> = {}, prompts: string[] = DEFAULT_PROMPTS) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.prompts = shuffle(prompts, rng);
    for (const p of this.players) this.scores[p.id] = 0;
    this.startRound(1);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return Math.min(this.config.totalRounds, this.prompts.length);
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.votes.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase !== 'voting' || input.kind !== 'select') return;
    if (!isRecord(input.payload) || typeof input.payload['index'] !== 'number') return;
    if (this.votes.has(playerId)) return;
    const index = input.payload['index'];
    if (index < 0 || index >= this.players.length) return;
    this.votes.set(playerId, index);
    if (this.votes.size >= this.players.length) this.reveal();
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.phase === 'voting') {
      this.reveal();
    } else if (this.phase === 'reveal') {
      this.next();
    }
  }

  getBroadcast(): MostLikelyBroadcast {
    const revealed = this.phase === 'reveal' || this.phase === 'finished';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      prompt: this.prompts[this.round - 1] ?? '',
      voteCounts: revealed ? { ...this.voteCounts } : {},
      winners: revealed ? [...this.winners] : [],
      playerIds: this.players.map((p) => p.id),
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): MostLikelyPrivate {
    return {
      phase: this.phase,
      hasVoted: this.votes.has(playerId),
      myVote: this.votes.get(playerId) ?? null,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'voting';
    this.votes.clear();
    this.voteCounts = {};
    this.winners = [];
    this.timer = this.config.voteTimeSec;
  }

  private reveal(): void {
    this.voteCounts = {};
    for (const index of this.votes.values()) {
      const id = this.players[index]?.id;
      if (id) this.voteCounts[id] = (this.voteCounts[id] ?? 0) + 1;
    }
    const max = Math.max(0, ...Object.values(this.voteCounts));
    this.winners = max > 0 ? Object.keys(this.voteCounts).filter((id) => this.voteCounts[id] === max) : [];
    for (const id of this.winners) {
      this.scores[id] = (this.scores[id] ?? 0) + this.config.pointsForWinning;
    }
    for (const [voterId, index] of this.votes) {
      const votedId = this.players[index]?.id;
      if (votedId && this.winners.includes(votedId)) {
        this.scores[voterId] = (this.scores[voterId] ?? 0) + this.config.pointsForVoter;
      }
    }
    this.phase = 'reveal';
    this.timer = this.config.revealTimeSec;
  }

  private next(): void {
    if (this.round >= this.totalRounds) {
      this.phase = 'finished';
      this._finished = true;
    } else {
      this.startRound(this.round + 1);
    }
  }
}
