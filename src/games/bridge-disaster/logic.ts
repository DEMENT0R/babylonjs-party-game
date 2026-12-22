import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type BridgePhase = 'building' | 'betting' | 'testing' | 'finished';
export type Bet = 'pass' | 'fail';

export interface BridgeBroadcast {
  phase: BridgePhase;
  currentPlayer: PlayerId | null;
  sliderPos: number;
  lean: number;
  sections: number;
  sectionsTotal: number;
  bets: Record<PlayerId, Bet>;
  testResult: Bet | null;
  scores: ScoreMap;
}

export interface BridgePrivate {
  phase: BridgePhase;
  isMyTurn: boolean;
  myBet: Bet | null;
  score: number;
}

export interface BridgeConfig {
  sectionsTotal: number;
  sliderSpeed: number;
  maxLean: number;
  betTimeSec: number;
  pointsForSuccess: number;
  pointsForCorrectBet: number;
}

const DEFAULT_CONFIG: BridgeConfig = {
  sectionsTotal: 6,
  sliderSpeed: 2.5,
  maxLean: 1.5,
  betTimeSec: 8,
  pointsForSuccess: 3,
  pointsForCorrectBet: 2,
};

/** Чистая логика «Мост-катастрофы» (§7.3): строим мост по очереди, манекен тестирует, зрители ставят. */
export class BridgeLogic {
  private players: PlayerRef[];
  private readonly config: BridgeConfig;

  private phase: BridgePhase = 'building';
  private time = 0;
  private betTimer = 0;
  private lean = 0;
  private sections = 0;
  private bets = new Map<PlayerId, Bet>();
  private testResult: Bet | null = null;
  private scores: ScoreMap = {};
  private _finished = false;

  constructor(players: PlayerRef[], config: Partial<BridgeConfig> = {}) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    for (const p of this.players) this.scores[p.id] = 0;
  }

  get finished(): boolean {
    return this._finished;
  }

  get currentPlayer(): PlayerId | null {
    const idx = this.sections % Math.max(1, this.players.length);
    return this.players[idx]?.id ?? null;
  }

  get sliderPos(): number {
    return Math.sin(this.time * this.config.sliderSpeed);
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.bets.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase === 'building' && playerId === this.currentPlayer && input.kind === 'button') {
      this.placeSection();
      return;
    }
    if (this.phase === 'betting' && input.kind === 'select' && isRecord(input.payload) && typeof input.payload['index'] === 'number') {
      const bet: Bet = input.payload['index'] === 0 ? 'pass' : 'fail';
      this.bets.set(playerId, bet);
      if (this.bets.size >= this.players.length) this.beginTest();
    }
  }

  tick(dt: number): void {
    if (this.phase === 'building') {
      this.time += dt;
    } else if (this.phase === 'betting') {
      this.betTimer -= dt;
      if (this.betTimer <= 0) this.beginTest();
    }
  }

  getBroadcast(): BridgeBroadcast {
    const bets: Record<PlayerId, Bet> = {};
    for (const [k, v] of this.bets) bets[k] = v;
    return {
      phase: this.phase,
      currentPlayer: this.currentPlayer,
      sliderPos: this.sliderPos,
      lean: this.lean,
      sections: this.sections,
      sectionsTotal: this.config.sectionsTotal,
      bets,
      testResult: this.testResult,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): BridgePrivate {
    return {
      phase: this.phase,
      isMyTurn: playerId === this.currentPlayer,
      myBet: this.bets.get(playerId) ?? null,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private placeSection(): void {
    const placer = this.currentPlayer;
    const offset = Math.max(-1, Math.min(1, this.sliderPos));
    this.lean += offset;
    this.sections += 1;
    if (placer) this.scores[placer] = (this.scores[placer] ?? 0) + 1; // +1 за построенную секцию
    if (this.sections >= this.config.sectionsTotal) {
      this.phase = 'betting';
      this.betTimer = this.config.betTimeSec;
    }
  }

  private beginTest(): void {
    this.testResult = Math.abs(this.lean) <= this.config.maxLean ? 'pass' : 'fail';
    this.phase = 'testing';
    if (this.testResult === 'pass') {
      for (const p of this.players) this.scores[p.id] = (this.scores[p.id] ?? 0) + this.config.pointsForSuccess;
    }
    for (const [id, bet] of this.bets) {
      if (bet === this.testResult) {
        this.scores[id] = (this.scores[id] ?? 0) + this.config.pointsForCorrectBet;
      }
    }
    this.phase = 'finished';
    this._finished = true;
  }
}
