import type { GameMeta } from '@/core/contracts/types';
import { PHYSICS_ENGINE_VERSION } from '@/core/engines/physics';

export const meta: GameMeta = {
  id: 'snowboard-crash',
  titleKey: 'game.snowboard-crash.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 240,
  inputs: ['phone', 'gamepad'],
  engineVersion: PHYSICS_ENGINE_VERSION,
  flags: { enabled: true },
};
