import type { PlayerId, PlayerRef, ScoreMap, Stroke } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type KarakuliPhase = 'drawing' | 'roundEnd' | 'finished';

export interface KarakuliBroadcast {
  phase: KarakuliPhase;
  round: number;
  totalRounds: number;
  artistId: PlayerId | null;
  /** Слово; скрыто до roundEnd/finished (скрытая информация художника). */
  word: string | null;
  strokes: Stroke[];
  /** Последние неверные догадки (живое «угадывание вслух»). */
  wrongGuesses: string[];
  /** Порядок угадавших верно (раскрывается в roundEnd). */
  correctGuessers: PlayerId[];
  scores: ScoreMap;
  /** Очки, начисленные за текущий раунд. */
  roundGains: ScoreMap;
}

export interface KarakuliPrivate {
  phase: KarakuliPhase;
  isArtist: boolean;
  /** Секретное слово — только художнику. */
  word: string | null;
  hasGuessedCorrectly: boolean;
  score: number;
}

export interface KarakuliConfig {
  roundDurationSec: number;
  intermissionSec: number;
  pointsForGuess: number;
  pointsForArtist: number;
  maxWrongGuesses: number;
}

const DEFAULT_CONFIG: KarakuliConfig = {
  roundDurationSec: 75,
  intermissionSec: 5,
  pointsForGuess: 5,
  pointsForArtist: 2,
  maxWrongGuesses: 8,
};

export const DEFAULT_WORDS = [
  'кот',
  'дом',
  'самолёт',
  'снеговик',
  'зонт',
  'рыба',
  'дерево',
  'машина',
  'робот',
  'пицца',
  'замок',
  'ракета',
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

function normalize(s: string): string {
  return s.trim().toLowerCase();
}

/** Чистая логика «Каракулей» (Skribbl-стиль, §7.3): один рисует, остальные угадывают. */
export class KarakuliLogic {
  private players: PlayerRef[];
  private readonly config: KarakuliConfig;
  private readonly words: string[];

  private phase: KarakuliPhase = 'drawing';
  private round = 1;
  private scores: ScoreMap = {};
  private strokes: Stroke[] = [];
  private readonly correctGuessers: PlayerId[] = [];
  private wrongGuesses: string[] = [];
  private roundGains: ScoreMap = {};
  private timer = 0;
  private _finished = false;

  constructor(
    players: PlayerRef[],
    rng: () => number,
    config: Partial<KarakuliConfig> = {},
    words: string[] = DEFAULT_WORDS,
  ) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.words = shuffle(words, rng);
    for (const p of this.players) this.scores[p.id] = 0;
    this.startRound(1);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return this.players.length;
  }

  get artistId(): PlayerId | null {
    return this.players[(this.round - 1) % this.players.length]?.id ?? null;
  }

  get strokesSnapshot(): Stroke[] {
    return this.strokes;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.correctGuessers.splice(this.correctGuessers.indexOf(id), 1);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (input.kind === 'stroke' && isRecord(input.payload)) {
      if (playerId === this.artistId) {
        const points = input.payload['points'];
        if (Array.isArray(points)) this.strokes.push({ points: points as Stroke['points'] });
      }
      return;
    }
    if (input.kind === 'clear') {
      if (playerId === this.artistId) this.strokes = [];
      return;
    }
    if (input.kind === 'text' && isRecord(input.payload) && typeof input.payload['text'] === 'string') {
      this.submitGuess(playerId, input.payload['text']);
    }
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    switch (this.phase) {
      case 'drawing':
        this.endRound();
        break;
      case 'roundEnd':
        this.advanceRound();
        break;
      case 'finished':
        break;
    }
  }

  getBroadcast(): KarakuliBroadcast {
    const revealed = this.phase === 'roundEnd' || this.phase === 'finished';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      artistId: this.artistId,
      word: revealed ? this.wordFor(this.round) : null,
      strokes: [...this.strokes],
      wrongGuesses: [...this.wrongGuesses],
      correctGuessers: revealed ? [...this.correctGuessers] : [],
      scores: { ...this.scores },
      roundGains: revealed ? { ...this.roundGains } : {},
    };
  }

  getPrivate(playerId: PlayerId): KarakuliPrivate {
    const isArtist = playerId === this.artistId;
    return {
      phase: this.phase,
      isArtist,
      word: isArtist ? this.wordFor(this.round) : null,
      hasGuessedCorrectly: this.correctGuessers.includes(playerId),
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private wordFor(round: number): string {
    return this.words[(round - 1) % this.words.length] ?? '';
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'drawing';
    this.strokes = [];
    this.correctGuessers.length = 0;
    this.wrongGuesses = [];
    this.roundGains = {};
    this.timer = this.config.roundDurationSec;
  }

  private submitGuess(playerId: PlayerId, text: string): void {
    if (this.phase !== 'drawing') return;
    if (playerId === this.artistId) return;
    if (this.correctGuessers.includes(playerId)) return;
    if (normalize(text) === normalize(this.wordFor(this.round))) {
      const order = this.correctGuessers.length;
      const gain = Math.max(1, this.config.pointsForGuess - order);
      this.scores[playerId] = (this.scores[playerId] ?? 0) + gain;
      this.roundGains[playerId] = (this.roundGains[playerId] ?? 0) + gain;
      if (this.artistId) {
        this.scores[this.artistId] = (this.scores[this.artistId] ?? 0) + this.config.pointsForArtist;
        this.roundGains[this.artistId] = (this.roundGains[this.artistId] ?? 0) + this.config.pointsForArtist;
      }
      this.correctGuessers.push(playerId);
      if (this.correctGuessers.length >= this.players.length - 1) this.endRound();
      return;
    }
    if (text.trim().length > 0) {
      this.wrongGuesses.push(text);
      this.wrongGuesses = this.wrongGuesses.slice(-this.config.maxWrongGuesses);
    }
  }

  private endRound(): void {
    this.phase = 'roundEnd';
    this.timer = this.config.intermissionSec;
  }

  private advanceRound(): void {
    if (this.round >= this.totalRounds) {
      this.phase = 'finished';
      this._finished = true;
    } else {
      this.startRound(this.round + 1);
    }
  }
}
