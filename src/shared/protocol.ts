import type { PlayerRef } from './types';

export const PROTOCOL_VERSION = 1;

/**
 * Сообщения управления сессией. Не несут gameId: это слой лобби/соединения,
 * а не активной игры.
 */
export type ControlKind =
  | 'hello' //   phone -> host: представление игрока
  | 'welcome' // host -> phone: назначение playerId + снимок комнаты
  | 'error' //   host -> phone: ошибка протокола/валидации
  | 'lobby-state' // host -> phone: общий снимок лобби
  | 'lobby-action' // phone -> host: голос/действие ведущего
  | 'game-start' // host -> phone: начало игры (id + роли)
  | 'game-end' //   host -> phone: итоги
  | 'ping'
  | 'pong';

/** Сообщения, маршрутизируемые в активную игру; обязаны нести gameId. */
export type GameKind =
  | 'game-input' //     phone -> host (надёжный): submit/vote/button
  | 'game-stream' //    phone -> host (ненадёжный): real-time ввод
  | 'game-broadcast' // host -> phone: снапшот broadcast-состояния
  | 'game-private'; //   host -> phone: приватное состояние игрока

export type MessageKind = ControlKind | GameKind;

export interface Envelope<K extends string = string, P = unknown> {
  v: number;
  gameId?: string;
  kind: K;
  payload: P;
  ts: number;
}

export interface HelloPayload {
  name: string;
  avatar: string;
}

export interface WelcomePayload {
  playerId: string;
  roomCode: string;
  players: PlayerRef[];
}

export interface ErrorPayload {
  code: string;
  message: string;
}

export function makeEnvelope<K extends string, P>(
  kind: K,
  payload: P,
  gameId?: string,
): Envelope<K, P> {
  return { v: PROTOCOL_VERSION, gameId, kind, payload, ts: Date.now() };
}

/** Граничная проверка: сообщение хотя бы имеет строковый `kind`. */
export function isEnvelope(msg: unknown): msg is Envelope {
  if (typeof msg !== 'object' || msg === null) return false;
  return 'kind' in msg && typeof msg.kind === 'string';
}
