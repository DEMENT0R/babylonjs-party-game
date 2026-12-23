import type { SignalingMessage, SignalingPeer } from './signaling';
import type { ConnectionMode } from '@/shared/connection-mode';
import { t } from '@/core/i18n';

const STUN_GOOGLE = 'stun:stun.l.google.com:19302';

/**
 * Публичный TURN самого PeerJS (тот же, что он использует для своего
 * сигнального соединения). STUN лишь сообщает свой адрес: если оба устройства
 * за NAT/мобильным оператором, без релея данные не пойдут.
 */
const TURN_PEERJS: RTCIceServer = {
  urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
  username: 'peerjs',
  credential: 'peerjsp',
};

/** TURN-серверы из конфига сборки (`VITE_TURN_URLS` через запятую, имя/пароль — `VITE_TURN_USERNAME`/`VITE_TURN_CREDENTIAL`). */
function turnServers(): RTCIceServer[] {
  const urls = import.meta.env.VITE_TURN_URLS as string | undefined;
  if (!urls) return [];
  const username = import.meta.env.VITE_TURN_USERNAME as string | undefined;
  const credential = import.meta.env.VITE_TURN_CREDENTIAL as string | undefined;
  return urls
    .split(',')
    .map((u) => u.trim())
    .filter((u) => u.length > 0)
    .map((urls) => ({
      urls,
      ...(username ? { username } : {}),
      ...(credential ? { credential } : {}),
    }));
}

/**
 * ICE-конфигурация по режиму:
 *  - `lan` — только host-кандидаты (прямая связь в одной сети, без STUN);
 *  - `internet` — STUN + TURN (свой из сборки, затем публичный PeerJS).
 */
export function iceConfig(mode: ConnectionMode): RTCConfiguration {
  if (mode === 'lan') return { iceServers: [] };
  return { iceServers: [{ urls: STUN_GOOGLE }, ...turnServers(), TURN_PEERJS] };
}

/**
 * Кандидаты могут прийти раньше, чем применён remote description (offer/answer
 * идёт отдельным сообщением): `addIceCandidate` до `setRemoteDescription`
 * отклоняется, и кандидат молча теряется — соединение между устройствами не
 * поднимается. Поэтому копим их до готовности remote description.
 */
function iceCandidateBuffer(pc: RTCPeerConnection): {
  add: (candidate: RTCIceCandidateInit) => void;
  remoteReady: () => void;
} {
  let ready = false;
  const pending: RTCIceCandidateInit[] = [];
  const tryAdd = (candidate: RTCIceCandidateInit) => {
    pc.addIceCandidate(candidate).catch(() => {});
  };
  return {
    add(candidate) {
      if (ready) tryAdd(candidate);
      else pending.push(candidate);
    },
    remoteReady() {
      ready = true;
      for (const candidate of pending.splice(0)) tryAdd(candidate);
    },
  };
}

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
export function acceptConnection(
  sig: SignalingPeer,
  config: RTCConfiguration = iceConfig('internet'),
): Promise<RemoteConnection> {
  return new Promise((resolve, reject) => {
    const pc = new RTCPeerConnection(config);
    const candidates = iceCandidateBuffer(pc);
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
            .then(() => {
              candidates.remoteReady();
              return pc.createAnswer();
            })
            .then((answer) => pc.setLocalDescription(answer).then(() => answer))
            .then((answer) => sig.send({ type: 'answer', sdp: answer.sdp ?? '' }))
            .catch((err) => reject(toError(err)));
          break;
        case 'ice':
          if (msg.candidate) candidates.add(msg.candidate);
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
      if (pc.connectionState === 'failed') reject(new Error(t('error.connectionFailed')));
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') notifyClose();
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) sig.send({ type: 'ice', candidate: ev.candidate.toJSON() });
    };
  });
}

/** Телефон: создать каналы, послать offer, дождаться открытия надёжного. */
export function connectToHost(
  sig: SignalingPeer,
  config: RTCConfiguration = iceConfig('internet'),
): Promise<RemoteConnection> {
  return new Promise((resolve, reject) => {
    const pc = new RTCPeerConnection(config);
    const candidates = iceCandidateBuffer(pc);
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
      if (pc.connectionState === 'failed') reject(new Error(t('error.connectionFailed')));
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') notifyClose();
    };

    sig.onMessage((msg: SignalingMessage) => {
      switch (msg.type) {
        case 'answer':
          pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp })
            .then(() => candidates.remoteReady())
            .catch((err) => reject(toError(err)));
          break;
        case 'ice':
          if (msg.candidate) candidates.add(msg.candidate);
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
