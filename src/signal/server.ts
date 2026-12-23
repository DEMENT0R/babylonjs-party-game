import { WebSocketServer, WebSocket } from 'ws';

/**
 * Мини-сигналинг для локальной сети (§3.3): роутер сообщений по комнатам.
 * Хост регистрирует комнату, телефоны присоединяются, сообщения адресуются
 * по server-назначенному id телефона (`from`/`to`). Работает на `/signal`
 * dev-сервера — без интернета и PeerJS-облака.
 */

type Wire =
  | { type: 'host'; room: string }
  | { type: 'join'; room: string }
  | { type: 'msg'; data?: unknown; from?: string; to?: string }
  | { type: 'close'; id: string }
  | { type: 'ok' }
  | { type: 'peer'; id: string }
  | { type: 'error'; reason: string };

export function attachSignalServer(wss: WebSocketServer): void {
  const hosts = new Map<string, WebSocket>();
  const phones = new Map<WebSocket, { id: string; room: string }>();
  let seq = 0;

  const send = (ws: WebSocket, msg: Wire): void => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };

  wss.on('connection', (ws) => {
    let role: 'host' | 'phone' | null = null;
    let room = '';
    let id = '';

    ws.on('message', (raw) => {
      let msg: Wire;
      try {
        msg = JSON.parse(String(raw)) as Wire;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'host': {
          room = msg.room;
          role = 'host';
          hosts.set(room, ws);
          send(ws, { type: 'ok' });
          break;
        }
        case 'join': {
          const host = hosts.get(msg.room);
          if (!host) {
            send(ws, { type: 'error', reason: 'no-host' });
            ws.close();
            return;
          }
          room = msg.room;
          role = 'phone';
          id = `p${++seq}`;
          phones.set(ws, { id, room });
          send(ws, { type: 'ok' });
          send(host, { type: 'peer', id });
          break;
        }
        case 'msg': {
          if (role === 'phone') {
            const host = hosts.get(room);
            if (host) send(host, { type: 'msg', from: id, data: msg.data });
          } else if (role === 'host' && typeof msg.to === 'string') {
            for (const [w, p] of phones) {
              if (p.room === room && p.id === msg.to) {
                send(w, { type: 'msg', data: msg.data });
                break;
              }
            }
          }
          break;
        }
        case 'close': {
          if (role === 'host') {
            for (const [w, p] of phones) {
              if (p.room === room && p.id === msg.id) {
                w.close();
                phones.delete(w);
                break;
              }
            }
          }
          break;
        }
        default:
          break;
      }
    });

    ws.on('close', () => {
      if (role === 'phone') {
        phones.delete(ws);
        const host = hosts.get(room);
        if (host) send(host, { type: 'close', id });
      } else if (role === 'host') {
        hosts.delete(room);
        for (const [w, p] of phones) {
          if (p.room === room) w.close();
        }
      }
    });
  });
}
