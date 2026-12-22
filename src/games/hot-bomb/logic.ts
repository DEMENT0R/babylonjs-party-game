import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

export type HotBombPhase = 'running' | 'finished';

export interface HotBombBroadcast {
  phase: HotBombPhase;
  round: number;
  totalRounds: number;
  bombHolder: PlayerId | null;
  fuse: number;
  alive: PlayerId[];
  scores: ScoreMap;
  lastEliminated: PlayerId | null;
}

export interface HotBombPrivate {
  phase: HotBombPhase;
  amIHolder: boolean;
  alive: boolean;
  score: number;
}

export interface HotBombConfig {
  totalRounds: number;
  fuseMinSec: number;
  fuseMaxSec: number;
  pointsForWin: number;
}

const DEFAULT_CONFIG: HotBombConfig = {
  totalRounds: 3,
  fuseMinSec: 5,
  fuseMaxSec: 12,
  pointsForWin: 2,
};

/** Чистая логика «Горячей бомбы» (§7.3): передавай бомбу, не держи при взрыве. */
export class HotBombLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: HotBombConfig;

  private phase: HotBombPhase = 'running';
  private round = 1;
  private alive: PlayerId[] = [];
  private bombHolder: PlayerId | null = null;
  private fuse = 0;
  private scores: ScoreMap = {};
  private lastEliminated: PlayerId | null = null;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<HotBombConfig> = {}) {
    this.players = [...players];
    this.rng = rng;
    this.config = { ...DEFAULT_CONFIG, ...config };
    for (const p of this.players) this.scores[p.id] = 0;
    this.startRound(1);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return this.config.totalRounds;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.alive.push(p.id);
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.alive = this.alive.filter((x) => x !== id);
    if (this.bombHolder === id) this.bombHolder = null;
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase !== 'running' || playerId !== this.bombHolder) return;
    if (input.kind === 'button') this.throw();
  }

  throw(): void {
    if (!this.bombHolder || this.alive.length <= 1) return;
    this.bombHolder = this.nextAlive(this.bombHolder);
  }

  tick(dt: number): void {
    if (this.phase !== 'running') return;
    this.fuse -= dt;
    if (this.fuse <= 0) this.explode();
  }

  getBroadcast(): HotBombBroadcast {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      bombHolder: this.bombHolder,
      fuse: this.fuse,
      alive: [...this.alive],
      scores: { ...this.scores },
      lastEliminated: this.lastEliminated,
    };
  }

  getPrivate(playerId: PlayerId): HotBombPrivate {
    return {
      phase: this.phase,
      amIHolder: playerId === this.bombHolder,
      alive: this.alive.includes(playerId),
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'running';
    this.alive = this.players.map((p) => p.id);
    this.lastEliminated = null;
    this.bombHolder = this.alive[Math.floor(this.rng() * this.alive.length)] ?? null;
    this.fuse = this.config.fuseMinSec + this.rng() * (this.config.fuseMaxSec - this.config.fuseMinSec);
  }

  private nextAlive(from: PlayerId): PlayerId {
    const idx = this.alive.indexOf(from);
    for (let i = 1; i <= this.alive.length; i++) {
      const candidate = this.alive[(idx + i) % this.alive.length];
      if (candidate && candidate !== from) return candidate;
    }
    return from;
  }

  private explode(): void {
    if (!this.bombHolder) return;
    this.lastEliminated = this.bombHolder;
    this.alive = this.alive.filter((id) => id !== this.bombHolder);
    if (this.alive.length <= 1) {
      const winner = this.alive[0];
      if (winner) this.scores[winner] = (this.scores[winner] ?? 0) + this.config.pointsForWin;
      this.advanceRound();
    } else {
      this.bombHolder = this.alive[Math.floor(this.rng() * this.alive.length)] ?? null;
      this.fuse = this.config.fuseMinSec + this.rng() * (this.config.fuseMaxSec - this.config.fuseMinSec);
    }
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
