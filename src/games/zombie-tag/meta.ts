import type { GameMeta } from '@/core/contracts/types';
import { ARENA_ENGINE_VERSION } from '@/core/engines/arena';

export const meta: GameMeta = {
  id: 'zombie-tag',
  titleKey: 'game.zombie-tag.title',
  minPlayers: 3,
  maxPlayers: 8,
  durationSec: 120,
  inputs: ['phone', 'gamepad'],
  engineVersion: ARENA_ENGINE_VERSION,
  flags: { enabled: true },
};
