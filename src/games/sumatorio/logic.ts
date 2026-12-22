import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { resolveCollisions, stepMovement } from '@/core/engines/arena';
import { isRecord } from '@/shared/validate';

export type SumatorioPhase = 'running' | 'roundEnd' | 'finished';

export interface SumatorioBody {
  id: PlayerId;
  x: number;
  y: number;
  alive: boolean;
}

export interface SumatorioBroadcast {
  phase: SumatorioPhase;
  round: number;
  totalRounds: number;
  ringRadius: number;
  timeLeft: number;
  bodies: SumatorioBody[];
  scores: ScoreMap;
}

export interface SumatorioPrivate {
  phase: SumatorioPhase;
  alive: boolean;
  score: number;
}

export interface SumatorioConfig {
  totalRounds: number;
  roundDurationSec: number;
  ringStart: number;
  ringEnd: number;
  playerRadius: number;
  accel: number;
  maxSpeed: number;
  friction: number;
  intermissionSec: number;
}

const DEFAULT_CONFIG: SumatorioConfig = {
  totalRounds: 3,
  roundDurationSec: 75,
  ringStart: 6,
  ringEnd: 1.5,
  playerRadius: 0.5,
  accel: 22,
  maxSpeed: 9,
  friction: 1.5,
  intermissionSec: 3,
};

interface Body {
  id: PlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
}

/** Детерминированная физика арены: движение, выталкивание, сжимающееся кольцо (§7.3). */
export class SumatorioLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: SumatorioConfig;
  private bodies: Body[] = [];
  private readonly inputs = new Map<PlayerId, { x: number; y: number }>();
  private readonly lastToucher = new Map<PlayerId, PlayerId>();
  private readonly scores: ScoreMap = {};
  private phase: SumatorioPhase = 'running';
  private round = 1;
  private ringRadius: number;
  private timeLeft: number;
  private intermission = 0;
  private _finished = false;

  constructor(
    players: PlayerRef[],
    rng: () => number,
    config: Partial<SumatorioConfig> = {},
  ) {
    this.players = [...players];
    this.rng = rng;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.ringRadius = this.config.ringStart;
    this.timeLeft = this.config.roundDurationSec;
    for (const p of this.players) this.scores[p.id] = 0;
    this.spawnRound(1);
  }

  get finished(): boolean {
    return this._finished;
  }

  get totalRounds(): number {
    return this.config.totalRounds;
  }

  get currentRingRadius(): number {
    return this.ringRadius;
  }

  get bodiesSnapshot(): Body[] {
    return this.bodies;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.bodies.push(this.spawnBody(p.id, this.players.length - 1));
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.inputs.delete(id);
    this.lastToucher.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (input.kind !== 'tilt' && input.kind !== 'gamepad') return;
    if (!isRecord(input.payload) || typeof input.payload['x'] !== 'number' || typeof input.payload['y'] !== 'number') return;
    this.setInput(playerId, input.payload['x'], input.payload['y']);
  }

  setInput(playerId: PlayerId, x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.inputs.set(playerId, { x, y });
  }

  tick(dt: number): void {
    if (this.phase === 'roundEnd') {
      this.intermission -= dt;
      if (this.intermission <= 0) this.spawnRound(this.round + 1);
      return;
    }
    if (this.phase !== 'running') return;

    this.timeLeft -= dt;
    const progress = 1 - this.timeLeft / this.config.roundDurationSec;
    this.ringRadius = this.config.ringStart - (this.config.ringStart - this.config.ringEnd) * progress;

    stepMovement(
      this.bodies.filter((b) => b.alive),
      (id) => this.inputs.get(id) ?? { x: 0, y: 0 },
      { accel: this.config.accel, maxSpeed: this.config.maxSpeed, friction: this.config.friction },
      dt,
    );

    this.collide();
    this.eliminate();
    if (this.aliveCount() <= 1 || this.timeLeft <= 0) this.endRound();
  }

  getBroadcast(): SumatorioBroadcast {
    return {
      phase: this.phase,
      round: this.round,
      totalRounds: this.totalRounds,
      ringRadius: this.ringRadius,
      timeLeft: this.timeLeft,
      bodies: this.bodies.map((b) => ({ id: b.id, x: b.x, y: b.y, alive: b.alive })),
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): SumatorioPrivate {
    const body = this.bodies.find((b) => b.id === playerId);
    return {
      phase: this.phase,
      alive: body?.alive ?? false,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private spawnRound(n: number): void {
    this.round = n;
    this.phase = 'running';
    this.timeLeft = this.config.roundDurationSec;
    this.ringRadius = this.config.ringStart;
    this.intermission = 0;
    this.inputs.clear();
    this.lastToucher.clear();
    this.bodies = this.players.map((p, i) => this.spawnBody(p.id, i));
  }

  private spawnBody(id: PlayerId, index: number): Body {
    const count = Math.max(1, this.players.length);
    const angle = (index / count) * Math.PI * 2 + this.rng() * 0.4;
    const r = this.config.ringStart * 0.45;
    return {
      id,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      vx: 0,
      vy: 0,
      alive: true,
    };
  }

  private collide(): void {
    resolveCollisions(
      this.bodies.filter((b) => b.alive),
      this.config.playerRadius,
      (aId, bId) => {
        this.lastToucher.set(aId, bId);
        this.lastToucher.set(bId, aId);
      },
    );
  }

  private eliminate(): void {
    const limit = this.ringRadius - this.config.playerRadius;
    for (const b of this.bodies) {
      if (!b.alive) continue;
      if (Math.hypot(b.x, b.y) > limit) {
        b.alive = false;
        const toucher = this.lastToucher.get(b.id);
        if (toucher) this.scores[toucher] = (this.scores[toucher] ?? 0) + 1;
      }
    }
  }

  private aliveCount(): number {
    return this.bodies.reduce((n, b) => n + (b.alive ? 1 : 0), 0);
  }

  private endRound(): void {
    if (this.aliveCount() === 1) {
      const survivor = this.bodies.find((b) => b.alive);
      if (survivor) this.scores[survivor.id] = (this.scores[survivor.id] ?? 0) + 1;
    }
    if (this.round >= this.totalRounds) {
      this._finished = true;
      this.phase = 'finished';
    } else {
      this.phase = 'roundEnd';
      this.intermission = this.config.intermissionSec;
    }
  }
}
