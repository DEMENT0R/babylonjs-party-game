import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type JustOnePhase = 'clue' | 'guess' | 'reveal' | 'finished';

export interface JustOneBroadcast {
  phase: JustOnePhase;
  round: number;
  totalRounds: number;
  guesserId: PlayerId | null;
  /** Выжившие (не дубли) подсказки — видны только в guess/reveal. */
  clues: string[];
  /** Слово — раскрывается только в reveal. */
  word: string | null;
  correct: boolean | null;
  scores: ScoreMap;
}

export interface JustOnePrivate {
  phase: JustOnePhase;
  isGuesser: boolean;
  /** Слово — только подсказывающим, и только на этапе clue. */
  word: string | null;
  hasSubmittedClue: boolean;
  correct: boolean | null;
  score: number;
}

export interface JustOneConfig {
  clueTimeSec: number;
  guessTimeSec: number;
  revealTimeSec: number;
  pointsForGuess: number;
  pointsPerClue: number;
}

const DEFAULT_CONFIG: JustOneConfig = {
  clueTimeSec: 30,
  guessTimeSec: 20,
  revealTimeSec: 4,
  pointsForGuess: 2,
  pointsPerClue: 1,
};

export const DEFAULT_WORDS = [
  'кот',
  'океан',
  'завтрак',
  'гитара',
  'молния',
  'подушка',
  'карусель',
  'вулкан',
  'зеркало',
  'самолёт',
  'фонарь',
  'бабочка',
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

function norm(s: string): string {
  return s.trim().toLowerCase();
}

/** Чистая логика «Одного слова» (Just One, §7.3): кооп с дедупом подсказок. */
export class JustOneLogic {
  private players: PlayerRef[];
  private readonly config: JustOneConfig;
  private readonly words: string[];

  private phase: JustOnePhase = 'clue';
  private round = 1;
  private clues = new Map<PlayerId, string>();
  private survivingClues: string[] = [];
  private survivingAuthors: PlayerId[] = [];
  private correct: boolean | null = null;
  private scores: ScoreMap = {};
  private timer = 0;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<JustOneConfig> = {}, words: string[] = DEFAULT_WORDS) {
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

  get guesserId(): PlayerId | null {
    return this.players[(this.round - 1) % this.players.length]?.id ?? null;
  }

  private get word(): string {
    return this.words[(this.round - 1) % this.words.length] ?? '';
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.clues.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (input.kind !== 'text' || !isRecord(input.payload) || typeof input.payload['text'] !== 'string') return;
    const text = input.payload['text'].trim();
    if (text.length === 0) return;

    if (this.phase === 'clue' && playerId !== this.guesserId && !this.clues.has(playerId)) {
      this.clues.set(playerId, text);
      if (this.clues.size >= this.players.length - 1) this.beginGuess();
      return;
    }
    if (this.phase === 'guess' && playerId === this.guesserId) {
      this.resolveGuess(text);
    }
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.phase === 'clue') {
      this.beginGuess();
    } else if (this.phase === 'guess') {
      this.resolveGuess('');
    } else if (this.phase === 'reveal') {
      this.advanceRound();
    }
  }

  getBroadcast(): JustOneBroadcast {
    const shown = this.phase === 'guess' || this.phase === 'reveal' || this.phase === 'finished';
    const revealed = this.phase === 'reveal' || this.phase === 'finished';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      guesserId: this.guesserId,
      clues: shown ? [...this.survivingClues] : [],
      word: revealed ? this.word : null,
      correct: revealed ? this.correct : null,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): JustOnePrivate {
    const isGuesser = playerId === this.guesserId;
    const revealed = this.phase === 'reveal' || this.phase === 'finished';
    return {
      phase: this.phase,
      isGuesser,
      word: !isGuesser && this.phase === 'clue' ? this.word : null,
      hasSubmittedClue: this.clues.has(playerId),
      correct: revealed && isGuesser ? this.correct : null,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'clue';
    this.clues.clear();
    this.survivingClues = [];
    this.survivingAuthors = [];
    this.correct = null;
    this.timer = this.config.clueTimeSec;
  }

  private beginGuess(): void {
    const wordNorm = norm(this.word);
    const seen = new Set<string>();
    const texts: string[] = [];
    const authors: PlayerId[] = [];
    for (const [id, text] of this.clues) {
      const n = norm(text);
      if (n === wordNorm) continue; // совпадает со словом
      if (seen.has(n)) continue; // дубликат
      seen.add(n);
      texts.push(text);
      authors.push(id);
    }
    this.survivingClues = texts;
    this.survivingAuthors = authors;
    this.phase = 'guess';
    this.timer = this.config.guessTimeSec;
  }

  private resolveGuess(guess: string): void {
    this.correct = norm(guess) === norm(this.word);
    if (this.correct) {
      const guesser = this.guesserId;
      if (guesser) this.scores[guesser] = (this.scores[guesser] ?? 0) + this.config.pointsForGuess;
      for (const id of this.survivingAuthors) {
        this.scores[id] = (this.scores[id] ?? 0) + this.config.pointsPerClue;
      }
    }
    this.phase = 'reveal';
    this.timer = this.config.revealTimeSec;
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
