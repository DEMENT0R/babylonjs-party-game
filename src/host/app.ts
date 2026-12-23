import QRCode from 'qrcode';
import type { Scene } from '@babylonjs/core';
import { SceneManager } from './scene';
import { isNewVersion, openChangelogDialog } from './changelog';
import { createSignaling } from '@/core/transport/create-signaling';
import { acceptConnection, iceConfig } from '@/core/transport/connection';
import { Transport } from '@/core/transport/transport';
import { Session } from '@/core/lifecycle/session';
import type { SessionEvents } from '@/core/lifecycle/session';
import { LobbyEngine } from '@/core/lobby/lobby';
import { games, type GameEntry } from '@/games/registry';
import { randomSeed } from '@/core/random';
import { generateRoomCode, roomPeerId } from '@/shared/room';
import { PROTOCOL_VERSION, isEnvelope, makeEnvelope } from '@/shared/protocol';
import type { HelloPayload } from '@/shared/protocol';
import type { PlayerId, PlayerRef, ScoreMap } from '@/shared/types';
import type { LobbyState } from '@/shared/lobby';
import type { EndResult } from '@/core/contracts/types';
import { isRecord, asString } from '@/shared/validate';
import { escapeHtml } from '@/shared/dom';
import { joinOrigin } from '@/shared/net';
import { HOST_DEFAULT_MODE, isLocalHostname, parseMode, type ConnectionMode } from '@/shared/connection-mode';
import { t } from '@/core/i18n';
import { renderHostGameUi } from './games';

const COUNTDOWN_MS = 3000;
const RESULT_SHOW_MS = 7000;
const NET_MODE_KEY = 'bpg.netmode';

/** Свой WebSocket-сигналинг `/signal` есть только на dev/preview-сервере, не на Pages. */
const LAN_SIGNALING_AVAILABLE = isLocalHostname(location.hostname);

function loadHostMode(): ConnectionMode {
  try {
    const saved = parseMode(localStorage.getItem(NET_MODE_KEY), HOST_DEFAULT_MODE);
    return !LAN_SIGNALING_AVAILABLE && saved === 'lan' ? 'internet' : saved;
  } catch {
    return HOST_DEFAULT_MODE;
  }
}

function parseHello(payload: unknown): HelloPayload | null {
  if (!isRecord(payload)) return null;
  try {
    const name = asString(payload['name'], 'name').trim();
    const avatar = asString(payload['avatar'], 'avatar');
    if (name.length === 0 || name.length > 24) return null;
    return { name, avatar };
  } catch {
    return null;
  }
}

function topScorePlayer(scores: ScoreMap): PlayerId | null {
  let best: PlayerId | null = null;
  let bestScore = -Infinity;
  for (const [id, s] of Object.entries(scores)) {
    if (s > bestScore) {
      bestScore = s;
      best = id;
    }
  }
  return best;
}

export class HostApp {
  private readonly sceneManager: SceneManager;
  private readonly transport = new Transport();
  private readonly lobby: LobbyEngine;
  private readonly session: Session;
  private readonly roomCode = generateRoomCode();
  private mode: ConnectionMode = loadHostMode();
  private signalingHost: { close(): void } | null = null;
  private netError: string | null = null;
  private gameScene: Scene | null = null;
  private countdownEndsAt: number | null = null;
  private resultsEndsAt: number | null = null;
  private announceText: string | null = null;
  private timerText: string | null = null;
  private gameBroadcast: unknown = null;
  private inGame = false;
  private lastFrame = performance.now();

  constructor(
    private readonly root: HTMLElement,
    canvas: HTMLCanvasElement,
  ) {
    this.sceneManager = new SceneManager(canvas);
    this.lobby = new LobbyEngine(this.roomCode);
    this.session = new Session(this.events);
  }

