import { createSignaling } from '@/core/transport/create-signaling';
import { connectToHost, iceConfig, type RemoteConnection } from '@/core/transport/connection';
import { normalizeRoomCode, roomPeerId } from '@/shared/room';
import { PHONE_DEFAULT_MODE, parseMode, type ConnectionMode } from '@/shared/connection-mode';
import { isEnvelope, makeEnvelope } from '@/shared/protocol';
import type { LobbyState } from '@/shared/lobby';
import { isRecord } from '@/shared/validate';
import { escapeHtml } from '@/shared/dom';
import { renderGameUi } from './games';
import { t } from '@/core/i18n';
import { loadStats, saveStats, recordGame, earnedAchievements, winRate, ACHIEVEMENTS } from './stats';

const AVATARS = ['🦊', '🐸', '🐙', '🦄', '🐼', '🤖', '👽', '🐯', '🐨', '🦖', '🐳', '🍄'];
const IDENTITY_KEY = 'bpg.identity';
const TILT_GAMES: Record<string, true> = {
  sumatorio: true,
  'zombie-tag': true,
  'football-chaos': true,
  'snowboard-crash': true,
  'keepy-uppy': true,
};

interface Identity {
  name: string;
  avatar: string;
}

function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed['name'] === 'string' && typeof parsed['avatar'] === 'string') {
      return { name: parsed['name'], avatar: parsed['avatar'] };
    }
    return null;
  } catch {
    return null;
  }
}

function saveIdentity(identity: Identity): void {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    /* приватный режим */
  }
}

function errorMessage(payload: unknown): string {
  if (isRecord(payload) && typeof payload['message'] === 'string') return payload['message'];
  return t('error.invalidMessage');
}

export class PhoneApp {
  private conn: RemoteConnection | null = null;
  private playerId: string | null = null;
  private currentGameId: string | null = null;
  private roomCode = '';
  private mode: ConnectionMode = PHONE_DEFAULT_MODE;
  private selectedAvatar = AVATARS[0];
  private lobby: LobbyState | null = null;
  private broadcastState: unknown = null;
  private privateState: unknown = null;
  private lastRenderKey = '';
  private stats = loadStats();
  private listenersBound = false;

  constructor(private readonly root: HTMLElement) {}

