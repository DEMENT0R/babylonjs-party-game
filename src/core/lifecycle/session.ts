import type { Scene } from '@babylonjs/core';
import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { MiniGame } from '../contracts/MiniGame';
import type { GameContext } from '../contracts/GameContext';
import type { EndResult } from '../contracts/types';
import type { GameEntry } from '@/games/registry';
import { createGameContext } from '../context';
import { mulberry32 } from '../random';
import { Router } from '../transport/router';

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 1 / 4;
export const SNAPSHOT_DT = 1 / 20;

export type SessionPhase = 'lobby' | 'loading' | 'running' | 'results';

export interface SessionEvents {
  onPhaseChange(phase: SessionPhase): void;
  onEnd(result: EndResult): void;
  broadcast(msg: unknown): void;
  sendPrivate(playerId: PlayerId, msg: unknown): void;
  announce(text: string): void;
  setTimer(seconds: number): void;
  setScores(scores: ScoreMap): void;
  createScene(): Scene;
}

/**
 * Стейт-машина сессии: `lobby → loading → running → results → lobby` (§8.2).
 * Владеет игрой, фикс. шагом, снапшотами и маршрутизацией ввода.
 */
export class Session {
  private phase: SessionPhase = 'lobby';
  private game: MiniGame | null = null;
  private ctx: GameContext | null = null;
  private readonly router = new Router();
  private players: PlayerRef[] = [];
  private readonly known = new Set<PlayerId>();
  private acc = 0;
  private snapAcc = 0;
  private ended = false;
  private loadToken = 0;

  constructor(private readonly events: SessionEvents) {}

  get currentPhase(): SessionPhase {
    return this.phase;
  }

  get activeGameId(): string | null {
    return this.game?.meta.id ?? null;
  }

  get playersSnapshot(): PlayerRef[] {
    return [...this.players];
  }

  setPlayers(players: PlayerRef[]): void {
    this.players = players;
    this.syncPlayers();
  }

  async startGame(entry: GameEntry, seed: number): Promise<boolean> {
    const token = ++this.loadToken;
    this.setPhase('loading');
    const mod = await entry.load();
    if (token !== this.loadToken) return false;
    const game = mod.default;
    this.ended = false;
    this.acc = 0;
    this.snapAcc = 0;

    this.router.bind(
      game.meta.id,
      (payload) => mod.schema.parseInput(payload),
      { onInput: (pid, input) => game.onInput(pid, input) },
    );

    const players = this.players;
    const rng = mulberry32(seed);
    this.ctx = createGameContext({
      gameId: game.meta.id,
      players,
      createScene: () => this.events.createScene(),
      assetsBase: (path) => `games/${game.meta.id}/assets/${path}`,
      broadcast: (msg) => this.events.broadcast(msg),
      sendPrivate: (pid, msg) => this.events.sendPrivate(pid, msg),
      announce: (text) => this.events.announce(text),
      setTimer: (seconds) => this.events.setTimer(seconds),
      setScores: (scores) => this.events.setScores(scores),
      requestEnd: (scores, reason) => this.finish({ scores, reason }),
      random: () => rng(),
    });

    try {
      await game.setup(this.ctx);
    } catch (err) {
      game.dispose();
      throw err;
    }
    if (token !== this.loadToken) {
      game.dispose();
      return false;
    }
    this.game = game;
    this.known.clear();
    this.syncPlayers();
    this.setPhase('running');
    return true;
  }

  /** Фиксированный шаг + периодические снапшоты. Детерминировано при заданном seed. */
  advance(dt: number): void {
    if (this.phase !== 'running' || !this.game) return;
    this.acc += Math.min(dt, MAX_FRAME_DT);
    while (this.acc >= FIXED_DT) {
      this.game.tick(FIXED_DT);
      this.acc -= FIXED_DT;
      if (this.ended) break;
    }
    this.snapAcc += dt;
    if (this.snapAcc >= SNAPSHOT_DT) {
      this.snapAcc = 0;
      this.flushSnapshots();
    }
  }

  handleMessage(playerId: PlayerId, msg: unknown): boolean {
    return this.router.route(playerId, msg);
  }

  /** Аборт извне (оболочка/сбой игры). */
  abort(): void {
    if (this.phase === 'running') {
      this.finish({ scores: this.emptyScores(), reason: 'aborted' });
      return;
    }
    if (this.phase === 'loading') {
      // Отменяем незавершённый запуск: startGame сам освободит игру после await.
      this.loadToken++;
      this.ended = true;
      this.router.bind(null, null, null);
      this.ctx = null;
      this.setPhase('results');
      this.events.onEnd({ scores: this.emptyScores(), reason: 'aborted' });
    }
  }

  /** Сброс после results → lobby; освобождает ресурсы игры. */
  reset(): void {
    this.loadToken++;
    this.router.bind(null, null, null);
    if (this.game) {
      this.game.dispose();
      this.game = null;
    }
    this.ctx = null;
    this.known.clear();
    this.acc = 0;
    this.snapAcc = 0;
    this.ended = false;
    this.setPhase('lobby');
  }

  private setPhase(phase: SessionPhase): void {
    this.phase = phase;
    this.events.onPhaseChange(phase);
  }

  private finish(request: EndResult | null): void {
    if (this.ended || this.phase !== 'running' || !this.game) return;
    this.ended = true;
    const own = this.game.end();
    // requestEnd (игра сама) / abort (оболочка) уточняют итог; end() всегда вызывается.
    const result: EndResult = {
      scores: request ? request.scores : own.scores,
      reason: request ? request.reason : own.reason,
    };
    this.setPhase('results');
    this.events.onEnd(result);
  }

  private emptyScores(): ScoreMap {
    const out: ScoreMap = {};
    for (const p of this.players) out[p.id] = 0;
    return out;
  }

  private flushSnapshots(): void {
    if (!this.game) return;
    this.events.broadcast(this.game.getBroadcastState());
    for (const p of this.players) {
      this.events.sendPrivate(p.id, this.game.getPrivateState(p.id));
    }
  }

  private syncPlayers(): void {
    if (!this.game) {
      this.known.clear();
      return;
    }
    for (const p of this.players) {
      if (!this.known.has(p.id)) {
        this.game.onPlayerJoin(p);
        this.known.add(p.id);
      }
    }
    for (const id of [...this.known]) {
      if (!this.players.some((p) => p.id === id)) {
        this.game.onPlayerLeave(id);
        this.known.delete(id);
      }
    }
  }
}
