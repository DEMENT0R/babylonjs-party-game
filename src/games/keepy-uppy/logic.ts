import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { stepMovement } from '@/core/engines/arena';
import { isRecord } from '@/shared/validate';

export type KeepyPhase = 'running' | 'finished';

export interface KeepyPlayer {
  id: PlayerId;
  x: number;
}

export interface KeepyBroadcast {
  phase: KeepyPhase;
  timeLeft: number;
  players: KeepyPlayer[];
  ball: { x: number; y: number };
  touches: number;
  drops: number;
  scores: ScoreMap;
}

export interface KeepyPrivate {
  phase: KeepyPhase;
  touches: number;
  score: number;
}

export interface KeepyConfig {
  roundTimeSec: number;
  gravity: number;
  bounceSpeed: number;
  playerRadius: number;
  ballRadius: number;
  hitHeight: number;
  arenaHalfWidth: number;
  accel: number;
  maxSpeed: number;
  friction: number;
  pointsPerTouch: number;
}

const DEFAULT_CONFIG: KeepyConfig = {
  roundTimeSec: 60,
  gravity: 30,
  bounceSpeed: 12,
  playerRadius: 0.5,
  ballRadius: 0.4,
  hitHeight: 1.8,
  arenaHalfWidth: 8,
  accel: 22,
  maxSpeed: 9,
  friction: 1.5,
  pointsPerTouch: 1,
};

interface Body {
  id: PlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Чистая логика «Кипи мяч» (§7.3): кооп — всей командой держать мяч в воздухе. */
export class KeepyLogic {
  private players: PlayerRef[];
  private readonly config: KeepyConfig;

  private phase: KeepyPhase = 'running';
  private timeLeft: number;
  private bodies: Body[] = [];
  private readonly inputs = new Map<PlayerId, { x: number; y: number }>();
  private scores: ScoreMap = {};
  private touches = 0;
  private drops = 0;
  private ball = { x: 0, y: 5, vx: 0, vy: 0 };
  private _finished = false;

  constructor(players: PlayerRef[], config: Partial<KeepyConfig> = {}) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.timeLeft = this.config.roundTimeSec;
    for (const p of this.players) this.scores[p.id] = 0;
    this.bodies = this.players.map((p, i) => this.spawn(p.id, i));
  }

  get finished(): boolean {
    return this._finished;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.bodies.push(this.spawn(p.id, this.bodies.length));
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.inputs.delete(id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (input.kind !== 'tilt' && input.kind !== 'gamepad') return;
    if (!isRecord(input.payload) || typeof input.payload['x'] !== 'number') return;
    const x = input.payload['x'];
    this.inputs.set(playerId, { x, y: 0 });
  }

  tick(dt: number): void {
    if (this.phase !== 'running') return;
    this.timeLeft -= dt;

    stepMovement(
      this.bodies,
      (id) => this.inputs.get(id) ?? { x: 0, y: 0 },
      { accel: this.config.accel, maxSpeed: this.config.maxSpeed, friction: this.config.friction },
      dt,
    );
    for (const b of this.bodies) {
      b.y = 0;
      b.vy = 0;
      const limit = this.config.arenaHalfWidth - this.config.playerRadius;
      b.x = Math.max(-limit, Math.min(limit, b.x));
    }

    // физика мяча
    this.ball.vy -= this.config.gravity * dt;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    const hw = this.config.arenaHalfWidth - this.config.ballRadius;
    if (this.ball.x < -hw) {
      this.ball.x = -hw;
      this.ball.vx = Math.abs(this.ball.vx);
    } else if (this.ball.x > hw) {
      this.ball.x = hw;
      this.ball.vx = -Math.abs(this.ball.vx);
    }

    // касание игроком — подброс вверх
    for (const p of this.bodies) {
      const reach = this.config.playerRadius + this.config.ballRadius;
      if (Math.abs(this.ball.x - p.x) < reach && this.ball.y < this.config.hitHeight && this.ball.vy < 0) {
        this.ball.vy = this.config.bounceSpeed;
        this.ball.vx = (this.ball.x - p.x) * 3 + p.vx * 0.4;
        this.touches += 1;
        this.scores[p.id] = (this.scores[p.id] ?? 0) + this.config.pointsPerTouch;
      }
    }

    // мяч упал — сброс
    if (this.ball.y <= this.config.ballRadius) {
      this.drops += 1;
      this.ball.x = 0;
      this.ball.y = 5;
      this.ball.vx = 0;
      this.ball.vy = this.config.bounceSpeed * 0.6;
    }

    if (this.timeLeft <= 0) {
      this.phase = 'finished';
      this._finished = true;
    }
  }

  getBroadcast(): KeepyBroadcast {
    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      players: this.bodies.map((b) => ({ id: b.id, x: b.x })),
      ball: { x: this.ball.x, y: this.ball.y },
      touches: this.touches,
      drops: this.drops,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): KeepyPrivate {
    return {
      phase: this.phase,
      touches: this.scores[playerId] ?? 0,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private spawn(id: PlayerId, index: number): Body {
    const count = Math.max(1, this.players.length);
    const x = (index - (count - 1) / 2) * 1.4;
    return { id, x, y: 0, vx: 0, vy: 0 };
  }
}