  async start(): Promise<void> {
    this.renderShell();
    this.sceneManager.showStub();
    this.renderConnectionMode();
    this.root.addEventListener('click', this.onActionClick);
    this.root.addEventListener('change', this.onActionChange);
    if (isNewVersion(__APP_VERSION__)) openChangelogDialog(this.root, __APP_VERSION__);
    await this.drawQr();

    this.renderLobby();
    requestAnimationFrame(this.loop);
    await this.initSignaling();
  }

  /** (Пере)запуск сигналинга по текущему режиму; ошибка — в панель, а не пустой экран. */
  private async initSignaling(allowLanFallback = true): Promise<void> {
    this.signalingHost?.close();
    this.signalingHost = null;
    this.netError = null;
    const mode = this.mode;

    try {
      const signaling = createSignaling(mode);
      const host = await signaling.host(roomPeerId(this.roomCode));
      this.signalingHost = host;
      host.onPeer(async (sig) => {
        try {
          const conn = await acceptConnection(sig, iceConfig(mode));
          const endpoint = this.transport.add(conn);
          endpoint.onMessage((msg) => this.handleMessage(endpoint.playerId, msg));
          conn.onClose(() => this.handleLeave(endpoint.playerId));
        } catch (err) {
          console.error('[host] accept failed', err);
          sig.close();
        }
      });
    } catch (err) {
      // Локальный запуск без доступа к PeerJS-облаку (или со старым выбором
      // «интернет» в localStorage): молча переключаемся на свой LAN-сигналинг.
      if (mode === 'internet' && allowLanFallback && isLocalHostname(location.hostname)) {
        console.warn('[host] internet signaling failed, fallback to lan', err);
        this.mode = 'lan';
        try {
          localStorage.setItem(NET_MODE_KEY, 'lan');
        } catch {
          /* приватный режим */
        }
        this.renderConnectionMode();
        void this.drawQr();
        await this.initSignaling(false);
        return;
      }
      this.netError = err instanceof Error ? err.message : String(err);
      console.error('[host] signaling failed', err);
    }
    this.renderConnectionMode();
  }

  private readonly events: SessionEvents = {
    onPhaseChange: () => {},
    onEnd: (result) => this.handleGameEnd(result),
    broadcast: (msg) => {
      this.gameBroadcast = msg;
      this.renderGameContent();
      this.transport.broadcast(makeEnvelope('game-broadcast', msg, this.session.activeGameId ?? undefined));
    },
    sendPrivate: (pid, msg) => this.transport.sendTo(pid, makeEnvelope('game-private', msg, this.session.activeGameId ?? undefined)),
    announce: (text) => {
      this.announceText = text;
      this.renderHud();
    },
    setTimer: (seconds) => {
      this.timerText = t('host.lobby.starting', { n: Math.ceil(seconds) });
      this.renderHud();
    },
    setScores: () => {},
    createScene: () => {
      const scene = this.sceneManager.newGameScene();
      this.gameScene = scene;
      return scene;
    },
  };

  // ── Цикл ────────────────────────────────────────────────────────────────

  private readonly loop = (now: number) => {
    const dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.session.advance(dt);
    this.lobby.tick(Date.now(), () => Math.random());
    this.updateTransitions(now);
    this.updateCountdown(now);
    requestAnimationFrame(this.loop);
  };

  private updateTransitions(now: number): void {
    // Голосование решило игру (таймером/рулеткой) — начать обратный отсчёт.
    if (
      !this.inGame &&
      this.lobby.currentPhase === 'countdown' &&
      this.countdownEndsAt === null &&
      this.lobby.decidedGame
    ) {
      this.beginCountdown();
      this.broadcastLobby();
      this.renderLobby();
    }
    if (
      !this.inGame &&
      this.countdownEndsAt !== null &&
      now >= this.countdownEndsAt &&
      this.lobby.decidedGame
    ) {
      const gameId = this.lobby.decidedGame;
      this.countdownEndsAt = null;
      void this.startGame(gameId);
    }
    if (this.resultsEndsAt !== null && now >= this.resultsEndsAt) {
      this.resultsEndsAt = null;
      this.beginNextVoting();
    }
  }

