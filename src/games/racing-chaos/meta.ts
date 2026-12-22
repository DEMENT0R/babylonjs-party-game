import type { GameMeta } from '@/core/contracts/types';
import { PHYSICS_ENGINE_VERSION } from '@/core/engines/physics';

export const meta: GameMeta = {
  id: 'racing-chaos',
  titleKey: 'game.racing-chaos.title',
  minPlayers: 2,
  maxPlayers: 8,
  durationSec: 180,
  inputs: ['phone', 'gamepad'],
  engineVersion: PHYSICS_ENGINE_VERSION,
  flags: { enabled: true },
};
