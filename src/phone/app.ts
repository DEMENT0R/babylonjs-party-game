import { PeerJSSignaling } from '@/core/transport/peerjs';
import { connectToHost } from '@/core/transport/connection';
import { normalizeRoomCode, roomPeerId } from '@/shared/room';
import { isEnvelope, makeEnvelope } from '@/shared/protocol';
import type { LobbyState } from '@/shared/lobby';
import { isRecord } from '@/shared/validate';
import { t } from '@/core/i18n';

const AVATARS = ['🦊', '🐸', '🐙', '🦄', '🐼', '🤖', '👽', '🐯', '🐨', '🦖', '🐳', '🍄'];
const IDENTITY_KEY = 'bpg.identity';

interface Identity {
  name: string;
  avatar: string;
}

function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      isRecord(parsed) &&
      typeof parsed['name'] === 'string' &&
      typeof parsed['avatar'] === 'string'
    ) {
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

export class PhoneApp {
  private roomCode = '';
  private selectedAvatar = AVATARS[0];

  constructor(private readonly root: HTMLElement) {}

  start(): void {
    const m = /room=([A-Za-z0-9]+)/.exec(location.hash);
    const code = m ? normalizeRoomCode(m[1]) : '';
    if (!code) {
      this.renderNoRoom();
      return;
    }
    this.roomCode = code;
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
      const sig = await new PeerJSSignaling().join(roomPeerId(this.roomCode));
      const conn = await connectToHost(sig);
      conn.onMessage((msg) => this.handleMessage(msg));
      conn.onClose(() => this.renderError(t('error.connectionClosed')));
      saveIdentity(identity);
      conn.sendReliable(makeEnvelope('hello', { name: identity.name, avatar: identity.avatar }));
    } catch (err) {
      this.renderError(err instanceof Error ? err.message : String(err));
    }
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
      case 'error':
        this.renderError(errorMessage(msg.payload));
        break;
      default:
        break;
    }
  }

  private handleWelcome(_payload: unknown): void {
    // 001: playerId понадобится в 003 (голосование, ведущий).
  }

  private handleLobby(payload: unknown): void {
    if (!isRecord(payload)) return;
    const lobby = payload as unknown as LobbyState;
    this.renderConnected(lobby);
  }

  private renderNoRoom(): void {
    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h1>${t('app.name')}</h1>
      <p class="muted">${t('phone.join.title')}</p>
      <p class="muted">${t('host.room.scan')}</p>
    </div></div>`;
  }

  private renderJoinForm(): void {
    const avatars = AVATARS.map(
      (a) =>
        `<button type="button" class="avatar-option${a === this.selectedAvatar ? ' selected' : ''}" data-avatar="${a}">${a}</button>`,
    ).join('');

    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h1>${t('app.name')}</h1>
      <label>${t('phone.join.name')}</label>
      <input id="name-input" type="text" maxlength="24" placeholder="${t('phone.join.name')}" />
      <div class="avatar-row">${avatars}</div>
      <button id="join-btn" class="btn full">${t('phone.join.button')}</button>
    </div></div>`;

    const input = this.root.querySelector<HTMLInputElement>('#name-input');
    const btn = this.root.querySelector<HTMLButtonElement>('#join-btn');
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btn?.click();
    });

    for (const option of this.root.querySelectorAll<HTMLButtonElement>('.avatar-option')) {
      option.addEventListener('click', () => {
        const avatar = option.dataset['avatar'];
        if (!avatar) return;
        this.selectedAvatar = avatar;
        for (const el of this.root.querySelectorAll<HTMLButtonElement>('.avatar-option')) {
          el.classList.toggle('selected', el.dataset['avatar'] === avatar);
        }
      });
    }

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

  private renderConnected(lobby?: LobbyState): void {
    const players = lobby?.players ?? [];
    const list = players
      .map((p) => `<li><span class="avatar">${escapeHtml(p.avatar)}</span> <span>${escapeHtml(p.name)}</span></li>`)
      .join('');

    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <h1>${t('app.name')}</h1>
      <p>${t('phone.connected')}</p>
      <p class="muted">${t('phone.waiting')}</p>
      ${players.length ? `<ul class="players-list">${list}</ul>` : ''}
    </div></div>`;
  }

  private renderError(message: string): void {
    this.root.innerHTML = `<div class="phone-wrap"><div class="phone-card">
      <p class="error">${escapeHtml(message)}</p>
      <button id="retry-btn" class="btn">${t('common.back')}</button>
    </div></div>`;
    this.root.querySelector('#retry-btn')?.addEventListener('click', () => this.start());
  }
}

function errorMessage(payload: unknown): string {
  if (isRecord(payload) && typeof payload['message'] === 'string') return payload['message'];
  return t('error.invalidMessage');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[ch] ?? ch;
  });
}
