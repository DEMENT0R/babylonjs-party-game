import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'snowboard-crash',
  titleKey: 'game.snowboard-crash.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 240,
  inputs: ['phone', 'gamepad'],
  engineVersion: 'B',
  flags: { enabled: true },
};
