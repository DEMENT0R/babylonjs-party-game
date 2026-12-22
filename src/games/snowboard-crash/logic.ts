import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { createSlowMo, isSlowMo, tickSlowMo, triggerSlowMo } from '@/core/engines/physics';
import { isRecord } from '@/shared/validate';

export type SnowboardPhase = 'riding' | 'rating' | 'finished';

export interface RiderState {
  id: PlayerId;
  distance: number;
  x: number;
  jumping: boolean;
  crashed: boolean;
}

export interface Obstacle {
  distance: number;
  x: number;
}

export interface SnowboardBroadcast {
  phase: SnowboardPhase;
  round: number;
  totalRounds: number;
  riderId: PlayerId | null;
  rider: RiderState | null;
  obstacles: Obstacle[];
  scores: ScoreMap;
  ratingAvg: number | null;
  slowMoActive: boolean;
}

export interface SnowboardPrivate {
  phase: SnowboardPhase;
  isRider: boolean;
  myRating: number | null;
  score: number;
}

export interface SnowboardConfig {
  slopeLength: number;
  descentSpeed: number;
  steerAccel: number;
  maxLateral: number;
  jumpDurationSec: number;
  jumpCooldownSec: number;
  obstacleCount: number;
  obstacleHalfWidth: number;
  pointsPerUnit: number;
  pointsPerJump: number;
  ratingTimeSec: number;
  pointsPerRating: number;
  crashSlowMoSec: number;
}

const DEFAULT_CONFIG: SnowboardConfig = {
  slopeLength: 100,
  descentSpeed: 5,
  steerAccel: 14,
  maxLateral: 4,
  jumpDurationSec: 0.8,
  jumpCooldownSec: 0.4,
  obstacleCount: 6,
  obstacleHalfWidth: 1.0,
  pointsPerUnit: 0.1,
  pointsPerJump: 2,
  ratingTimeSec: 6,
  pointsPerRating: 1,
  crashSlowMoSec: 1.0,
};

interface Rider {
  id: PlayerId;
  distance: number;
  x: number;
  jumping: boolean;
  jumpTime: number;
  jumpCooldown: number;
  crashed: boolean;
}

