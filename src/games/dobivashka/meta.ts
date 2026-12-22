import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'dobivashka',
  titleKey: 'game.dobivashka.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 240,
  inputs: ['phone'],
  flags: { enabled: true },
};
