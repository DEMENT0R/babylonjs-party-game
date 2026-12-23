import type { ConnectionMode } from '@/shared/connection-mode';
import type { SignalingAdapter } from './signaling';
import { PeerJSSignaling } from './peerjs';
import { LocalSignaling } from './local-signaling';

/** Сигналинг по режиму: локальная сеть — свой сервер на хосте, интернет — PeerJS-облако. */
export function createSignaling(mode: ConnectionMode): SignalingAdapter {
  return mode === 'lan' ? new LocalSignaling() : new PeerJSSignaling();
}
