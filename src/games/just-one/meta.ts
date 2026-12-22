import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'just-one',
  titleKey: 'game.just-one.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 300,
  inputs: ['phone'],
  flags: { enabled: true },
};
