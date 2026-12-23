import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptConnection } from '../transport/connection';
import type { SignalingMessage, SignalingPeer } from '../transport/signaling';

const originalRtc = globalThis.RTCPeerConnection;

afterEach(() => {
  globalThis.RTCPeerConnection = originalRtc;
});

function fakePeer(): { peer: SignalingPeer; emit: (msg: SignalingMessage) => void } {
  let handler: ((msg: SignalingMessage) => void) | undefined;
  return {
    peer: {
      send: () => {},
      onMessage: (cb) => {
        handler = cb;
      },
      close: () => {},
    },
    emit: (msg) => handler?.(msg),
  };
}

describe('acceptConnection', () => {
  it('не теряет ICE-кандидаты, пришедшие до применения remote description', async () => {
    const { promise: remoteApplied, resolve: applyRemote } = Promise.withResolvers<void>();
    const addIceCandidate = vi.fn(async () => {});

    class FakePeerConnection {
      ondatachannel: unknown;
      onconnectionstatechange: unknown;
      onicecandidate: unknown;
      setRemoteDescription = vi.fn(() => remoteApplied);
      createAnswer = vi.fn(async () => ({ type: 'answer', sdp: 'answer-sdp' }));
      setLocalDescription = vi.fn(async () => {});
      addIceCandidate = addIceCandidate;
      close = vi.fn();
    }
    globalThis.RTCPeerConnection = FakePeerConnection as unknown as typeof RTCPeerConnection;

    const { peer, emit } = fakePeer();
    const connection = acceptConnection(peer, { iceServers: [] });

    emit({ type: 'offer', sdp: 'offer-sdp' });
    const early = { candidate: 'early-candidate' };
    emit({ type: 'ice', candidate: early });

    // Пока setRemoteDescription не завершился, кандидат не должен добавляться —
    // иначе браузер отклонит его и потеряет.
    await Promise.resolve();
    expect(addIceCandidate).not.toHaveBeenCalled();

    applyRemote();
    await remoteApplied;
    await vi.waitFor(() => expect(addIceCandidate).toHaveBeenCalledWith(early));

    // Кандидаты после готовности применяются сразу.
    const late = { candidate: 'late-candidate' };
    emit({ type: 'ice', candidate: late });
    await vi.waitFor(() => expect(addIceCandidate).toHaveBeenCalledWith(late));

    peer.close();
    void connection;
  });
});
