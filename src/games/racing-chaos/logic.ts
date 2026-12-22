import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';
import { createSlowMo, isSlowMo, tickSlowMo, triggerSlowMo } from '@/core/engines/physics';

export type RacingPhase = 'running' | 'finished';

export interface RacerState {
  id: PlayerId;
  s: number;
  speed: number;
  lap: number;
  boostTime: number;
}

export interface RacingBroadcast {
  phase: RacingPhase;
  totalLaps: number;
  trackLength: number;
  racers: RacerState[];
  scores: ScoreMap;
  winner: PlayerId | null;
  event: 'chicken' | 'trampoline' | null;
  eventTarget: PlayerId | null;
  slowMoActive: boolean;
}

export interface RacingPrivate {
  phase: RacingPhase;
  lap: number;
  score: number;
  cooldown: number;
  boosted: boolean;
}

export interface RacingConfig {
  totalLaps: number;
  trackLength: number;
  baseSpeed: number;
  autoAccel: number;
  maxSpeed: number;
  rubberBand: number;
  itemBoost: number;
  itemDurationSec: number;
  itemCooldownSec: number;
  eventIntervalSec: number;
  chickenSlow: number;
  trampolineBoost: number;
}

const DEFAULT_CONFIG: RacingConfig = {
  totalLaps: 3,
  trackLength: 100,
  baseSpeed: 3,
  autoAccel: 1.5,
  maxSpeed: 7,
  rubberBand: 0.8,
  itemBoost: 3.5,
  itemDurationSec: 1.5,
  itemCooldownSec: 5,
  eventIntervalSec: 5,
  chickenSlow: 0.5,
  trampolineBoost: 4,
};

interface Racer {
  id: PlayerId;
  s: number;
  speed: number;
  lap: number;
  boostTime: number;
  itemCooldown: number;
}

/** Чистая логика «Гонок-хаос» (§7.3): автогаз, одна кнопка «предмет», rubber-banding. */
export class RacingLogic {
  private players: PlayerRef[];
  private readonly rng: () => number;
  private readonly config: RacingConfig;

  private phase: RacingPhase = 'running';
  private racers: Racer[] = [];
  private scores: ScoreMap = {};
  private winner: PlayerId | null = null;
  private event: 'chicken' | 'trampoline' | null = null;
  private eventTarget: PlayerId | null = null;
  private eventTimer: number;
  private slowMo = createSlowMo();
  private _finished = false;

  constructor(players: PlayerRef[], rng: () => number, config: Partial<RacingConfig> = {}) {
    this.players = [...players];
    this.rng = rng;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.eventTimer = this.config.eventIntervalSec;
    for (const p of this.players) this.scores[p.id] = 0;
    this.racers = this.players.map((p, i) => ({
      id: p.id,
      s: -i * 2, // стартовая решётка
      speed: this.config.baseSpeed,
      lap: 0,
      boostTime: 0,
      itemCooldown: 0,
    }));
  }

  get finished(): boolean {
    return this._finished;
  }

  addPlayer(p: PlayerRef): void {
    if (this.players.some((x) => x.id === p.id)) return;
    this.players.push(p);
    this.scores[p.id] = 0;
    this.racers.push({ id: p.id, s: -2, speed: this.config.baseSpeed, lap: 0, boostTime: 0, itemCooldown: 0 });
  }

  removePlayer(id: PlayerId): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.racers = this.racers.filter((r) => r.id !== id);
  }

  onInput(playerId: PlayerId, input: PlayerInput): void {
    if (input.kind === 'button') this.useItem(playerId);
  }

  useItem(playerId: PlayerId): void {
    const racer = this.racers.find((r) => r.id === playerId);
    if (!racer || this.phase !== 'running') return;
    if (racer.itemCooldown > 0) return;
    racer.boostTime = this.config.itemDurationSec;
    racer.itemCooldown = this.config.itemCooldownSec;
  }

  tick(dt: number): void {
    if (this.phase !== 'running') return;
    const scale = tickSlowMo(this.slowMo, dt);
    const simDt = dt * scale;

    const avg = this.racers.reduce((sum, r) => sum + r.s, 0) / Math.max(1, this.racers.length);

    for (const r of this.racers) {
      // автогаз + ускорение до максимума
      r.speed += this.config.autoAccel * simDt;
      if (r.speed > this.config.maxSpeed) r.speed = this.config.maxSpeed;
      // rubber-banding: отстающие слегка быстрее
      const lag = (avg - r.s) / this.config.trackLength;
      r.speed *= 1 + this.config.rubberBand * lag * simDt;
      // предмет/буст
      if (r.boostTime > 0) {
        r.boostTime -= simDt;
        r.speed += this.config.itemBoost * simDt;
      }
      if (r.itemCooldown > 0) r.itemCooldown -= simDt;

      r.s += r.speed * simDt;
      if (r.s >= this.config.trackLength) {
        r.s -= this.config.trackLength;
        r.lap += 1;
      }
    }

    this.eventTimer -= simDt;
    if (this.eventTimer <= 0) {
      this.triggerEvent();
      this.eventTimer = this.config.eventIntervalSec;
    }

    const leader = this.racers.reduce((a, b) => (b.lap > a.lap || (b.lap === a.lap && b.s > a.s) ? b : a));
    if (leader.lap >= this.config.totalLaps) {
      this.finish(leader);
    }
  }

  getBroadcast(): RacingBroadcast {
    return {
      phase: this.phase,
      totalLaps: this.config.totalLaps,
      trackLength: this.config.trackLength,
      racers: this.racers.map((r) => ({ id: r.id, s: r.s, speed: r.speed, lap: r.lap, boostTime: r.boostTime })),
      scores: { ...this.scores },
      winner: this.winner,
      event: this.event,
      eventTarget: this.eventTarget,
      slowMoActive: isSlowMo(this.slowMo),
    };
  }

  getPrivate(playerId: PlayerId): RacingPrivate {
    const r = this.racers.find((x) => x.id === playerId);
    return {
      phase: this.phase,
      lap: r?.lap ?? 0,
      score: this.scores[playerId] ?? 0,
      cooldown: r?.itemCooldown ?? 0,
      boosted: (r?.boostTime ?? 0) > 0,
    };
  }

  getScores(): ScoreMap {
    return { ...this.scores };
  }

  private triggerEvent(): void {
    if (this.racers.length === 0) return;
    const target = this.racers[Math.floor(this.rng() * this.racers.length)];
    const type: 'chicken' | 'trampoline' = this.rng() < 0.5 ? 'chicken' : 'trampoline';
    this.event = type;
    this.eventTarget = target.id;
    if (type === 'chicken') {
      target.speed *= this.config.chickenSlow;
      triggerSlowMo(this.slowMo, 0.8);
    } else {
      target.speed = Math.min(this.config.maxSpeed, target.speed + this.config.trampolineBoost);
    }
  }

  private finish(leader: Racer): void {
    this.phase = 'finished';
    this._finished = true;
    this.winner = leader.id;
    // ранжирование по (lap, s)
    const ranked = [...this.racers].sort((a, b) => (b.lap - a.lap) || (b.s - a.s));
    ranked.forEach((r, i) => {
      this.scores[r.id] = Math.max(1, this.players.length - i);
    });
  }
}
