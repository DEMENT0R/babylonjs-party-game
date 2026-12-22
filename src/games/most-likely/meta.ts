import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'most-likely',
  titleKey: 'game.most-likely.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 180,
  inputs: ['phone'],
  flags: { enabled: true },
};
