import type { SignalingAdapter, SignalingHost, SignalingMessage, SignalingPeer } from './signaling';

interface Wire {
  type: 'ok' | 'peer' | 'msg' | 'error' | 'close';
  id?: string;
  from?: string;
  to?: string;
  data?: unknown;
  reason?: string;
}

function signalUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/signal`;
}

function parseWire(data: unknown): Wire | null {
  if (typeof data !== 'string') return null;
  try {
    const m = JSON.parse(data) as Wire;
    return m && typeof m === 'object' && typeof m.type === 'string' ? m : null;
  } catch {
    return null;
  }
}

/**
 * Локальный сигналинг поверх WebSocket к `/signal` на самом хосте (dev-сервер).
 * Не зависит от интернета и PeerJS-облака — для LAN-режима.
 */
export class LocalSignaling implements SignalingAdapter {
  constructor(private readonly url?: string) {}

  async host(peerId: string): Promise<SignalingHost> {
    const url = this.url ?? signalUrl();
    const ws = new WebSocket(url);
    const callbacks: Array<(peer: SignalingPeer, meta: { peerId: string }) => void> = [];
    const handlers = new Map<string, Set<(msg: SignalingMessage) => void>>();

    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => ws.send(JSON.stringify({ type: 'host', room: peerId }));
      ws.onerror = () => reject(new Error(`Не удалось запустить локальную комнату (${url})`));
      ws.onmessage = (ev) => {
        const m = parseWire(ev.data);
        if (m && m.type === 'ok') resolve();
      };
    });

    ws.onmessage = (ev) => {
      const m = parseWire(ev.data);
      if (!m) return;
      if (m.type === 'peer' && typeof m.id === 'string') {
        const id = m.id;
        const set = new Set<(msg: SignalingMessage) => void>();
        handlers.set(id, set);
        const peer: SignalingPeer = {
          send: (msg) => ws.send(JSON.stringify({ type: 'msg', to: id, data: msg })),
          onMessage: (cb) => {
            set.add(cb);
          },
          close: () => {
            ws.send(JSON.stringify({ type: 'close', id }));
            handlers.delete(id);
          },
        };
        for (const cb of callbacks) cb(peer, { peerId: id });
      } else if (m.type === 'msg' && typeof m.from === 'string') {
        const set = handlers.get(m.from);
        if (set) {
          const msg = m.data as SignalingMessage;
          for (const cb of set) cb(msg);
        }
      } else if (m.type === 'close' && typeof m.id === 'string') {
        handlers.delete(m.id);
      }
    };

    return {
      onPeer(cb) {
        callbacks.push(cb);
      },
      close() {
        ws.close();
      },
    };
  }

  async join(hostPeerId: string): Promise<SignalingPeer> {
    const url = this.url ?? signalUrl();
    const ws = new WebSocket(url);
    const handlers = new Set<(msg: SignalingMessage) => void>();

    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room: hostPeerId }));
      ws.onerror = () => reject(new Error(`Не удалось подключиться к комнате (${url})`));
      ws.onmessage = (ev) => {
        const m = parseWire(ev.data);
        if (!m) return;
        if (m.type === 'ok') resolve();
        else if (m.type === 'error') reject(new Error('Комната не найдена'));
      };
    });

    ws.onmessage = (ev) => {
      const m = parseWire(ev.data);
      if (m && m.type === 'msg') {
        const msg = m.data as SignalingMessage;
        for (const cb of handlers) cb(msg);
      }
    };

    return {
      send: (msg) => ws.send(JSON.stringify({ type: 'msg', data: msg })),
      onMessage: (cb) => {
        handlers.add(cb);
      },
      close: () => ws.close(),
    };
  }
}