  start(): void {
    const m = /room=([A-Za-z0-9]+)/.exec(location.hash);
    const code = m ? normalizeRoomCode(m[1]) : '';
    if (!code) {
      this.renderNoRoom();
      return;
    }
    this.roomCode = code;
    const net = /(?:^|[&#])net=([a-z]+)/.exec(location.hash);
    this.mode = parseMode(net?.[1] ?? null, PHONE_DEFAULT_MODE);
    if (!this.listenersBound) {
      this.listenersBound = true;
      this.root.addEventListener('click', this.onClick);
      this.root.addEventListener('keydown', this.onKeyDown);
    }

    const identity = loadIdentity();
    if (identity) {
      this.selectedAvatar = identity.avatar;
      this.renderConnecting();
      void this.join(identity);
    } else {
      this.renderJoinForm();
    }
  }

  private async join(identity: Identity): Promise<void> {
    try {
      const sig = await createSignaling(this.mode).join(roomPeerId(this.roomCode));
      const conn = await connectToHost(sig, iceConfig(this.mode));
      this.conn = conn;
      conn.onMessage((msg) => this.handleMessage(msg));
      conn.onClose(() => this.renderError(t('error.connectionClosed')));
      saveIdentity(identity);
      conn.sendReliable(makeEnvelope('hello', { name: identity.name, avatar: identity.avatar }));
    } catch (err) {
      this.renderError(err instanceof Error ? err.message : String(err));
    }
  }

  private send(kind: 'lobby-action', payload: unknown): void {
    this.conn?.sendReliable(makeEnvelope(kind, payload));
  }

  private sendGameInput(payload: unknown): void {
    this.conn?.sendReliable(makeEnvelope('game-input', payload, this.currentGameId ?? undefined));
  }

  private sendGameStream(payload: unknown): void {
    this.conn?.sendUnreliable(makeEnvelope('game-stream', payload, this.currentGameId ?? undefined));
  }

  private handleMessage(msg: unknown): void {
    if (!isEnvelope(msg)) return;
    switch (msg.kind) {
      case 'welcome':
        this.handleWelcome(msg.payload);
        break;
      case 'lobby-state':
        this.handleLobby(msg.payload);
        break;
      case 'game-start':
        this.handleGameStart(msg.payload);
        break;
      case 'game-end':
        this.handleGameEnd(msg.payload);
        break;
      case 'game-broadcast':
        this.broadcastState = msg.payload;
        this.renderGame();
        break;
      case 'game-private':
        this.privateState = msg.payload;
        this.renderGame();
        break;
      case 'error':
        this.renderError(errorMessage(msg.payload));
        break;
      default:
        break;
    }
  }

  private handleWelcome(payload: unknown): void {
    if (isRecord(payload) && typeof payload['playerId'] === 'string') {
      this.playerId = payload['playerId'];
    }
  }

  private handleGameEnd(payload: unknown): void {
    const gameId = this.currentGameId;
    this.currentGameId = null;
    this.broadcastState = null;
    this.privateState = null;
    this.lastRenderKey = '';
    if (!isRecord(payload) || payload['reason'] === 'aborted') return;
    const scores = payload['scores'];
    if (!isRecord(scores)) return;
    const myId = this.playerId;
    if (!myId || typeof scores[myId] !== 'number') return;
    const myScore = scores[myId] as number;
    const won = payload['winner'] === myId;
    this.stats = recordGame(this.stats, gameId ?? 'unknown', myScore, won);
    saveStats(this.stats);
  }

  private handleLobby(payload: unknown): void {
    if (!isRecord(payload)) return;
    this.lobby = payload as unknown as LobbyState;
    if (this.currentGameId) this.renderGame();
    else this.renderLobby();
  }

  private handleGameStart(payload: unknown): void {
    this.currentGameId = isRecord(payload) && typeof payload['gameId'] === 'string' ? payload['gameId'] : null;
    this.lastRenderKey = '';
    this.renderGame();
  }

  private nameOf(playerId: string): string {
    return this.lobby?.players.find((p) => p.id === playerId)?.name ?? playerId;
  }

  // ── Рендер ──────────────────────────────────────────────────────────────

  private renderNoRoom(): void {
    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h1>${t('app.name')}</h1>
      <p class="muted">${t('host.room.scan')}</p>
    </div></div>`;
  }

  private renderJoinForm(): void {
    const avatars = AVATARS.map(
      (a) => `<button type="button" class="avatar-option${a === this.selectedAvatar ? ' selected' : ''}" data-avatar="${a}">${a}</button>`,
    ).join('');

    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h1>${t('app.name')}</h1>
      <label>${t('phone.join.name')}</label>
      <input id="name-input" type="text" maxlength="24" placeholder="${t('phone.join.name')}" />
      <div class="avatar-row">${avatars}</div>
      <button id="join-btn" class="btn full">${t('phone.join.button')}</button>
      <button class="btn secondary full" data-act="stats">${t('stats.button')}</button>
    </div></div>`;

    const input = this.root.querySelector<HTMLInputElement>('#name-input');
    const btn = this.root.querySelector<HTMLButtonElement>('#join-btn');
    btn?.addEventListener('click', () => {
      const name = (input?.value ?? '').trim();
      if (!name) return;
      this.renderConnecting();
      void this.join({ name, avatar: this.selectedAvatar });
    });
  }

  private renderConnecting(): void {
    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <p class="muted">${t('phone.connecting')}</p>
    </div></div>`;
  }

  private renderLobby(): void {
    const snap = this.lobby;
    if (!snap) return;
    const isSpectator = this.playerId !== null && snap.spectators.includes(this.playerId);
    const isDirector = this.playerId !== null && snap.directorId === this.playerId;

    let content = '';
    switch (snap.phase) {
      case 'waiting':
        content = this.renderWaiting(snap, isSpectator, isDirector);
        break;
      case 'voting':
        content = isSpectator ? `<p class="muted">${t('phone.spectator')}</p>` : this.renderVote(snap, isDirector);
        break;
      case 'countdown':
        content = `<p class="muted">${t('host.lobby.vote.soon')}</p><h2>${escapeHtml(this.titleOf(snap.nextGameId))}</h2>`;
        break;
      case 'results':
        content = this.renderResults(snap);
        break;
      case 'finale':
        content = this.renderFinale(snap, isDirector);
        break;
    }

    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">${content}</div></div>`;
  }

  private renderWaiting(snap: LobbyState, isSpectator: boolean, isDirector: boolean): string {
    const players = snap.players
      .map((p) => `<li><span class="avatar">${escapeHtml(p.avatar)}</span> <span>${escapeHtml(p.name)}</span></li>`)
      .join('');
    const streak = this.stats.currentStreak >= 2 ? `<p class="muted">${t('stats.streak', { n: this.stats.currentStreak })}</p>` : '';
    return `<p>${t('phone.connected')}</p>
      <p class="muted">${isSpectator ? t('phone.spectator') : t('phone.waiting')}</p>
      ${players ? `<ul class="players-list">${players}</ul>` : ''}
      ${streak}
      <button class="btn secondary full" data-act="stats">${t('stats.button')}</button>
      ${isDirector ? `<button class="btn" data-act="start">${t('host.lobby.director.countdown')}</button>` : ''}`;
  }

  private renderVote(snap: LobbyState, isDirector: boolean): string {
    const myVote = this.playerId ? snap.votes[this.playerId] : undefined;
    const options = snap.options
      .map((o) => {
        const selected = o.gameId === myVote;
        return `<button class="vote-btn${selected ? ' selected' : ''}" data-act="vote" data-id="${o.gameId}">
          ${escapeHtml(t(o.titleKey))}${o.beta ? ' <em>beta</em>' : ''}
        </button>`;
      })
      .join('');

    return `<h2>${t('phone.vote.title')}</h2>
      ${snap.options.length ? `<div class="vote-list">${options}</div>` : `<p class="muted">${t('host.lobby.needPlayers', { n: snap.minPlayersNeeded })}</p>`}
      <div class="director-row">
        <button class="btn secondary" data-act="abstain">${t('phone.vote.abstain')}</button>
        ${isDirector ? `<button class="btn secondary" data-act="skip">${t('host.lobby.director.skip')}</button>` : ''}
      </div>`;
  }

  private renderResults(snap: LobbyState): string {
    const standings = [...snap.players]
      .sort((a, b) => (snap.lastResults?.[b.id] ?? 0) - (snap.lastResults?.[a.id] ?? 0))
      .map((p) => {
        const mine = p.id === this.playerId;
        return `<li class="${mine ? 'mine' : ''}"><span class="avatar">${escapeHtml(p.avatar)}</span>
          <span>${escapeHtml(p.name)}</span>
          <span class="spacer"></span><span class="score">${snap.lastResults?.[p.id] ?? 0}</span></li>`;
      })
      .join('');

    return `<h2>${t('host.lobby.standings')}</h2>
      <ul class="standings">${standings}</ul>
      <p class="muted">${t('phone.waiting')}</p>`;
  }

  private renderFinale(snap: LobbyState, isDirector: boolean): string {
    const sorted = Object.entries(snap.scores).sort(([, a], [, c]) => c - a);
    const place = sorted.findIndex(([id]) => id === this.playerId) + 1;
    const medals = ['🥇', '🥈', '🥉'];
    const podium = sorted
      .slice(0, 3)
      .map(([id, s], i) => {
        const p = snap.players.find((x) => x.id === id);
        return `<li><span class="rank">${medals[i] ?? `${i + 1}.`}</span><span class="avatar">${escapeHtml(p?.avatar ?? '')}</span>
          <span>${escapeHtml(p?.name ?? id)}</span><span class="spacer"></span><span class="score">${s}</span></li>`;
      })
      .join('');

    return `<h2>${t('phone.finale.title')}</h2>
      <p class="muted">${place > 0 ? t('phone.finale.yourPlace', { n: place }) : ''}</p>
      <ol class="standings">${podium || `<li class="muted">${t('host.noPlayers')}</li>`}</ol>
      ${isDirector ? `<button class="btn" data-act="rematch">${t('phone.finale.rematch')}</button>` : `<p class="muted">${t('phone.waiting')}</p>`}`;
  }

  private renderGame(): void {
    const gameId = this.currentGameId;
    if (!gameId) return;
    const title = this.titleOf(gameId);
    const isDirector = this.playerId !== null && this.lobby?.directorId === this.playerId;
    const ui =
      this.privateState === null
        ? `<p class="muted">${t('phone.waiting')}</p>`
        : renderGameUi(gameId, this.broadcastState, this.privateState, (id) => this.nameOf(id));
    const exit = isDirector ? `<button class="btn secondary full" data-act="abort-game">${t('game.exit')}</button>` : '';
    const html = `<div class="phone-wrap"><div class="phone-card">
      <h2>${escapeHtml(title)}</h2>${ui}${exit}
    </div></div>`;
    // Снапшоты приходят 20 Гц; перерисовываем только при изменении разметки,
    // иначе ввод (наклон/текст/рисование) стирается между снапшотами.
    if (html === this.lastRenderKey) return;
    this.lastRenderKey = html;
    this.root.innerHTML = html;
    this.bindGameControls();
  }

  private bindGameControls(): void {
    if (this.currentGameId && TILT_GAMES[this.currentGameId]) this.bindTiltPad();
    if (this.currentGameId === 'karakuli') this.bindDrawPad();
  }

  private bindTiltPad(): void {
    const pad = this.root.querySelector<HTMLElement>('#tilt-pad');
    const dot = this.root.querySelector<HTMLElement>('#tilt-dot');
    if (!pad || !dot) return;
    let active = false;

    const compute = (ev: PointerEvent): void => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let x = (ev.clientX - cx) / (rect.width / 2);
      let y = -(ev.clientY - cy) / (rect.height / 2);
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      dot.style.transform = `translate(${x * 44}px, ${-y * 44}px)`;
      this.sendGameStream({ kind: 'tilt', x, y });
    };

    const release = (): void => {
      if (!active) return;
      active = false;
      dot.style.transform = 'translate(0, 0)';
      this.sendGameStream({ kind: 'tilt', x: 0, y: 0 });
    };

    pad.addEventListener('pointerdown', (ev) => {
      active = true;
      pad.setPointerCapture(ev.pointerId);
      compute(ev);
    });
    pad.addEventListener('pointermove', (ev) => {
      if (active) compute(ev);
    });
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', release);
  }

  private bindDrawPad(): void {
    const svg = this.root.querySelector<SVGSVGElement>('#draw-pad');
    if (!svg) return;
    const NS = 'http://www.w3.org/2000/svg';
    let points: Array<{ x: number; y: number }> = [];
    let poly: SVGPolylineElement | null = null;

    const toPoint = (ev: PointerEvent): { x: number; y: number } => {
      const rect = svg.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      return { x, y };
    };

    const down = (ev: PointerEvent): void => {
      svg.setPointerCapture(ev.pointerId);
      points = [toPoint(ev)];
      poly = document.createElementNS(NS, 'polyline');
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#f28c38');
      poly.setAttribute('stroke-width', '3');
      poly.setAttribute('stroke-linecap', 'round');
      poly.setAttribute('stroke-linejoin', 'round');
      poly.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(poly);
    };
    const move = (ev: PointerEvent): void => {
      if (points.length === 0 || !poly) return;
      points.push(toPoint(ev));
      poly.setAttribute('points', points.map((p) => `${p.x},${p.y}`).join(' '));
    };
    const up = (): void => {
      if (points.length >= 2) {
        this.sendGameInput({ kind: 'stroke', points });
      }
      points = [];
      poly = null;
    };

    svg.addEventListener('pointerdown', down);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
  }

  private titleOf(gameId: string | null): string {
    if (!gameId) return t('app.name');
    return t(`game.${gameId}.title`);
  }

  // ── Действия ────────────────────────────────────────────────────────────

  private readonly onClick = (ev: MouseEvent): void => {
    const avatarEl = (ev.target as HTMLElement).closest<HTMLElement>('[data-avatar]');
    if (avatarEl?.dataset['avatar']) {
      this.selectedAvatar = avatarEl.dataset['avatar'];
      for (const o of this.root.querySelectorAll<HTMLButtonElement>('.avatar-option')) {
        o.classList.toggle('selected', o.dataset['avatar'] === this.selectedAvatar);
      }
      return;
    }
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    const id = el.getAttribute('data-id');
    switch (act) {
      case 'vote':
        if (id) this.send('lobby-action', { action: 'vote', gameId: id });
        break;
      case 'abstain':
        this.send('lobby-action', { action: 'abstain' });
        break;
      case 'start':
        this.send('lobby-action', { action: 'start' });
        break;
      case 'abort-game':
        this.send('lobby-action', { action: 'abort' });
        break;
      case 'skip':
        this.send('lobby-action', { action: 'skip' });
        break;
      case 'submit-answer':
        this.submitAnswer();
        break;
      case 'vote-answer':
        if (id !== null) this.sendGameInput({ kind: 'select', index: Number(id) });
        break;
      case 'submit-guess':
        this.submitGuess();
        break;
      case 'clear':
        this.sendGameInput({ kind: 'clear' });
        break;
      case 'use-item':
        this.sendGameInput({ kind: 'button' });
        break;
      case 'jump':
        this.sendGameInput({ kind: 'button' });
        break;
      case 'rate':
        if (id !== null) this.sendGameInput({ kind: 'select', index: Number(id) });
        break;
      case 'charades-guessed':
        this.sendGameInput({ kind: 'button', action: 'guessed' });
        break;
      case 'charades-skipped':
        this.sendGameInput({ kind: 'button', action: 'skipped' });
        break;
      case 'throw-bomb':
        this.sendGameInput({ kind: 'button' });
        break;
      case 'tower-tap':
        this.sendGameInput({ kind: 'button' });
        break;
      case 'bridge-place':
        this.sendGameInput({ kind: 'button' });
        break;
      case 'bridge-bet':
        if (id !== null) this.sendGameInput({ kind: 'select', index: Number(id) });
        break;
      case 'trivia-answer':
        if (id !== null) this.sendGameInput({ kind: 'select', index: Number(id) });
        break;
      case 'most-likely-vote':
        if (id !== null) this.sendGameInput({ kind: 'select', index: Number(id) });
        break;
      case 'rematch':
        this.send('lobby-action', { action: 'rematch' });
        break;
      case 'stats':
        this.renderStats();
        break;
      case 'stats-back':
        if (this.lobby) this.renderLobby();
        else this.renderJoinForm();
        break;
      default:
        break;
    }
  };

  private readonly onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== 'Enter') return;
    const target = ev.target as HTMLElement;
    if (target instanceof HTMLInputElement) {
      if (target.id === 'name-input') this.root.querySelector<HTMLButtonElement>('#join-btn')?.click();
      if (target.id === 'answer-input') this.submitAnswer();
      if (target.id === 'guess-input') this.submitGuess();
    }
  };

  private submitAnswer(): void {
    const input = this.root.querySelector<HTMLInputElement>('#answer-input');
    const text = (input?.value ?? '').trim();
    if (!text) return;
    this.sendGameInput({ kind: 'text', text });
    if (input) input.disabled = true;
  }

  private submitGuess(): void {
    const input = this.root.querySelector<HTMLInputElement>('#guess-input');
    const text = (input?.value ?? '').trim();
    if (!text) return;
    this.sendGameInput({ kind: 'text', text });
    if (input) input.value = '';
  }

  private renderError(message: string): void {
    const text = message.trim() || t('error.connectionFailed');
    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <p class="error">${escapeHtml(text)}</p>
      <button id="retry-btn" class="btn">${t('common.back')}</button>
    </div></div>`;
    this.root.querySelector('#retry-btn')?.addEventListener('click', () => this.start());
  }

  private renderStats(): void {
    const s = this.stats;
    const earned = earnedAchievements(s);
    const rows = Object.entries(s.byGame)
      .sort(([, a], [, b]) => b.played - a.played)
      .map(
        ([gameId, g]) =>
          `<li><span>${escapeHtml(t(`game.${gameId}.title`))}</span>
            <span class="spacer"></span>
            <span class="score">${g.played} · ${g.wins} 🏆 · ${g.bestScore}</span></li>`,
      )
      .join('');
    const achRows = ACHIEVEMENTS.map((a) => {
      const done = earned.includes(a.id);
      return `<li class="${done ? 'earned' : ''}">${done ? '✅' : '⬜'} ${t(`stats.ach.${a.id}`)}</li>`;
    }).join('');

    const body =
      s.gamesPlayed === 0
        ? `<p class="muted">${t('stats.empty')}</p>`
        : `<ul class="standings">
            <li><span>${t('stats.gamesPlayed')}</span><span class="spacer"></span><span class="score">${s.gamesPlayed}</span></li>
            <li><span>${t('stats.winRate', { n: winRate(s) })}</span></li>
            <li><span>${t('stats.streak', { n: s.currentStreak })}</span></li>
            <li><span>${t('stats.bestStreak', { n: s.bestStreak })}</span></li>
            <li><span>${t('stats.bestScore', { n: s.bestScore })}</span></li>
            <li><span>${t('stats.totalScore', { n: s.totalScore })}</span></li>
          </ul>
          <p class="muted">${t('stats.byGame')}</p>
          <ul class="standings">${rows || `<li class="muted">${t('stats.empty')}</li>`}</ul>`;

    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h2>${t('stats.title')}</h2>
      ${body}
      <p class="muted">${t('stats.achievements')}</p>
      <ul class="standings">${achRows}</ul>
      <button class="btn" data-act="stats-back">${t('stats.back')}</button>
    </div></div>`;
  }
}
