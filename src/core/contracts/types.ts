import type { InputCapability, PlayerId, ScoreMap } from '@/shared/types';

export type GameInputKind = 'button' | 'tilt' | 'text' | 'select' | 'gamepad' | 'stroke' | 'clear';

/** Входное событие после валидации схемой игры. */
export interface PlayerInput {
  kind: GameInputKind;
  payload: unknown;
}

/** Метаданные игры — источник допустимости (§6.3) и маршрутизации. */
export interface GameMeta {
  id: string;
  titleKey: string;
  minPlayers: number;
  maxPlayers: number;
  durationSec: number;
  inputs: InputCapability[];
  engineVersion?: string;
  flags: { enabled: boolean; beta?: boolean };
}

export type EndReason = 'completed' | 'aborted';

export interface EndResult {
  scores: ScoreMap;
  reason: EndReason;
}

export type { PlayerId };
