import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'football-chaos',
  titleKey: 'game.football-chaos.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 120,
  inputs: ['phone', 'gamepad'],
  engineVersion: 'A',
  flags: { enabled: true },
};
