import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type PravdaPhase = 'answering' | 'guessing' | 'reveal' | 'results';

export interface PravdaBroadcast {
  phase: PravdaPhase;
  round: number;
  totalRounds: number;
  /** Факт с пропуском, который игроки заполняют фейками. */
  prompt: string;
  /** Настоящий ответ; скрыт до reveal (скрытая информация). */
  answer: string | null;
  /** Перемешанные варианты: настоящий + фейки, без авторов. */
  options: string[];
  /** Индекс настоящего ответа в options (reveal/results). */
  correctIndex: number | null;
  /** Сколько игроков выбрали каждый вариант (reveal/results). */
  choiceCounts: number[];
  scores: ScoreMap;
  /** Очки, начисленные за текущий раунд (reveal/results). */
  roundGains: ScoreMap;
}

export interface PravdaPrivate {
  phase: PravdaPhase;
  myFake: string | null;
  myFakeIndex: number | null;
  hasAnswered: boolean;
  myChoice: number | null;
  hasChosen: boolean;
  correctIndex: number | null;
  myGain: number;
  /** Сколько игроков обманул мой фейк. */
  deceivedByMine: number;
}

export interface PravdaConfig {
  totalRounds: number;
  answerTimeSec: number;
  guessTimeSec: number;
  revealTimeSec: number;
  resultsTimeSec: number;
  pointsForCorrect: number;
  pointsPerDeceived: number;
}

const DEFAULT_CONFIG: PravdaConfig = {
  totalRounds: 3,
  answerTimeSec: 45,
  guessTimeSec: 25,
  revealTimeSec: 6,
  resultsTimeSec: 4,
  pointsForCorrect: 2,
  pointsPerDeceived: 1,
};

export interface Fact {
  prompt: string;
  answer: string;
}

export const DEFAULT_FACTS: Fact[] = [
  { prompt: 'В Японии есть остров, полностью населённый ____', answer: 'кроликами' },
  { prompt: 'С точки зрения ботаники банан — это ____', answer: 'ягода' },
  { prompt: 'В Швейцарии запрещено держать дома только одну ____', answer: 'морскую свинку' },
  { prompt: 'У осьминога ____ сердца', answer: 'три' },
  { prompt: 'Пчела может взмахивать крыльями до ____ раз в секунду', answer: '200' },
  { prompt: 'С точки зрения ботаники клубника — это ____', answer: 'многоорешек' },
];

interface Option {
  /** null — настоящий ответ. */
  playerId: PlayerId | null;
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

/** Чистая логика раундов «Правда-или-лажа» (Fibbage-стиль, §7.3). */
export class PravdaLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: PravdaConfig;
  private readonly facts: Fact[];

  private phase: PravdaPhase = 'answering';
  private round = 1;
  private scores: ScoreMap = {};
  private readonly answered = new Set<PlayerId>();
  private fakes: Option[] = [];
  private options: Option[] = [];
  private readonly choices = new Map<PlayerId, number>();
  private choiceCounts: number[] = [];
  private correctIndex: number | null = null;
  private roundGains: ScoreMap = {};
  private timer = 0;
  private _finished = false;

  constructor(
    players: PlayerRef[],
    rng: () => number,
    config: Partial<PravdaConfig> = {},
    facts: Fact[] = DEFAULT_FACTS,
  ) {
    this.players = [...players];
    this.rng = rng;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.facts = shuffle(facts, rng);
    for (const p of this.players) this.scores[p.id] = 0;
    this.startRound(1);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return Math.min(this.config.totalRounds, this.facts.length);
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
    this.fakes = this.fakes.filter((o) => o.playerId !== id);
    this.options = this.options.filter((o) => o.playerId !== id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase === 'answering' && input.kind === 'text' && isRecord(input.payload) && typeof input.payload['text'] === 'string') {
      this.submitFake(playerId, input.payload['text']);
    } else if (this.phase === 'guessing' && input.kind === 'select' && isRecord(input.payload) && typeof input.payload['index'] === 'number') {
      this.submitChoice(playerId, input.payload['index']);
    }
  }