  private updateCountdown(now: number): void {
    const el = this.root.querySelector<HTMLElement>('#countdown');
    if (!el) return;
    if (!this.inGame && this.lobby.currentPhase === 'countdown' && this.countdownEndsAt !== null) {
      el.hidden = false;
      el.textContent = t('host.lobby.starting', { n: Math.max(1, Math.ceil((this.countdownEndsAt - now) / 1000)) });
    } else {
      el.hidden = true;
    }
  }

  // ── Входящие сообщения ──────────────────────────────────────────────────

  private handleMessage(playerId: PlayerId, msg: unknown): void {
    if (!isEnvelope(msg)) return;
    if (msg.v !== PROTOCOL_VERSION) {
      this.sendError(playerId, 'badProtocol');
      return;
    }
    switch (msg.kind) {
      case 'hello':
        this.handleHello(playerId, msg.payload);
        break;
      case 'lobby-action':
        this.handleLobbyAction(playerId, msg.payload);
        break;
      case 'game-input':
      case 'game-stream':
        this.session.handleMessage(playerId, msg);
        break;
      default:
        break;
    }
  }

  private handleHello(playerId: PlayerId, payload: unknown): void {
    const hello = parseHello(payload);
    if (!hello) {
      this.sendError(playerId, 'invalidMessage');
      return;
    }
    const ref: PlayerRef = { id: playerId, name: hello.name, avatar: hello.avatar };
    const already = this.lobby.snapshot().players.some((p) => p.id === playerId);
    this.lobby.addPlayer(ref);
    if (this.inGame) {
      this.lobby.markSpectator(playerId);
      this.session.setPlayers(this.lobby.activePlayers());
    }
    if (!already) {
      this.transport.sendTo(
        playerId,
        makeEnvelope('welcome', { playerId, roomCode: this.roomCode, players: this.lobby.snapshot().players }),
      );
    }
    this.broadcastLobby();
    this.renderLobby();
  }

  private handleLobbyAction(playerId: PlayerId, payload: unknown): void {
    if (!isRecord(payload)) return;
    const action = asString(payload['action'], 'action');
    switch (action) {
      case 'vote': {
        const gameId = payload['gameId'];
        this.lobby.castVote(playerId, typeof gameId === 'string' ? gameId : null);
        this.broadcastLobby();
        this.renderLobby();
        break;
      }
      case 'abstain':
        this.lobby.castVote(playerId, null);
        this.broadcastLobby();
        this.renderLobby();
        break;
      case 'skip':
        if (this.isPhoneDirector(playerId)) this.directorSkip();
        break;
      case 'start':
        if (this.isPhoneDirector(playerId)) this.directorStartVoting();
        break;
      case 'force':
        if (this.isPhoneDirector(playerId) && typeof payload['gameId'] === 'string') {
          this.directorForce(payload['gameId']);
        }
        break;
      case 'finale':
        if (this.isPhoneDirector(playerId)) {
          this.lobby.beginFinale();
          this.broadcastLobby();
          this.renderLobby();
        }
        break;
      case 'rematch':
        if (this.isPhoneDirector(playerId)) {
          this.lobby.rematch();
          this.broadcastLobby();
          this.renderLobby();
        }
        break;
      case 'abort':
        if (this.isPhoneDirector(playerId)) this.exitGame();
        break;
      default:
        break;
    }
  }

  private handleLeave(playerId: PlayerId): void {
    this.transport.remove(playerId);
    const existed = this.lobby.snapshot().players.some((p) => p.id === playerId);
    this.lobby.removePlayer(playerId);
    if (existed) {
      if (this.inGame) this.session.setPlayers(this.lobby.activePlayers());
      this.broadcastLobby();
      this.renderLobby();
    }
  }

  private sendError(playerId: PlayerId, code: string): void {
    this.transport.sendTo(playerId, makeEnvelope('error', { code, message: t(`error.${code}`) }));
  }

