import { describe, it, expect } from 'vitest';
import { WebSocketServer } from 'ws';
import { attachSignalServer } from '@/signal/server';
import { LocalSignaling } from '../local-signaling';
import type { SignalingMessage, SignalingPeer } from '../signaling';

function startServer(): Promise<{ wss: WebSocketServer; port: number }> {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ port: 0 }, () => {
      const address = wss.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ wss, port });
    });
  });
}

describe('LocalSignaling', () => {
  it('хост и телефон обмениваются offer/answer/ice без интернета', async () => {
    const { wss, port } = await startServer();
    attachSignalServer(wss);
    const signaling = new LocalSignaling(`ws://127.0.0.1:${port}`);

    try {
      const host = await signaling.host('bpg-ABCD');
      const peerArrived = new Promise<SignalingPeer>((resolve) => {
        host.onPeer((peer) => resolve(peer));
      });

      const phone = await signaling.join('bpg-ABCD');
      const hostPeer = await peerArrived;

      // phone -> host: offer
      const offer = new Promise<SignalingMessage>((resolve) => hostPeer.onMessage(resolve));
      phone.send({ type: 'offer', sdp: 'sdp-offer' });
      expect(await offer).toEqual({ type: 'offer', sdp: 'sdp-offer' });

      // host -> phone: answer
      const answer = new Promise<SignalingMessage>((resolve) => phone.onMessage(resolve));
      hostPeer.send({ type: 'answer', sdp: 'sdp-answer' });
      expect(await answer).toEqual({ type: 'answer', sdp: 'sdp-answer' });

      // phone -> host: ice
      const ice = new Promise<SignalingMessage>((resolve) => hostPeer.onMessage(resolve));
      phone.send({ type: 'ice', candidate: { candidate: 'candidate-1' } });
      expect(await ice).toEqual({ type: 'ice', candidate: { candidate: 'candidate-1' } });

      host.close();
      phone.close();
    } finally {
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });

  it('join к несуществующей комнате падает с ошибкой', async () => {
    const { wss, port } = await startServer();
    attachSignalServer(wss);
    const signaling = new LocalSignaling(`ws://127.0.0.1:${port}`);

    try {
      await expect(signaling.join('bpg-NOPE')).rejects.toThrow('Комната не найдена');
    } finally {
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    }
  });
});