  tick(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    switch (this.phase) {
      case 'answering':
        this.beginGuessing();
        break;
      case 'guessing':
        this.beginReveal();
        break;
      case 'reveal':
        this.beginResults();
        break;
      case 'results':
        if (!this._finished) this.startRound(this.round + 1);
        break;
    }
  }

  getBroadcast(): PravdaBroadcast {
    const optionsPhase = this.phase === 'guessing' || this.phase === 'reveal' || this.phase === 'results';
    const countsPhase = this.phase === 'reveal' || this.phase === 'results';
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      prompt: this.facts[this.round - 1]?.prompt ?? '',
      answer: countsPhase ? this.facts[this.round - 1]?.answer ?? null : null,
      options: optionsPhase ? this.options.map((o) => o.text) : [],
      correctIndex: countsPhase ? this.correctIndex : null,
      choiceCounts: countsPhase ? this.choiceCounts : [],
      scores: { ...this.scores },
      roundGains: countsPhase ? { ...this.roundGains } : {},
    };
  }

  getPrivate(playerId: PlayerId): PravdaPrivate {
    const own = this.fakes.find((o) => o.playerId === playerId);
    const ownIndex = this.options.findIndex((o) => o.playerId === playerId);
    const choice = this.choices.get(playerId) ?? null;
    return {
      phase: this.phase,
      myFake: own?.text ?? null,
      myFakeIndex: ownIndex >= 0 ? ownIndex : null,
      hasAnswered: this.answered.has(playerId),
      myChoice: choice,
      hasChosen: this.choices.has(playerId),
      correctIndex: this.correctIndex,
      myGain: this.roundGains[playerId] ?? 0,
      deceivedByMine: this.countDeceivedByMine(playerId),
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'answering';
    this.answered.clear();
    this.fakes = [];
    this.options = [];
    this.choices.clear();
    this.choiceCounts = [];
    this.correctIndex = null;
    this.roundGains = {};
    this.timer = this.config.answerTimeSec;
  }

  private submitFake(playerId: PlayerId, text: string): void {
    if (this.answered.has(playerId)) return;
    this.fakes.push({ playerId, text });
    this.answered.add(playerId);
    if (this.answered.size >= this.players.length) this.beginGuessing();
  }

  private beginGuessing(): void {
    const real = this.facts[this.round - 1]?.answer ?? '';
    this.options = shuffle([{ playerId: null, text: real }, ...this.fakes], this.rng);
    this.phase = 'guessing';
    this.timer = this.config.guessTimeSec;
  }

  private submitChoice(playerId: PlayerId, index: number): void {
    if (this.choices.has(playerId)) return;
    if (!Number.isInteger(index) || index < 0 || index >= this.options.length) return;
    if (this.options[index].playerId === playerId) return; // свой фейк выбирать нельзя
    this.choices.set(playerId, index);
    if (this.choices.size >= this.players.length) this.beginReveal();
  }

  private beginReveal(): void {
    this.choiceCounts = this.options.map((_, i) => [...this.choices.values()].filter((v) => v === i).length);
    this.correctIndex = this.options.findIndex((o) => o.playerId === null);
    this.roundGains = {};
    for (const [voterId, idx] of this.choices) {
      const opt = this.options[idx];
      if (!opt) continue;
      if (opt.playerId === null) {
        this.roundGains[voterId] = (this.roundGains[voterId] ?? 0) + this.config.pointsForCorrect;
      } else {
        this.roundGains[opt.playerId] = (this.roundGains[opt.playerId] ?? 0) + this.config.pointsPerDeceived;
      }
    }
    for (const [id, gain] of Object.entries(this.roundGains)) {
      this.scores[id] = (this.scores[id] ?? 0) + gain;
    }
    this.phase = 'reveal';
    this.timer = this.config.revealTimeSec;
  }

  private beginResults(): void {
    this.phase = 'results';
    if (this.round >= this.totalRounds) {
      this._finished = true;
    } else {
      this.timer = this.config.resultsTimeSec;
    }
  }

  private countDeceivedByMine(playerId: PlayerId): number {
    let n = 0;
    for (const idx of this.choices.values()) {
      if (this.options[idx]?.playerId === playerId) n++;
    }
    return n;
  }
}
