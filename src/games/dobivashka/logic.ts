import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type DobivashkaPhase = 'answering' | 'reveal' | 'voting' | 'results';

export interface DobivashkaBroadcast {
  phase: DobivashkaPhase;
  round: number;
  totalRounds: number;
  prompt: string;
  /** Ответы вперемешку, без авторов (скрытая информация). */
  answers: string[];
  voteCounts: number[];
  scores: ScoreMap;
  winner: PlayerId | null;
}

export interface DobivashkaPrivate {
  phase: DobivashkaPhase;
  myAnswer: string | null;
  myAnswerIndex: number | null;
  myVote: number | null;
  hasAnswered: boolean;
}

export const DEFAULT_PROMPTS = [
  'Странная причина опоздать: ____',
  'Худший подарок на день рождения: ____',
  'Что нельзя говорить на первом свидании: ____',
  'Неудачная фраза на собеседовании: ____',
  'Что кричит капитан тонущего корабля: ____',
  'Самое скучное название для блокбастера: ____',
  'Отмазка, в которую никто не поверит: ____',
];

export interface DobivashkaConfig {
  totalRounds: number;
  answerTimeSec: number;
  voteTimeSec: number;
  revealTimeSec: number;
  resultsTimeSec: number;
}

const DEFAULT_CONFIG: DobivashkaConfig = {
  totalRounds: 3,
  answerTimeSec: 45,
  voteTimeSec: 25,
  revealTimeSec: 5,
  resultsTimeSec: 4,
};

interface Answer {
  playerId: PlayerId;
  text: string;
}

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

/** Чистая логика раундов «Добивашки» (Quiplash-стиль, §7.3). */
export class DobivashkaLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: DobivashkaConfig;
  private readonly prompts: string[];

  private phase: DobivashkaPhase = 'answering';
  private round = 1;
  private scores: ScoreMap = {};
  private readonly answered = new Set<PlayerId>();
  private answers: Answer[] = [];
  private shuffled: Answer[] = [];
  private readonly votes = new Map<PlayerId, number>();
  private voteCounts: number[] = [];
  private timer = 0;
  private roundWinner: PlayerId | null = null;
  private _finished = false;

  constructor(
    players: PlayerRef[],
    rng: () => number,
    config: Partial<DobivashkaConfig> = {},
    prompts: string[] = DEFAULT_PROMPTS,
  ) {
    this.players = [...players];
    this.rng = rng;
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
    this.answered.delete(id);
    this.votes.delete(id);
    this.answers = this.answers.filter((a) => a.playerId !== id);
    this.shuffled = this.shuffled.filter((a) => a.playerId !== id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase === 'answering' && input.kind === 'text' && isRecord(input.payload) && typeof input.payload['text'] === 'string') {
      this.submitAnswer(playerId, input.payload['text']);
    } else if (this.phase === 'voting' && input.kind === 'select' && isRecord(input.payload) && typeof input.payload['index'] === 'number') {
      this.submitVote(playerId, input.payload['index']);
    }
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    switch (this.phase) {
      case 'answering':
        this.beginReveal();
        break;
      case 'reveal':
        this.beginVoting();
        break;
      case 'voting':
        this.finishRound();
        break;
      case 'results':
        if (!this._finished) this.startRound(this.round + 1);
        break;
    }
  }

  getBroadcast(): DobivashkaBroadcast {
    const revealPhase = this.phase === 'reveal' || this.phase === 'voting' || this.phase === 'results';
    const countsPhase = this.phase === 'voting' || this.phase === 'results';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      prompt: this.prompts[this.round - 1] ?? '',
      answers: revealPhase ? this.shuffled.map((a) => a.text) : [],
      voteCounts: countsPhase ? this.voteCounts : [],
      scores: { ...this.scores },
      winner: this.roundWinner,
    };
  }

  getPrivate(playerId: PlayerId): DobivashkaPrivate {
    const own = this.answers.find((a) => a.playerId === playerId);
    const ownIndex = this.shuffled.findIndex((a) => a.playerId === playerId);
    return {
      phase: this.phase,
      myAnswer: own?.text ?? null,
      myAnswerIndex: ownIndex >= 0 ? ownIndex : null,
      myVote: this.votes.get(playerId) ?? null,
      hasAnswered: this.answered.has(playerId),
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'answering';
    this.answered.clear();
    this.answers = [];
    this.shuffled = [];
    this.votes.clear();
    this.voteCounts = [];
    this.roundWinner = null;
    this.timer = this.config.answerTimeSec;
  }

  private submitAnswer(playerId: PlayerId, text: string): void {
    if (this.answered.has(playerId)) return;
    this.answers.push({ playerId, text });
    this.answered.add(playerId);
    if (this.answered.size >= this.players.length) this.beginReveal();
  }

  private beginReveal(): void {
    this.shuffled = shuffle(this.answers, this.rng);
    this.phase = 'reveal';
    this.timer = this.config.revealTimeSec;
  }

  private beginVoting(): void {
    this.phase = 'voting';
    this.timer = this.config.voteTimeSec;
  }

  private submitVote(playerId: PlayerId, index: number): void {
    if (this.votes.has(playerId)) return;
    if (!Number.isInteger(index) || index < 0 || index >= this.shuffled.length) return;
    if (this.shuffled[index].playerId === playerId) return; // за свой ответ нельзя
    this.votes.set(playerId, index);
    if (this.votes.size >= this.players.length) this.finishRound();
  }

  private finishRound(): void {
    this.voteCounts = this.shuffled.map((_, i) => [...this.votes.values()].filter((v) => v === i).length);
    for (const index of this.votes.values()) {
      const author = this.shuffled[index].playerId;
      this.scores[author] = (this.scores[author] ?? 0) + 1;
    }
    this.roundWinner = this.computeRoundWinner();
    this.phase = 'results';
    if (this.round >= this.totalRounds) {
      this._finished = true;
    } else {
      this.timer = this.config.resultsTimeSec;
    }
  }

  private computeRoundWinner(): PlayerId | null {
    if (this.shuffled.length === 0 || this.voteCounts.length === 0) return null;
    const max = Math.max(...this.voteCounts);
    if (max === 0) return null;
    const leaders = this.shuffled.filter((_, i) => this.voteCounts[i] === max).map((a) => a.playerId);
    return leaders.length === 1 ? leaders[0] : null;
  }
}
