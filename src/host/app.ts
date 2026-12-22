import QRCode from 'qrcode';
import { createHostScene, type HostSceneHandle } from './scene';
import { isNewVersion, openChangelogDialog } from './changelog';
import { PeerJSSignaling } from '@/core/transport/peerjs';
import { acceptConnection } from '@/core/transport/connection';
import { Transport } from '@/core/transport/transport';
import { generateRoomCode, roomPeerId } from '@/shared/room';
import { PROTOCOL_VERSION, isEnvelope, makeEnvelope } from '@/shared/protocol';
import type { HelloPayload } from '@/shared/protocol';
import type { PlayerRef } from '@/shared/types';
import { emptyLobbyState, type LobbyState } from '@/shared/lobby';
import { isRecord, asString } from '@/shared/validate';
import { t } from '@/core/i18n';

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

export class HostApp {
  private readonly scene: HostSceneHandle;
  private readonly signaling = new PeerJSSignaling();
  private readonly transport = new Transport();
  private readonly players = new Map<string, PlayerRef>();
  private readonly roomCode = generateRoomCode();
  private lobby: LobbyState = emptyLobbyState(this.roomCode);

  constructor(
    private readonly root: HTMLElement,
    canvas: HTMLCanvasElement,
  ) {
    this.scene = createHostScene(canvas);
  }

  dispose(): void {
    this.scene.dispose();
  }

  async start(): Promise<void> {
    this.renderStatic();
    this.renderPlayers();
    this.bindChangelog();

    const host = await this.signaling.host(roomPeerId(this.roomCode));
    host.onPeer(async (sig) => {
      try {
        const conn = await acceptConnection(sig);
        const endpoint = this.transport.add(conn);
        endpoint.onMessage((msg) => this.handleMessage(endpoint.playerId, msg));
        conn.onClose(() => this.handleLeave(endpoint.playerId));
      } catch (err) {
        console.error('[host] accept failed', err);
        sig.close();
      }
    });

    await this.drawQr();
  }

  private renderStatic(): void {
    const code = this.roomCode;
    this.root.innerHTML = `
      <header class="topbar">
        <div class="brand">${t('app.name')}</div>
        <div class="version">${t('app.version', { version: __APP_VERSION__ })}</div>
        <div class="spacer"></div>
        <button id="changelog-btn" class="btn secondary">${t('host.changelog')}</button>
      </header>
      <main class="host-layout">
        <section class="panel">
          <h2>${t('host.room.title')}</h2>
          <p><span class="room-code">${code}</span></p>
          <p class="muted">${t('host.room.scan')}</p>
          <canvas id="qr-canvas"></canvas>
        </section>
        <section class="panel">
          <h2 id="players-title">${t('host.players.title', { count: 0 })}</h2>
          <ul id="players-list" class="players-list"></ul>
          <p id="empty-hint" class="muted">${t('host.noPlayers')}</p>
        </section>
      </main>
    `;
  }

  private async drawQr(): Promise<void> {
    const canvas = this.root.querySelector<HTMLCanvasElement>('#qr-canvas');
    if (!canvas) return;
    const url = `${location.origin}${import.meta.env.BASE_URL}play#room=${this.roomCode}`;
    await QRCode.toCanvas(canvas, url, { width: 220, margin: 1 });
  }

  private bindChangelog(): void {
    const btn = this.root.querySelector<HTMLButtonElement>('#changelog-btn');
    btn?.addEventListener('click', () => openChangelogDialog(this.root, __APP_VERSION__));
    if (isNewVersion(__APP_VERSION__)) {
      openChangelogDialog(this.root, __APP_VERSION__);
    }
  }

  private renderPlayers(): void {
    const list = this.root.querySelector<HTMLUListElement>('#players-list');
    const title = this.root.querySelector<HTMLElement>('#players-title');
    const hint = this.root.querySelector<HTMLElement>('#empty-hint');
    if (!list || !title) return;

    title.textContent = t('host.players.title', { count: this.players.size });
    list.replaceChildren();
    for (const player of this.players.values()) {
      const li = document.createElement('li');
      const avatar = document.createElement('span');
      avatar.className = 'avatar';
      avatar.textContent = player.avatar;
      const name = document.createElement('span');
      name.textContent = player.name;
      li.append(avatar, name);
      list.appendChild(li);
    }
    if (hint) hint.style.display = this.players.size === 0 ? '' : 'none';
  }

  private handleMessage(playerId: string, msg: unknown): void {
    if (!isEnvelope(msg)) return;
    if (msg.v !== PROTOCOL_VERSION) {
      this.sendError(playerId, 'badProtocol');
      return;
    }
    switch (msg.kind) {
      case 'hello':
        this.handleHello(playerId, msg.payload);
        break;
      default:
        // 001: лобби-действия и игровой ввод маршрутизируются позже (003/002)
        break;
    }
  }

  private handleHello(playerId: string, payload: unknown): void {
    const hello = parseHello(payload);
    if (!hello) {
      this.sendError(playerId, 'invalidMessage');
      return;
    }
    if (this.players.has(playerId)) return;

    this.players.set(playerId, { id: playerId, name: hello.name, avatar: hello.avatar });
    this.transport.sendTo(
      playerId,
      makeEnvelope('welcome', {
        playerId,
        roomCode: this.roomCode,
        players: [...this.players.values()],
      }),
    );
    this.broadcastLobby();
    this.renderPlayers();
  }

  private handleLeave(playerId: string): void {
    this.transport.remove(playerId);
    if (this.players.delete(playerId)) {
      this.broadcastLobby();
      this.renderPlayers();
    }
  }

  private broadcastLobby(): void {
    this.lobby.players = [...this.players.values()];
    this.transport.broadcast(makeEnvelope('lobby-state', this.lobby));
  }

  private sendError(playerId: string, code: string): void {
    this.transport.sendTo(
      playerId,
      makeEnvelope('error', { code, message: t(`error.${code}`) }),
    );
  }
}