  private broadcastLobby(): void {
    this.transport.broadcast(makeEnvelope('lobby-state', this.lobby.snapshot()));
  }

  // ── Ведущий (хост-устройство и телефон-пульт) ──────────────────────────

  private isPhoneDirector(playerId: PlayerId): boolean {
    return this.lobby.snapshot().directorId === playerId;
  }

  private canBeginVoting(): boolean {
    const { standard, beta } = this.lobby.computeEligibility(games);
    return standard.length + beta.length > 0;
  }

  private directorStartVoting(): void {
    if (this.lobby.currentPhase !== 'waiting' && this.lobby.currentPhase !== 'results') return;
    if (!this.canBeginVoting()) return; // некому играть — остаёмся ждать
    this.lobby.beginVoting(games);
    this.broadcastLobby();
    this.renderLobby();
  }

  private directorSkip(): void {
    if (this.lobby.currentPhase === 'voting' && this.lobby.skipVote(() => Math.random())) {
      this.beginCountdown();
      this.broadcastLobby();
      this.renderLobby();
    }
  }

  private directorForce(gameId: string): void {
    if (this.inGame) return;
    this.lobby.forcePick(gameId);
    this.beginCountdown();
    this.broadcastLobby();
    this.renderLobby();
  }

  private directorKick(playerId: PlayerId): void {
    this.transport.remove(playerId);
    this.lobby.kick(playerId);
    this.broadcastLobby();
    this.renderLobby();
  }

  private setDirector(playerId: PlayerId): void {
    this.lobby.setDirector(playerId);
    this.broadcastLobby();
    this.renderLobby();
  }

  private beginCountdown(): void {
    this.countdownEndsAt = performance.now() + COUNTDOWN_MS;
  }

  private beginNextVoting(): void {
    if (!this.canBeginVoting()) {
      this.lobby.returnToWaiting();
      this.broadcastLobby();
      this.renderLobby();
      return;
    }
    this.lobby.beginVoting(games);
    this.broadcastLobby();
    this.renderLobby();
  }

  // ── Игровой цикл ────────────────────────────────────────────────────────

  private async startGame(gameId: string): Promise<void> {
    const entry = (games as Record<string, GameEntry>)[gameId];
    if (!entry) {
      this.beginNextVoting();
      return;
    }
    this.countdownEndsAt = null;
    this.inGame = true;
    this.renderLobby();
    this.renderHud();
    try {
      this.session.setPlayers(this.lobby.activePlayers());
      const started = await this.session.startGame(entry, randomSeed());
      if (!started || !this.inGame) return;
      this.transport.broadcast(makeEnvelope('game-start', { gameId }));
      this.renderHud();
    } catch (err) {
      console.error('[host] game failed', err);
      if (!this.inGame) return;
      this.abortGame({ reason: 'aborted' });
    }
  }

  /** Выход из активной игры: прерывает её и возвращает лобби в ожидание. */
  private exitGame(): void {
    if (!this.inGame) return;
    this.countdownEndsAt = null;
    this.session.abort();
  }

  private handleGameEnd(result: EndResult): void {
    const aborted = result.reason === 'aborted';
    const winner = aborted ? null : topScorePlayer(result.scores);
    if (aborted) this.lobby.returnToWaiting();
    else this.lobby.recordResult(result.scores, winner);
    const scene = this.gameScene;
    this.gameScene = null;
    this.session.reset();
    if (scene) this.sceneManager.clearGameScene(scene);
    this.sceneManager.showStub();

    this.inGame = false;
    this.countdownEndsAt = null;
    this.announceText = null;
    this.timerText = null;
    this.gameBroadcast = null;
    this.renderGameContent();
    this.transport.broadcast(makeEnvelope('game-end', { scores: result.scores, winner, reason: result.reason }));
    this.resultsEndsAt = aborted ? null : performance.now() + RESULT_SHOW_MS;
    this.broadcastLobby();
    this.renderLobby();
    this.renderHud();
  }