/** Чистая логика «Сноуборд-краш» (§7.3): по очереди спуск, руль/прыжок, оценка зрителей. */
export class SnowboardLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: SnowboardConfig;

  private phase: SnowboardPhase = 'riding';
  private round = 1;
  private rider: Rider | null = null;
  private obstacles: Obstacle[] = [];
  private nextObstacle = 0;
  private scores: ScoreMap = {};
  private ratings = new Map<PlayerId, number>();
  private ratingAvg: number | null = null;
  private timer = 0;
  private steerInput = 0;
  private slowMo = createSlowMo();
  private crashTimer = 0;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<SnowboardConfig> = {}) {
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
    return this.players.length;
  }

  get riderId(): PlayerId | null {
    return this.players[(this.round - 1) % this.players.length]?.id ?? null;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.ratings.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (this.phase === 'riding' && playerId === this.riderId) {
      if (input.kind === 'tilt' || input.kind === 'gamepad') {
        if (isRecord(input.payload) && typeof input.payload['x'] === 'number') this.steerInput = input.payload['x'];
      } else if (input.kind === 'button') {
        this.jump();
      }
      return;
    }
    if (this.phase === 'rating' && playerId !== this.riderId && input.kind === 'select') {
      if (isRecord(input.payload) && typeof input.payload['index'] === 'number') {
        const rating = Math.max(1, Math.min(5, Math.round(input.payload['index'])));
        this.ratings.set(playerId, rating);
        if (this.ratings.size >= this.players.length - 1) this.finishRating();
      }
    }
  }

  jump(): void {
    if (!this.rider || this.rider.jumping || this.rider.jumpCooldown > 0 || this.rider.crashed) return;
    this.rider.jumping = true;
    this.rider.jumpTime = this.config.jumpDurationSec;
  }

  tick(dt: number): void {
    const scale = tickSlowMo(this.slowMo, dt);
    const simDt = dt * scale;
    this.timer -= simDt;
    if (this.phase === 'riding') {
      if (this.crashTimer > 0) {
        this.crashTimer -= simDt;
        if (this.crashTimer <= 0) {
          this.crashTimer = 0;
          this.endRun();
        }
      } else {
        this.tickRiding(simDt);
      }
    } else if (this.phase === 'rating') {
      if (this.timer <= 0) this.finishRating();
    }
  }

  getBroadcast(): SnowboardBroadcast {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      riderId: this.riderId,
      rider: this.rider
        ? { id: this.rider.id, distance: this.rider.distance, x: this.rider.x, jumping: this.rider.jumping, crashed: this.rider.crashed }
        : null,
      obstacles: this.obstacles,
      scores: { ...this.scores },
      ratingAvg: this.ratingAvg,
      slowMoActive: isSlowMo(this.slowMo),
    };
  }

  getPrivate(playerId: PlayerId): SnowboardPrivate {
    return {
      phase: this.phase,
      isRider: playerId === this.riderId,
      myRating: this.ratings.get(playerId) ?? null,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private startRound(n: number): void {
    this.round = n;
    this.phase = 'riding';
    this.timer = 0;
    this.ratings.clear();
    this.ratingAvg = null;
    this.steerInput = 0;
    this.crashTimer = 0;
    this.nextObstacle = 0;
    this.obstacles = this.genObstacles();
    const id = this.riderId;
    this.rider = id ? { id, distance: 0, x: 0, jumping: false, jumpTime: 0, jumpCooldown: 0, crashed: false } : null;
  }

  private genObstacles(): Obstacle[] {
    const arr: Obstacle[] = [];
    for (let i = 0; i < this.config.obstacleCount; i++) {
      arr.push({
        distance: ((i + 1) / (this.config.obstacleCount + 1)) * this.config.slopeLength + this.rng() * 3,
        x: (this.rng() * 2 - 1) * this.config.maxLateral,
      });
    }
    return arr.sort((a, b) => a.distance - b.distance);
  }

  private tickRiding(dt: number): void {
    const r = this.rider;
    if (!r || r.crashed) return;
    r.distance += this.config.descentSpeed * dt;
    r.x += this.steerInput * this.config.steerAccel * dt;
    r.x = Math.max(-this.config.maxLateral, Math.min(this.config.maxLateral, r.x));
    if (r.jumping) {
      r.jumpTime -= dt;
      if (r.jumpTime <= 0) {
        r.jumping = false;
        r.jumpCooldown = this.config.jumpCooldownSec;
      }
    }
    if (r.jumpCooldown > 0) r.jumpCooldown -= dt;

    // проходим препятствия по мере спуска
    while (this.nextObstacle < this.obstacles.length && r.distance >= this.obstacles[this.nextObstacle].distance) {
      const o = this.obstacles[this.nextObstacle];
      if (r.jumping) {
        this.scores[r.id] = (this.scores[r.id] ?? 0) + this.config.pointsPerJump;
      } else if (Math.abs(r.x - o.x) < this.config.obstacleHalfWidth) {
        r.crashed = true;
        triggerSlowMo(this.slowMo, this.config.crashSlowMoSec);
        this.crashTimer = this.config.crashSlowMoSec;
      }
      this.nextObstacle++;
    }

    if (!r.crashed && r.distance >= this.config.slopeLength) {
      this.endRun();
    }
  }

  private endRun(): void {
    if (this.rider) {
      const r = this.rider;
      const distancePoints = Math.floor(r.distance * this.config.pointsPerUnit);
      this.scores[r.id] = (this.scores[r.id] ?? 0) + distancePoints;
    }
    this.phase = 'rating';
    this.timer = this.config.ratingTimeSec;
  }

  private finishRating(): void {
    if (this.ratings.size > 0) {
      let sum = 0;
      for (const v of this.ratings.values()) sum += v;
      this.ratingAvg = sum / this.ratings.size;
      if (this.riderId) {
        this.scores[this.riderId] = (this.scores[this.riderId] ?? 0) + Math.round(this.ratingAvg) * this.config.pointsPerRating;
      }
    }
    if (this.round >= this.totalRounds) {
      this.phase = 'finished';
      this._finished = true;
    } else {
      this.startRound(this.round + 1);
    }
  }
}
