import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { WebSocketServer } from 'ws';
import { attachSignalServer } from './src/signal/server';

const pkg = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf-8'),
) as { version: string };

/** Локальные IPv4-адреса машины для join-ссылки при запуске через localhost. */
function lanHosts(): string[] {
  const hosts: string[] = [];
  for (const infos of Object.values(networkInterfaces())) {
    for (const info of infos ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      hosts.push(info.address);
    }
  }
  // Сначала привычные домашние/офисные сети, потом остальные приватные, в конце всё прочее.
  const preference = (ip: string): number => {
    if (ip.startsWith('192.168.')) return 3;
    if (ip.startsWith('10.')) return 2;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 1;
    return 0;
  };
  return hosts.sort((a, b) => preference(b) - preference(a));
}

const VIRTUAL_LAN_HOSTS_ID = 'virtual:lan-hosts';
const RESOLVED_LAN_HOSTS_ID = `\0${VIRTUAL_LAN_HOSTS_ID}`;

/**
 * В dev браузер открывает хост по `localhost`, но телефонам нужен LAN-IP.
 * `define` в Vite в dev не применяется, поэтому отдаём адреса виртуальным модулем;
 * в build он пустой — на продакшне QR строится от `location.origin`.
 */
function lanHostsPlugin(): Plugin {
  let command: 'serve' | 'build' = 'serve';
  return {
    name: 'virtual:lan-hosts',
    configResolved(config) {
      command = config.command;
    },
    resolveId(id) {
      if (id === VIRTUAL_LAN_HOSTS_ID) return RESOLVED_LAN_HOSTS_ID;
    },
    load(id) {
      if (id === RESOLVED_LAN_HOSTS_ID) {
        return `export default ${JSON.stringify(command === 'serve' ? lanHosts() : [])};`;
      }
    },
  };
}

/**
 * Локальный сигналинг (LAN-режим): WebSocket `/signal` на dev- и preview-сервере,
 * чтобы телефоны находили комнату без интернета и PeerJS-облака.
 */
function attachSignaling(httpServer: { on(event: string, cb: (...args: unknown[]) => void): void } | null | undefined): void {
  if (!httpServer) return;
  const wss = new WebSocketServer({ noServer: true });
  attachSignalServer(wss);
  httpServer.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] === '/signal') {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    }
  });
}

function signalingPlugin(): Plugin {
  return {
    name: 'local-signaling',
    configureServer(server) {
      attachSignaling(server.httpServer);
    },
    configurePreviewServer(server) {
      attachSignaling(server.httpServer);
    },
  };
}

export default defineConfig({
  base: '/babylonjs-party-game/',
  plugins: [lanHostsPlugin(), signalingPlugin()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    // LAN: телефоны в той же сети должны достучаться до dev-сервера.
    host: true,
  },
  build: {
    target: 'es2020',
    sourcemap: true,
    rollupOptions: {
      input: {
        host: resolve(import.meta.dirname, 'index.html'),
        play: resolve(import.meta.dirname, 'play.html'),
      },
    },
  },
});
