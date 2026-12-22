import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'hot-bomb',
  titleKey: 'game.hot-bomb.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 180,
  inputs: ['phone', 'gamepad'],
  flags: { enabled: true },
};
