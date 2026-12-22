import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'tower',
  titleKey: 'game.tower.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 120,
  inputs: ['phone', 'gamepad'],
  flags: { enabled: true },
};
