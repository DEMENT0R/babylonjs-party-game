import type { PlayerId, PlayerRef, ScoreMap } from './types';

export type LobbyPhase = 'waiting' | 'voting' | 'countdown' | 'results' | 'finale';

export interface VoteOption {
  gameId: string;
  titleKey: string;
  beta: boolean;
}

/** Общий снимок лобби, транслируемый хосту и телефонам. */
export interface LobbyState {
  phase: LobbyPhase;
  roomCode: string;
  players: PlayerRef[];
  spectators: PlayerId[];
  directorId: PlayerId | null;
  options: VoteOption[];
  votes: Record<PlayerId, string>;
  /** Минимум игроков, чтобы появилась хотя бы одна игра (для подсказки). */
  minPlayersNeeded: number;
  timerEndsAt: number | null;
  recentlyPlayed: string[];
  lastResults: ScoreMap | null;
  lastWinner: string | null;
  nextGameId: string | null;
  /** Накопленные очки турнира (для финального табло/подиума). */
  scores: ScoreMap;
}

export function emptyLobbyState(roomCode: string): LobbyState {
  return {
    phase: 'waiting',
    roomCode,
    players: [],
    spectators: [],
    directorId: null,
    options: [],
    votes: {},
    minPlayersNeeded: 0,
    timerEndsAt: null,
    recentlyPlayed: [],
    lastResults: null,
    lastWinner: null,
    nextGameId: null,
    scores: {},
  };
}

/** Действия телефона в лобби. */
export type LobbyAction =
  | { action: 'vote'; gameId: string | null }
  | { action: 'abstain' }
  | { action: 'finale' }
  | { action: 'rematch' };
