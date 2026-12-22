import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type CharadesPhase = 'acting' | 'finished';

export interface CharadesBroadcast {
  phase: CharadesPhase;
  round: number;
  totalRounds: number;
  actorId: PlayerId | null;
  timeLeft: number;
  guessedCount: number;
  scores: ScoreMap;
}

export interface CharadesPrivate {
  phase: CharadesPhase;
  isActor: boolean;
  /** Секретное слово — только актёру. */
  word: string | null;
  score: number;
}

export interface CharadesConfig {
  roundTimeSec: number;
  pointsPerWord: number;
}

const DEFAULT_CONFIG: CharadesConfig = {
  roundTimeSec: 60,
  pointsPerWord: 2,
};

export const DEFAULT_WORDS = [
  'робот',
  'пловец',
  'пингвин',
  'гитарист',
  'самолёт',
  'снеговик',
  'танцор',
  'космонавт',
  'повар',
  'футболист',
  'зеркало',
  'лифт',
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

/** Чистая логика «Шарад» (§7.3): актёр показывает слово, остальные угадывают вживую. */
export class CharadesLogic {
  private players: PlayerRef[];
  private readonly config: CharadesConfig;
  private readonly words: string[];

  private phase: CharadesPhase = 'acting';
  private round = 1;
  private timeLeft: number;
  private wordIndex = 0;
  private guessedCount = 0;
  private scores: ScoreMap = {};
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<CharadesConfig> = {}, words: string[] = DEFAULT_WORDS) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.words = shuffle(words, rng);
    this.timeLeft = this.config.roundTimeSec;
    for (const p of this.players) this.scores[p.id] = 0;
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return this.players.length;
  }

  get actorId(): PlayerId | null {
    return this.players[(this.round - 1) % this.players.length]?.id ?? null;
  }

  get wordForActor(): string {
    return this.words[this.wordIndex % this.words.length] ?? '';
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase !== 'acting' || playerId !== this.actorId) return;
    if (input.kind !== 'button' || !isRecord(input.payload)) return;
    const action = input.payload['action'];
    if (action === 'guessed') {
      this.scores[playerId] = (this.scores[playerId] ?? 0) + this.config.pointsPerWord;
      this.guessedCount += 1;
      this.wordIndex += 1;
    } else if (action === 'skipped') {
      this.wordIndex += 1;
    }
  }

  tick(dt: number): void {
    if (this.phase !== 'acting') return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) this.advanceRound();
  }

  getBroadcast(): CharadesBroadcast {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      actorId: this.actorId,
      timeLeft: this.timeLeft,
      guessedCount: this.guessedCount,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): CharadesPrivate {
    return {
      phase: this.phase,
      isActor: playerId === this.actorId,
      word: playerId === this.actorId ? this.wordForActor : null,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private advanceRound(): void {
    if (this.round >= this.totalRounds) {
      this.phase = 'finished';
      this._finished = true;
    } else {
      this.round += 1;
      this.timeLeft = this.config.roundTimeSec;
      this.wordIndex = 0;
      this.guessedCount = 0;
    }
  }
}
