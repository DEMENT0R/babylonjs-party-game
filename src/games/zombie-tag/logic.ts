import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type Role = 'human' | 'zombie';
export type ZombiePhase = 'running' | 'finished';

export interface ZombieBody {
  id: PlayerId;
  x: number;
  y: number;
  role: Role;
}

export interface ZombieBroadcast {
  phase: ZombiePhase;
  timeLeft: number;
  bodies: ZombieBody[];
  zombieCount: number;
  humanCount: number;
  winner: 'humans' | 'zombies' | null;
  scores: ScoreMap;
}

export interface ZombiePrivate {
  phase: ZombiePhase;
  role: Role;
  score: number;
}

export interface ZombieConfig {
  roundDurationSec: number;
  playerRadius: number;
  arenaRadius: number;
  accel: number;
  maxSpeed: number;
  friction: number;
  infectRadius: number;
  pointsForSurvival: number;
  pointsForZombieWin: number;
}

const DEFAULT_CONFIG: ZombieConfig = {
  roundDurationSec: 75,
  playerRadius: 0.5,
  arenaRadius: 8,
  accel: 22,
  maxSpeed: 9,
  friction: 1.5,
  infectRadius: 1.2,
  pointsForSurvival: 2,
  pointsForZombieWin: 2,
};

interface Body {
  id: PlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  role: Role;
}

/** Чистая логика «Зомби-пятнашек» (Infection, §7.3): касание заражает. */
export class ZombieLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: ZombieConfig;

  private phase: ZombiePhase = 'running';
  private timeLeft: number;
  private bodies: Body[] = [];
  private readonly inputs = new Map<PlayerId, { x: number; y: number }>();
  private scores: ScoreMap = {};
  private winner: 'humans' | 'zombies' | null = null;
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<ZombieConfig> = {}) {
    this.players = [...players];
    this.rng = rng;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.timeLeft = this.config.roundDurationSec;
    for (const p of this.players) this.scores[p.id] = 0;
    this.spawn();
  }

  get finished(): boolean {
    return this._finished;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.bodies.push(this.spawnBody(p.id, this.bodies.length, 'human'));
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.inputs.delete(id);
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
    if (this.phase !== 'running') return;
    this.timeLeft -= dt;

    for (const b of this.bodies) {
      const input = this.inputs.get(b.id) ?? { x: 0, y: 0 };
      b.vx += input.x * this.config.accel * dt;
      b.vy += input.y * this.config.accel * dt;
      const damp = Math.max(0, 1 - this.config.friction * dt);
      b.vx *= damp;
      b.vy *= damp;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > this.config.maxSpeed) {
        b.vx = (b.vx / speed) * this.config.maxSpeed;
        b.vy = (b.vy / speed) * this.config.maxSpeed;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      this.clampToArena(b);
    }

    this.collide();
    this.infect();

    const humans = this.bodies.filter((b) => b.role === 'human').length;
    if (humans === 0) {
      this.finish('zombies');
    } else if (this.timeLeft <= 0) {
      this.finish('humans');
    }
  }

  getBroadcast(): ZombieBroadcast {
    const zombies = this.bodies.filter((b) => b.role === 'zombie').length;
    const humans = this.bodies.filter((b) => b.role === 'human').length;
    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      bodies: this.bodies.map((b) => ({ id: b.id, x: b.x, y: b.y, role: b.role })),
      zombieCount: zombies,
      humanCount: humans,
      winner: this.winner,
      scores: { ...this.scores },
    };
  }

  getPrivate(playerId: PlayerId): ZombiePrivate {
    const body = this.bodies.find((b) => b.id === playerId);
    return {
      phase: this.phase,
      role: body?.role ?? 'human',
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private spawn(): void {
    this.bodies = this.players.map((p, i) => this.spawnBody(p.id, i, 'human'));
    if (this.bodies.length > 0) {
      const zombieIndex = Math.floor(this.rng() * this.bodies.length);
      this.bodies[zombieIndex].role = 'zombie';
    }
  }

  private spawnBody(id: PlayerId, index: number, role: Role): Body {
    const count = Math.max(1, this.players.length);
    const angle = (index / count) * Math.PI * 2;
    const r = this.config.arenaRadius * 0.4;
    return {
      id,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      vx: 0,
      vy: 0,
      role,
    };
  }

  private clampToArena(b: Body): void {
    const limit = this.config.arenaRadius - this.config.playerRadius;
    const dist = Math.hypot(b.x, b.y);
    if (dist > limit && dist > 0) {
      const nx = b.x / dist;
      const ny = b.y / dist;
      b.x = nx * limit;
      b.y = ny * limit;
      const outward = b.vx * nx + b.vy * ny;
      if (outward > 0) {
        b.vx -= nx * outward;
        b.vy -= ny * outward;
      }
    }
  }

  private collide(): void {
    const min = this.config.playerRadius * 2;
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= min || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = min - dist;
        a.x -= nx * overlap / 2;
        a.y -= ny * overlap / 2;
        b.x += nx * overlap / 2;
        b.y += ny * overlap / 2;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.5;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }

  private infect(): void {
    for (const z of this.bodies) {
      if (z.role !== 'zombie') continue;
      for (const h of this.bodies) {
        if (h.role !== 'human') continue;
        if (Math.hypot(z.x - h.x, z.y - h.y) <= this.config.infectRadius) {
          h.role = 'zombie';
        }
      }
    }
  }

  private finish(winner: 'humans' | 'zombies'): void {
    this.winner = winner;
    this.phase = 'finished';
    this._finished = true;
    const points = winner === 'humans' ? this.config.pointsForSurvival : this.config.pointsForZombieWin;
    for (const b of this.bodies) {
      if (winner === 'humans' && b.role === 'human') {
        this.scores[b.id] = (this.scores[b.id] ?? 0) + points;
      } else if (winner === 'zombies' && b.role === 'zombie') {
        this.scores[b.id] = (this.scores[b.id] ?? 0) + points;
      }
    }
  }
}
