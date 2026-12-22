import type { SignalingMessage, SignalingPeer } from './signaling';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

/**
 * Соединение с двумя DataChannel-ами (§5.2):
 *  - `reliable` — упорядоченный (события);
 *  - `unreliable` — ненадёжный поток real-time ввода.
 * Сигналинг (SDP/ICE) идёт через {@link SignalingPeer}, данные — p2p.
 */
export interface RemoteConnection {
  sendReliable(msg: unknown): void;
  sendUnreliable(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

function parse(e: MessageEvent): unknown {
  return JSON.parse(e.data as string);
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  return new Error(String(err));
}

/** Хост: принять входящее соединение, ответить на offer, собрать каналы. */
export function acceptConnection(sig: SignalingPeer): Promise<RemoteConnection> {
  return new Promise((resolve, reject) => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    let reliable: RTCDataChannel | undefined;
    let unreliable: RTCDataChannel | undefined;
    let handler: ((msg: unknown) => void) | undefined;
    let closeHandler: (() => void) | undefined;

    const notifyClose = () => closeHandler?.();

    const finish = () => {
      if (reliable && reliable.readyState === 'open') {
        resolve({
          sendReliable: (m) => reliable!.send(JSON.stringify(m)),
          sendUnreliable: (m) => {
            if (unreliable && unreliable.readyState === 'open') {
              unreliable.send(JSON.stringify(m));
            }
          },
          onMessage: (cb) => {
            handler = cb;
          },
          onClose: (cb) => {
            closeHandler = cb;
          },
          close: () => {
            pc.close();
            sig.close();
          },
        });
      }
    };

    sig.onMessage((msg: SignalingMessage) => {
      switch (msg.type) {
        case 'offer':
          pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
            .then(() => pc.createAnswer())
            .then((answer) => pc.setLocalDescription(answer).then(() => answer))
            .then((answer) => sig.send({ type: 'answer', sdp: answer.sdp ?? '' }))
            .catch((err) => reject(toError(err)));
          break;
        case 'ice':
          if (msg.candidate) pc.addIceCandidate(msg.candidate).catch(() => {});
          break;
        case 'answer':
          break; // хост не получает answer
      }
    });

    pc.ondatachannel = (ev) => {
      const ch = ev.channel;
      if (ch.label === 'reliable') reliable = ch;
      else if (ch.label === 'unreliable') unreliable = ch;
      ch.onopen = () => finish();
      ch.onmessage = (e) => handler?.(parse(e));
      ch.onclose = notifyClose;
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') notifyClose();
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) sig.send({ type: 'ice', candidate: ev.candidate.toJSON() });
    };
  });
}

/** Телефон: создать каналы, послать offer, дождаться открытия надёжного. */
export function connectToHost(sig: SignalingPeer): Promise<RemoteConnection> {
  return new Promise((resolve, reject) => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const reliable = pc.createDataChannel('reliable', { ordered: true });
    const unreliable = pc.createDataChannel('unreliable', { ordered: false, maxRetransmits: 0 });
    let handler: ((msg: unknown) => void) | undefined;
    let closeHandler: (() => void) | undefined;

    const notifyClose = () => closeHandler?.();

    reliable.onopen = () => {
      resolve({
        sendReliable: (m) => reliable.send(JSON.stringify(m)),
        sendUnreliable: (m) => {
          if (unreliable.readyState === 'open') unreliable.send(JSON.stringify(m));
        },
        onMessage: (cb) => {
          handler = cb;
        },
        onClose: (cb) => {
          closeHandler = cb;
        },
        close: () => {
          pc.close();
          sig.close();
        },
      });
    };
    reliable.onmessage = (e) => handler?.(parse(e));
    reliable.onclose = notifyClose;
    unreliable.onmessage = (e) => handler?.(parse(e));

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') notifyClose();
    };

    sig.onMessage((msg: SignalingMessage) => {
      switch (msg.type) {
        case 'answer':
          pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }).catch((err) => reject(toError(err)));
          break;
        case 'ice':
          if (msg.candidate) pc.addIceCandidate(msg.candidate).catch(() => {});
          break;
        case 'offer':
          break; // телефон не получает offer
      }
    });

    pc.onicecandidate = (ev) => {
      if (ev.candidate) sig.send({ type: 'ice', candidate: ev.candidate.toJSON() });
    };

    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer).then(() => offer))
      .then((offer) => sig.send({ type: 'offer', sdp: offer.sdp ?? '' }))
      .catch((err) => reject(toError(err)));
  });
}
