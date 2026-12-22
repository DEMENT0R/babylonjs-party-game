import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { isRecord } from '@/shared/validate';

export type FootballPhase = 'running' | 'finished';

export interface FootballPlayer {
  id: PlayerId;
  x: number;
  y: number;
}

export interface FootballBroadcast {
  phase: FootballPhase;
  timeLeft: number;
  players: FootballPlayer[];
  ball: { x: number; y: number };
  scores: ScoreMap;
  lastScorer: PlayerId | null;
}

export interface FootballPrivate {
  phase: FootballPhase;
  score: number;
}

export interface FootballConfig {
  roundDurationSec: number;
  playerRadius: number;
  ballRadius: number;
  arenaHalfWidth: number;
  arenaHalfHeight: number;
  goalHalfWidth: number;
  accel: number;
  maxSpeed: number;
  friction: number;
  ballFriction: number;
  kickPower: number;
  pointsPerGoal: number;
}

const DEFAULT_CONFIG: FootballConfig = {
  roundDurationSec: 90,
  playerRadius: 0.5,
  ballRadius: 1.2,
  arenaHalfWidth: 10,
  arenaHalfHeight: 6,
  goalHalfWidth: 2,
  accel: 22,
  maxSpeed: 9,
  friction: 1.5,
  ballFriction: 0.4,
  kickPower: 14,
  pointsPerGoal: 1,
};

interface Body {
  id: PlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Чистая логика «Футбол-хаос» (§7.3): один гигантский мяч, один гол, авто-удар при касании. */
export class FootballLogic {
  private players: PlayerRef[];
  private readonly config: FootballConfig;

  private phase: FootballPhase = 'running';
  private timeLeft: number;
  private bodies: Body[] = [];
  private readonly inputs = new Map<PlayerId, { x: number; y: number }>();
  private scores: ScoreMap = {};
  private ball = { x: 0, y: 0, vx: 0, vy: 0 };
  private lastToucher: PlayerId | null = null;
  private _finished = false;

  constructor(players: PlayerRef[], config: Partial<FootballConfig> = {}) {
    this.players = [...players];
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.timeLeft = this.config.roundDurationSec;
    for (const p of this.players) this.scores[p.id] = 0;
    this.bodies = this.players.map((p, i) => this.spawnPlayer(p.id, i));
  }

  get finished(): boolean {
    return this._finished;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.bodies.push(this.spawnPlayer(p.id, this.bodies.length));
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.inputs.delete(id);
    if (this.lastToucher === id) this.lastToucher = null;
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
      this.clampPlayer(b);
    }

    this.collidePlayers();
    this.ballPlayerInteraction();
    this.moveBall(dt);

    if (this.timeLeft <= 0) {
      this.phase = 'finished';
      this._finished = true;
    }
  }

  getBroadcast(): FootballBroadcast {
    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      players: this.bodies.map((b) => ({ id: b.id, x: b.x, y: b.y })),
      ball: { x: this.ball.x, y: this.ball.y },
      scores: { ...this.scores },
      lastScorer: this.lastToucher,
    };
  }

  getPrivate(playerId: PlayerId): FootballPrivate {
    return {
      phase: this.phase,
      score: this.scores[playerId] ?? 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private spawnPlayer(id: PlayerId, index: number): Body {
    // стартуют слева колонной
    const count = Math.max(1, this.players.length);
    const x = -this.config.arenaHalfWidth + 2;
    const y = (index - (count - 1) / 2) * 1.2;
    return { id, x, y, vx: 0, vy: 0 };
  }

  private clampPlayer(b: Body): void {
    const hw = this.config.arenaHalfWidth - this.config.playerRadius;
    const hh = this.config.arenaHalfHeight - this.config.playerRadius;
    b.x = Math.max(-hw, Math.min(hw, b.x));
    b.y = Math.max(-hh, Math.min(hh, b.y));
  }

  private collidePlayers(): void {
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
      }
    }
  }

  private ballPlayerInteraction(): void {
    const min = this.config.playerRadius + this.config.ballRadius;
    for (const p of this.bodies) {
      const dx = this.ball.x - p.x;
      const dy = this.ball.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // выталкиваем игрока из мяча
      const overlap = min - dist;
      p.x -= nx * overlap;
      p.y -= ny * overlap;
      // авто-удар: мяч летит от игрока + импульс движения игрока
      this.ball.vx = nx * this.config.kickPower + p.vx * 0.5;
      this.ball.vy = ny * this.config.kickPower + p.vy * 0.5;
      this.lastToucher = p.id;
    }
  }

  private moveBall(dt: number): void {
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    const damp = Math.max(0, 1 - this.config.ballFriction * dt);
    this.ball.vx *= damp;
    this.ball.vy *= damp;

    const hw = this.config.arenaHalfWidth - this.config.ballRadius;
    const hh = this.config.arenaHalfHeight - this.config.ballRadius;

    // боковые стены — отскок
    if (this.ball.x < -hw) {
      this.ball.x = -hw;
      this.ball.vx = Math.abs(this.ball.vx);
    } else if (this.ball.x > hw) {
      this.ball.x = hw;
      this.ball.vx = -Math.abs(this.ball.vx);
    }

    // нижняя стена — отскок
    if (this.ball.y < -hh) {
      this.ball.y = -hh;
      this.ball.vy = Math.abs(this.ball.vy);
    }

    // верхняя стена: гол или отскок
    if (this.ball.y > hh) {
      if (Math.abs(this.ball.x) <= this.config.goalHalfWidth) {
        this.scoreGoal();
      } else {
        this.ball.y = hh;
        this.ball.vy = -Math.abs(this.ball.vy);
      }
    }
  }

  private scoreGoal(): void {
    if (this.lastToucher) {
      this.scores[this.lastToucher] = (this.scores[this.lastToucher] ?? 0) + this.config.pointsPerGoal;
    }
    // сброс мяча в центр
    this.ball.x = 0;
    this.ball.y = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.lastToucher = null;
  }
}