  private abortGame(reason: { reason: 'completed' | 'aborted' }): void {
    const result: EndResult = { scores: {}, reason: reason.reason };
    this.handleGameEnd(result);
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  private renderShell(): void {
    this.root.innerHTML = `
      <header class="topbar">
        <div class="brand">${t('app.name')}</div>
        <div class="version">${t('app.version', { version: __APP_VERSION__ })}</div>
        <div class="spacer"></div>
        <button class="btn secondary" data-act="changelog">${t('host.changelog')}</button>
      </header>
      <main class="host-layout">
        <section class="panel">
          <h2>${t('host.room.title')}</h2>
          <p><span class="room-code">${this.roomCode}</span></p>
          <p class="muted">${t('host.room.scan')}</p>
          <canvas id="qr-canvas"></canvas>
          <div id="net-mode" class="net-toggle"></div>
        </section>
        <section class="panel lobby-panel" id="lobby-panel"></section>
      </main>
      <div id="countdown" class="countdown" hidden></div>
      <div id="game-content" class="game-content" hidden></div>
      <div id="game-hud" class="game-hud" hidden></div>
    `;
  }

  private async drawQr(): Promise<void> {
    const canvas = this.root.querySelector<HTMLCanvasElement>('#qr-canvas');
    if (!canvas) return;
    const url = `${joinOrigin()}${import.meta.env.BASE_URL}play#room=${this.roomCode}&net=${this.mode}`;
    await QRCode.toCanvas(canvas, url, { width: 220, margin: 1 });
  }

  private renderConnectionMode(): void {
    const el = this.root.querySelector<HTMLElement>('#net-mode');
    if (!el) return;
    const lan = this.mode === 'lan';
    const error = this.netError
      ? `<p class="net-error">${escapeHtml(t('host.net.failed'))}<br><span class="net-error-detail">${escapeHtml(this.netError)}</span></p>`
      : '';
    const options = LAN_SIGNALING_AVAILABLE
      ? `<button class="net-option${lan ? ' active' : ''}" data-act="net" data-id="lan">${t('host.net.lan')}</button>
        <button class="net-option${lan ? '' : ' active'}" data-act="net" data-id="internet">${t('host.net.internet')}</button>`
      : `<button class="net-option active" data-act="net" data-id="internet">${t('host.net.internet')}</button>`;
    el.innerHTML = `
      <p class="net-title">${t('host.net.title')}</p>
      <div class="net-options">${options}</div>
      <p class="muted net-hint">${escapeHtml(t(lan ? 'host.net.lan.hint' : 'host.net.internet.hint'))}</p>
      ${LAN_SIGNALING_AVAILABLE ? `<p class="muted net-note">${t('host.net.qrNote')}</p>` : ''}
      ${error}
    `;
  }

  private setMode(mode: ConnectionMode): void {
    if (mode === this.mode) return;
    if (mode === 'lan' && !LAN_SIGNALING_AVAILABLE) return;
    this.mode = mode;
    try {
      localStorage.setItem(NET_MODE_KEY, mode);
    } catch {
      /* приватный режим */
    }
    this.renderConnectionMode();
    void this.drawQr();
    void this.initSignaling();
  }

  private readonly onActionClick = (ev: MouseEvent): void => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    const id = el.getAttribute('data-id');
    switch (act) {
      case 'changelog':
        openChangelogDialog(this.root, __APP_VERSION__);
        break;
      case 'start':
        this.directorStartVoting();
        break;
      case 'skip':
        this.directorSkip();
        break;
      case 'force':
        if (id) this.directorForce(id);
        break;
      case 'kick':
        if (id) this.directorKick(id);
        break;
      case 'director':
        if (id) this.setDirector(id);
        break;
      case 'next':
        this.resultsEndsAt = null;
        this.beginNextVoting();
        break;
      case 'abort-game':
        this.exitGame();
        break;
      case 'finale':
        this.lobby.beginFinale();
        this.broadcastLobby();
        this.renderLobby();
        break;
      case 'rematch':
        this.lobby.rematch();
        this.broadcastLobby();
        this.renderLobby();
        break;
      case 'net':
        if (id === 'lan' || id === 'internet') this.setMode(id);
        break;
      default:
        break;
    }
  };

