import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type TriviaPhase = 'answering' | 'reveal' | 'finished';

export interface TriviaBroadcast {
  phase: TriviaPhase;
  questionIndex: number;
  totalQuestions: number;
  question: string;
  options: string[];
  /** Индекс верного ответа; скрыт до reveal. */
  correctIndex: number | null;
  correctAnswerers: PlayerId[];
  firstCorrect: PlayerId | null;
  scores: ScoreMap;
}

export interface TriviaPrivate {
  phase: TriviaPhase;
  myChoice: number | null;
  hasAnswered: boolean;
  correct: boolean;
  score: number;
}

export interface TriviaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface TriviaConfig {
  totalQuestions: number;
  answerTimeSec: number;
  revealTimeSec: number;
  pointsPerCorrect: number;
  speedBonus: number;
}

const DEFAULT_CONFIG: TriviaConfig = {
  totalQuestions: 3,
  answerTimeSec: 15,
  revealTimeSec: 4,
  pointsPerCorrect: 1,
  speedBonus: 1,
};

export const DEFAULT_QUESTIONS: TriviaQuestion[] = [
  { question: 'Какая планета ближе всего к Солнцу?', options: ['Венера', 'Меркурий', 'Марс', 'Земля'], correctIndex: 1 },
  { question: 'Сколько сторон у шестиугольника?', options: ['5', '6', '7', '8'], correctIndex: 1 },
  { question: 'Что измеряют в Герцах?', options: ['Частоту', 'Массу', 'Длину', 'Температуру'], correctIndex: 0 },
  { question: 'Какой океан самый большой?', options: ['Атлантический', 'Индийский', 'Тихий', 'Северный Ледовитый'], correctIndex: 2 },
  { question: 'Сколько минут в трёх часах?', options: ['120', '150', '180', '200'], correctIndex: 2 },
  { question: 'Кто написал «Войну и мир»?', options: ['Толстой', 'Достоевский', 'Чехов', 'Пушкин'], correctIndex: 0 },
  { question: 'Какой газ нужен для дыхания?', options: ['Азот', 'Кислород', 'Углекислый газ', 'Водород'], correctIndex: 1 },
  { question: 'Сколько континентов на Земле?', options: ['5', '6', '7', '8'], correctIndex: 2 },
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

/** Чистая логика «Тривии» (§7.3): викторина с бонусом за скорость. */
export class TriviaLogic {
  private players: PlayerRef[];
  private readonly config: TriviaConfig;
  private readonly questions: TriviaQuestion[];

  private phase: TriviaPhase = 'answering';
  private questionIndex = 0;
  private scores: ScoreMap = {};
  private readonly answered = new Set<PlayerId>();
  private readonly choices = new Map<PlayerId, number>();
  private readonly answerOrder: PlayerId[] = [];
  private correctAnswerers: PlayerId[] = [];
  private firstCorrect: PlayerId | null = null;
  private timer = 0;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<TriviaConfig> = {}, questions: TriviaQuestion[] = DEFAULT_QUESTIONS) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.questions = shuffle(questions, rng);
    for (const p of this.players) this.scores[p.id] = 0;
    this.startQuestion(0);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalQuestions(): number {
    return Math.min(this.config.totalQuestions, this.questions.length);
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.answered.delete(id);
    this.choices.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase !== 'answering' || input.kind !== 'select') return;
    if (!isRecord(input.payload) || typeof input.payload['index'] !== 'number') return;
    if (this.answered.has(playerId)) return;
    const index = input.payload['index'];
    this.choices.set(playerId, index);
    this.answered.add(playerId);
    this.answerOrder.push(playerId);
    if (this.answered.size >= this.players.length) this.reveal();
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.phase === 'answering') {
      this.reveal();
    } else if (this.phase === 'reveal') {
      this.next();
    }
  }

  getBroadcast(): TriviaBroadcast {
    const q = this.questions[this.questionIndex];
    const revealed = this.phase === 'reveal' || this.phase === 'finished';
    return {
      phase: this.phase,
      questionIndex: this.questionIndex,
      totalQuestions: this.totalQuestions,
      question: q?.question ?? '',
      options: q?.options ?? [],
      correctIndex: revealed ? q?.correctIndex ?? null : null,
      correctAnswerers: revealed ? [...this.correctAnswerers] : [],
      firstCorrect: revealed ? this.firstCorrect : null,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): TriviaPrivate {
    const q = this.questions[this.questionIndex];
    const choice = this.choices.get(playerId) ?? null;
    const revealed = this.phase === 'reveal' || this.phase === 'finished';
    return {
      phase: this.phase,
      myChoice: choice,
      hasAnswered: this.answered.has(playerId),
      correct: revealed && choice !== null && q !== undefined && choice === q.correctIndex,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startQuestion(n: number): void {
    this.questionIndex = n;
    this.phase = 'answering';
    this.answered.clear();
    this.choices.clear();
    this.answerOrder.length = 0;
    this.correctAnswerers = [];
    this.firstCorrect = null;
    this.timer = this.config.answerTimeSec;
  }

  private reveal(): void {
    const q = this.questions[this.questionIndex];
    if (q) {
      for (const id of this.answerOrder) {
        if (this.choices.get(id) === q.correctIndex) {
          this.correctAnswerers.push(id);
          this.scores[id] = (this.scores[id] ?? 0) + this.config.pointsPerCorrect;
          if (!this.firstCorrect) this.firstCorrect = id;
        }
      }
      if (this.firstCorrect) {
        this.scores[this.firstCorrect] = (this.scores[this.firstCorrect] ?? 0) + this.config.speedBonus;
      }
    }
    this.phase = 'reveal';
    this.timer = this.config.revealTimeSec;
  }

  private next(): void {
    if (this.questionIndex + 1 >= this.totalQuestions) {
      this.phase = 'finished';
      this._finished = true;
    } else {
      this.startQuestion(this.questionIndex + 1);
    }
  }
}
