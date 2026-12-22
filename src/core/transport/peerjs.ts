import Peer, { DataConnection } from 'peerjs';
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
      peer.on('open', () => resolve());
      peer.on('error', (err) => reject(toError(err)));
    });

    const conn = peer.connect(hostPeerId, { reliable: true });
    await new Promise<void>((resolve, reject) => {
      conn.on('open', () => resolve());
      conn.on('error', (err) => reject(toError(err)));
    });

    return wrap(conn);
  }
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const type: unknown = err.type;
    return new Error(typeof type === 'string' ? type : JSON.stringify(type));
  }
  return new Error(String(err));
}
