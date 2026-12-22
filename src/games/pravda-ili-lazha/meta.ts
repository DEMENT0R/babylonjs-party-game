import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'pravda-ili-lazha',
  titleKey: 'game.pravda-ili-lazha.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 300,
  inputs: ['phone'],
  flags: { enabled: true },
};
