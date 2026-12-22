import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'racing-chaos',
  titleKey: 'game.racing-chaos.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 180,
  inputs: ['phone', 'gamepad'],
  engineVersion: 'B',
  flags: { enabled: true },
};
