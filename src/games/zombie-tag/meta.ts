import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'zombie-tag',
  titleKey: 'game.zombie-tag.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 120,
  inputs: ['phone', 'gamepad'],
  engineVersion: 'A',
  flags: { enabled: true },
};
