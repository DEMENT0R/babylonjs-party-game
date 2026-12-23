import { describe, it, expect } from 'vitest';
import { WebSocketServer, WebSocket } from 'ws';
import { attachSignalServer } from '../server';

interface Wire {
  type?: string;
  id?: string;
  from?: string;
  data?: unknown;
}

function startServer(): Promise<{ wss: WebSocketServer; port: number }> {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ port: 0 }, () => {
      const address = wss.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ wss, port });
    });
  });
}

function openClient(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function next(ws: WebSocket): Promise<Wire> {
  return new Promise((resolve) => {
    ws.once('message', (raw) => resolve(JSON.parse(String(raw)) as Wire));
  });
}

describe('attachSignalServer', () => {
  it('соединяет хоста и телефон и маршрутизирует сообщения', async () => {
    const { wss, port } = await startServer();
    attachSignalServer(wss);

    let host: WebSocket | undefined;
    let phone: WebSocket | undefined;
    try {
      host = await openClient(`ws://127.0.0.1:${port}`);
      host.send(JSON.stringify({ type: 'host', room: 'bpg-ABCD' }));
      expect(await next(host)).toEqual({ type: 'ok' });

      const peerPromise = next(host);
      phone = await openClient(`ws://127.0.0.1:${port}`);
      phone.send(JSON.stringify({ type: 'join', room: 'bpg-ABCD' }));
      expect(await next(phone)).toEqual({ type: 'ok' });

      const peer = await peerPromise;
      expect(peer.type).toBe('peer');
      const id = peer.id!;

      const toHost = next(host);
      phone.send(JSON.stringify({ type: 'msg', data: { a: 1 } }));
      expect(await toHost).toEqual({ type: 'msg', from: id, data: { a: 1 } });

      const toPhone = next(phone);
      host.send(JSON.stringify({ type: 'msg', to: id, data: { b: 2 } }));
      expect(await toPhone).toEqual({ type: 'msg', data: { b: 2 } });
    } finally {
      host?.terminate();
      phone?.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });

  it('отвечает ошибкой, если хоста комнаты нет', async () => {
    const { wss, port } = await startServer();
    attachSignalServer(wss);

    let phone: WebSocket | undefined;
    try {
      phone = await openClient(`ws://127.0.0.1:${port}`);
      phone.send(JSON.stringify({ type: 'join', room: 'bpg-NOPE' }));
      expect(await next(phone)).toEqual({ type: 'error', reason: 'no-host' });
    } finally {
      phone?.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });
});
