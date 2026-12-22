/**
 * Сигналинг — подключаемый адаптер (§3.3). По умолчанию PeerJS-облако,
 * позже Firebase/Supabase. Транспорт обменивается через него SDP/ICE,
 * а сами данные идут по DataChannel-ам отдельного RTCPeerConnection.
 */
export type SignalingMessage =
  | { type: 'offer'; sdp: string }
  | { type: 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit };

export interface SignalingPeer {
  send(msg: SignalingMessage): void;
  onMessage(cb: (msg: SignalingMessage) => void): void;
  close(): void;
}

export interface SignalingHost {
  onPeer(cb: (peer: SignalingPeer, meta: { peerId: string }) => void): void;
  close(): void;
}

export interface SignalingAdapter {
  /** Хост: занять peer-id комнаты и ждать подключений телефонов. */
  host(peerId: string): Promise<SignalingHost>;
  /** Телефон: подключиться к хосту по peer-id комнаты. */
  join(hostPeerId: string): Promise<SignalingPeer>;
}
