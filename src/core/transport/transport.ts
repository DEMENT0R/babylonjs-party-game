import type { PlayerId } from '@/shared/types';
import type { RemoteConnection } from './connection';

export interface PeerEndpoint {
  readonly playerId: PlayerId;
  sendReliable(msg: unknown): void;
  sendUnreliable(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  close(): void;
}

/**
 * Реестр подключённых пиров. Не знает о протоколе: только назначает playerId
 * и раздаёт сообщения. Маршрутизация/валидация — в {@link Router} (002).
 */
export class Transport {
  private endpoints = new Map<PlayerId, PeerEndpoint>();

  constructor(private readonly makeId: () => PlayerId = () => crypto.randomUUID()) {}

  add(conn: RemoteConnection): PeerEndpoint {
    const playerId = this.makeId();
    const endpoint: PeerEndpoint = {
      playerId,
      sendReliable: (m) => conn.sendReliable(m),
      sendUnreliable: (m) => conn.sendUnreliable(m),
      onMessage: (cb) => conn.onMessage(cb),
      close: () => conn.close(),
    };
    this.endpoints.set(playerId, endpoint);
    return endpoint;
  }

  get(playerId: PlayerId): PeerEndpoint | undefined {
    return this.endpoints.get(playerId);
  }

  remove(playerId: PlayerId): void {
    this.endpoints.get(playerId)?.close();
    this.endpoints.delete(playerId);
  }

  get playerIds(): PlayerId[] {
    return [...this.endpoints.keys()];
  }

  broadcast(msg: unknown): void {
    for (const endpoint of this.endpoints.values()) endpoint.sendReliable(msg);
  }

  sendTo(playerId: PlayerId, msg: unknown): void {
    this.endpoints.get(playerId)?.sendReliable(msg);
  }
}
