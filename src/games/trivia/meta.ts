import type { GameMeta } from '@/core/contracts/types';

export const meta: GameMeta = {
  id: 'trivia',
  titleKey: 'game.trivia.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 180,
  inputs: ['phone'],
  flags: { enabled: true },
};
