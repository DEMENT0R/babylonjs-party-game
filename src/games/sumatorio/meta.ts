import type { GameMeta } from '@/core/contracts/types';
import { ARENA_ENGINE_VERSION } from '@/core/engines/arena';

export const meta: GameMeta = {
  id: 'sumatorio',
  titleKey: 'game.sumatorio.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 240,
  inputs: ['phone', 'gamepad'],
  engineVersion: ARENA_ENGINE_VERSION,
  flags: { enabled: true },
};
