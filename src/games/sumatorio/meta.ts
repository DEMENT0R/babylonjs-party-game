import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'sumatorio',
  titleKey: 'game.sumatorio.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 240,
  inputs: ['phone', 'gamepad'],
  engineVersion: 'A',
  flags: { enabled: true },
};
