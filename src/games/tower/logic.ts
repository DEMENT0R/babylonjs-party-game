import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

export type TowerPhase = 'building' | 'finished';

export interface TowerBroadcast {
  phase: TowerPhase;
  timeLeft: number;
  currentPlayer: PlayerId | null;
  sliderPos: number;
  blocks: number[]; // смещения блоков (наклон)
  lean: number;
  height: number;
  collapsed: boolean;
  scores: ScoreMap;
}

export interface TowerPrivate {
  phase: TowerPhase;
  isMyTurn: boolean;
  score: number;
}

export interface TowerConfig {
  roundTimeSec: number;
  sliderSpeed: number;
  maxLean: number;
  pointsPerBlock: number;
}

const DEFAULT_CONFIG: TowerConfig = {
  roundTimeSec: 90,
  sliderSpeed: 2.5,
  maxLean: 1.0,
  pointsPerBlock: 1,
};

/** Чистая логика «Башни» (§7.3): тап в центр ползунка — ровный блок; крен и обрушение. */
export class TowerLogic {
  private players: PlayerRef[];
  private readonly config: TowerConfig;

  private phase: TowerPhase = 'building';
  private time = 0;
  private timeLeft: number;
  private blocks: number[] = [];
  private lean = 0;
  private scores: ScoreMap = {};
  private collapsed = false;
  private _finished = false;

  constructor(players: PlayerRef[], config: Partial<TowerConfig> = {}) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.timeLeft = this.config.roundTimeSec;
    for (const p of this.players) this.scores[p.id] = 0;
  }

  get finished(): boolean {
    return this._finished;
  }

  get currentPlayer(): PlayerId | null {
    const idx = this.blocks.length % Math.max(1, this.players.length);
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
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase !== 'building' || playerId !== this.currentPlayer) return;
    if (input.kind !== 'button') return;
    this.placeBlock();
  }

  tick(dt: number): void {
    if (this.phase !== 'building') return;
    this.time += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.phase = 'finished';
      this._finished = true;
    }
  }

  getBroadcast(): TowerBroadcast {
    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      currentPlayer: this.currentPlayer,
      sliderPos: this.sliderPos,
      blocks: [...this.blocks],
      lean: this.lean,
      height: this.blocks.length,
      collapsed: this.collapsed,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): TowerPrivate {
    return {
      phase: this.phase,
      isMyTurn: playerId === this.currentPlayer,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private placeBlock(): void {
    const placer = this.currentPlayer;
    const offset = Math.max(-1, Math.min(1, this.sliderPos));
    this.blocks.push(offset);
    this.lean += offset;
    if (placer) this.scores[placer] = (this.scores[placer] ?? 0) + this.config.pointsPerBlock;
    if (Math.abs(this.lean) > this.config.maxLean) {
      this.collapsed = true;
      this.phase = 'finished';
      this._finished = true;
    }
  }
}
