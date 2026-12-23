import Peer, { DataConnection } from 'peerjs';
import { t } from '@/core/i18n';
import type { SignalingAdapter, SignalingHost, SignalingMessage, SignalingPeer } from './signaling';

function wrap(conn: DataConnection): SignalingPeer {
  return {
    send(msg: SignalingMessage) {
      conn.send(msg);
    },
    onMessage(cb) {
      conn.on('data', (data) => cb(data as SignalingMessage));
    },
    close() {
      conn.close();
    },
  };
}

/** Адаптер сигналинга поверх публичного PeerJS-облака (`0.peerjs.com`). */
export class PeerJSSignaling implements SignalingAdapter {
  async host(peerId: string): Promise<SignalingHost> {
    const peer = new Peer(peerId);
    await new Promise<void>((resolve, reject) => {
      peer.on('open', () => resolve());
      peer.on('error', (err) => reject(toError(err)));
    });

    const callbacks: Array<(p: SignalingPeer, meta: { peerId: string }) => void> = [];
    peer.on('connection', (conn) => {
      conn.on('open', () => {
        for (const cb of callbacks) cb(wrap(conn), { peerId: conn.peer });
      });
    });

    return {
      onPeer(cb) {
        callbacks.push(cb);
      },
      close() {
        peer.destroy();
      },
    };
  }

  async join(hostPeerId: string): Promise<SignalingPeer> {
    const peer = new Peer();
    await new Promise<void>((resolve, reject) => {
      const onOpen = () => {
        peer.off('error', onError);
        resolve();
      };
      const onError = (err: unknown) => {
        peer.off('open', onOpen);
        reject(toError(err));
      };
      peer.on('open', onOpen);
      peer.on('error', onError);
    });

    // PeerJS сообщает о недоступной комнате ошибкой `peer-unavailable` на Peer,
    // а не на DataConnection; без этого слушателя join зависал навсегда.
    const conn = peer.connect(hostPeerId, { reliable: true });
    await new Promise<void>((resolve, reject) => {
      const onOpen = () => {
        peer.off('error', onError);
        resolve();
      };
      const onError = (err: unknown) => {
        conn.off('open', onOpen);
        reject(toError(err));
      };
      peer.on('error', onError);
      conn.on('open', onOpen);
      conn.on('error', (err) => reject(toError(err)));
    });

    return wrap(conn);
  }
}

function peerErrorMessage(type: string): string {
  switch (type) {
    case 'peer-unavailable':
      return t('error.roomNotFound');
    case 'network':
    case 'socket-error':
    case 'socket-closed':
    case 'server-error':
    case 'disconnected':
      return t('error.signaling');
    default:
      return t('error.connectionFailed');
  }
}

/**
 * PeerJS кладёт в PeerError пустой message, когда оборачивает событие сокета
 * (`new PeerError(type, event)` → `Object.assign`, без message). Тогда UI
 * получал пустую строку ошибки и показывал одну кнопку — подставляем текст по типу.
 */
function toError(err: unknown): Error {
  if (err instanceof Error && err.message.trim()) return err;
  const type =
    typeof err === 'object' && err !== null && 'type' in err && typeof err['type'] === 'string'
      ? err['type']
      : '';
  return new Error(type ? peerErrorMessage(type) : t('error.connectionFailed'));
}