  private readonly onActionChange = (ev: Event): void => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act="duration"]');
    if (!el) return;
    const value = Number((el as HTMLSelectElement).value);
    if (Number.isFinite(value)) this.lobby.configure({ voteDurationMs: value });
  };

  private gameTitle(gameId: string | null): string {
    if (!gameId) return '—';
    const entry = (games as Record<string, GameEntry>)[gameId];
    return entry ? t(entry.meta.titleKey) : gameId;
  }

  private renderLobby(): void {
    const snap = this.lobby.snapshot();
    const panel = this.root.querySelector<HTMLElement>('#lobby-panel');
    if (!panel) return;

    const players = snap.players
      .map(
        (p) => `<li>
          <span class="avatar">${escapeHtml(p.avatar)}</span>
          <span>${escapeHtml(p.name)}${p.id === snap.directorId ? ' · 🎛️' : ''}${snap.spectators.includes(p.id) ? ' · 👁' : ''}</span>
          <span class="spacer"></span>
          <button class="btn tiny" data-act="kick" data-id="${p.id}">✕</button>
          <button class="btn tiny secondary" data-act="director" data-id="${p.id}">🎛️</button>
        </li>`,
      )
      .join('');

    let phaseHtml: string;
    switch (snap.phase) {
      case 'waiting': {
        const minNeeded = this.lobby.minPlayersFor(games);
        phaseHtml = `<h2 class="waiting-title">${t('host.waiting')}</h2>
          <p class="muted">${t('host.room.scan')}</p>
          ${snap.players.length >= minNeeded
            ? `<button class="btn" data-act="start">${t('host.lobby.director.countdown')}</button>`
            : `<p class="muted">${t('host.lobby.needPlayers', { n: minNeeded })}</p>`}`;
        break;
      }
      case 'voting':
        phaseHtml = this.renderVoting(snap);
        break;
      case 'countdown':
        phaseHtml = `<h2>${t('host.lobby.vote.soon')} <strong>${escapeHtml(this.gameTitle(snap.nextGameId))}</strong></h2>`;
        break;
      case 'results':
        phaseHtml = this.renderResults();
        break;
      case 'finale':
        phaseHtml = this.renderFinale();
        break;
    }

    panel.innerHTML = `
      <h2>${t('host.players.title', { count: snap.players.length })}</h2>
      <ul class="players-list">${players || `<li class="muted">${t('host.noPlayers')}</li>`}</ul>
      <div class="phase-section">${phaseHtml}</div>
    `;
  }

  private renderVoting(snap: LobbyState): string {
    if (snap.options.length === 0) {
      const minNeeded = snap.minPlayersNeeded || this.lobby.minPlayersFor(games);
      return `<h2>${t('host.lobby.vote.title')}</h2><p class="muted">${t('host.lobby.needPlayers', { n: minNeeded })}</p>`;
    }
    const active = this.lobby.activePlayers().length || 1;
    const bars = snap.options
      .map((o) => {
        const count = Object.values(snap.votes).filter((v) => v === o.gameId).length;
        const pct = Math.round((count / active) * 100);
        return `<button class="vote-option${o.beta ? ' beta' : ''}" data-act="force" data-id="${o.gameId}">
          <span>${escapeHtml(t(o.titleKey))}${o.beta ? ' <em>beta</em>' : ''}</span>
          <span class="bar"><span class="fill" style="width:${pct}%"></span></span>
          <span class="count">${count}</span>
        </button>`;
      })
      .join('');

    const select = `<select data-act="duration">
      <option value="10000">10 с</option>
      <option value="15000" selected>15 с</option>
      <option value="20000">20 с</option>
      <option value="30000">30 с</option>
    </select>`;

    return `<h2>${t('host.lobby.vote.title')}</h2>
      <div class="vote-list">${bars}</div>
      <div class="director-row">${select} <button class="btn secondary" data-act="skip">${t('host.lobby.director.skip')}</button></div>`;
  }

  private renderResults(): string {
    const standings = this.lobby
      .standings()
      .map(
        (s, i) => `<li><span class="rank">${i + 1}.</span>
          <span class="avatar">${escapeHtml(s.player.avatar)}</span>
          <span>${escapeHtml(s.player.name)}</span>
          <span class="spacer"></span><span class="score">${s.score}</span></li>`,
      )
      .join('');

    return `<h2>${t('host.lobby.standings')}</h2>
      <ol class="standings">${standings || `<li class="muted">${t('host.noPlayers')}</li>`}</ol>
      <div class="director-row">
        <button class="btn" data-act="next">${t('host.lobby.results.next')}</button>
        <button class="btn secondary" data-act="finale">${t('host.finale.finish')}</button>
      </div>`;
  }

  private renderFinale(): string {
    const medals = ['🥇', '🥈', '🥉'];
    const podium = this.lobby
      .podium(3)
      .map(
        (s, i) => `<li><span class="rank">${medals[i] ?? `${i + 1}.`}</span>
          <span class="avatar">${escapeHtml(s.player.avatar)}</span>
          <span>${escapeHtml(s.player.name)}</span>
          <span class="spacer"></span><span class="score">${s.score}</span></li>`,
      )
      .join('');

    const table = this.lobby
      .standings()
      .map(
        (s, i) => `<li><span class="rank">${i + 1}.</span>
          <span class="avatar">${escapeHtml(s.player.avatar)}</span>
          <span>${escapeHtml(s.player.name)}</span>
          <span class="spacer"></span><span class="score">${s.score}</span></li>`,
      )
      .join('');

    return `<h2>${t('host.finale.title')}</h2>
      <p class="muted">${t('host.finale.podium')}</p>
      <ol class="standings">${podium || `<li class="muted">${t('host.noPlayers')}</li>`}</ol>
      <p class="muted">${t('host.lobby.standings')}</p>
      <ol class="standings">${table || `<li class="muted">${t('host.noPlayers')}</li>`}</ol>
      <button class="btn" data-act="rematch">${t('host.finale.rematch')}</button>`;
  }

  private renderHud(): void {
    this.setScreen();
    const hud = this.root.querySelector<HTMLElement>('#game-hud');
    if (!hud) return;
    hud.hidden = !this.inGame;
    if (!this.inGame) {
      hud.innerHTML = '';
      return;
    }
    hud.innerHTML = `${this.announceText ? `<p class="announce">${escapeHtml(this.announceText)}</p>` : ''}
      ${this.timerText ? `<p class="timer">${escapeHtml(this.timerText)}</p>` : ''}
      <button class="btn secondary" data-act="abort-game">${t('game.exit')}</button>`;
  }

  /** В игре лобби-разметка скрыта целиком, наружу остаются только canvas и игровой UI. */
  private setScreen(): void {
    const topbar = this.root.querySelector<HTMLElement>('.topbar');
    const layout = this.root.querySelector<HTMLElement>('.host-layout');
    if (topbar) topbar.hidden = this.inGame;
    if (layout) layout.hidden = this.inGame;
  }

  private renderGameContent(): void {
    const el = this.root.querySelector<HTMLElement>('#game-content');
    if (!el) return;
    const gameId = this.session.activeGameId;
    if (!this.inGame || gameId === null || this.gameBroadcast === null) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    const html = renderHostGameUi(gameId, this.gameBroadcast, (id) => this.nameOf(id));
    el.hidden = html === '';
    el.innerHTML = html;
  }

  private nameOf(playerId: string): string {
    return this.lobby.snapshot().players.find((p) => p.id === playerId)?.name ?? playerId;
  }
}
