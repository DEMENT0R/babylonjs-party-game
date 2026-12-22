import type { MiniGame } from '@/core/contracts/MiniGame';
import type { GameContext } from '@/core/contracts/GameContext';
import type { PlayerInput } from '@/core/contracts/types';
import { DobivashkaLogic } from './logic';
import { schema } from './schema';
import { meta } from './meta';

let logic: DobivashkaLogic | null = null;
let ctx: GameContext | null = null;
let ended = false;

export const game: MiniGame = {
  meta,
  async setup(c: GameContext) {
    ctx = c;
    ended = false;
    logic = new DobivashkaLogic(c.players, c.random);
  },
  onPlayerJoin(player) {
    logic?.addPlayer(player);
  },
  onPlayerLeave(playerId) {
    logic?.removePlayer(playerId);
  },
  onInput(playerId, input) {
    logic?.onInput(playerId, input);
  },
  tick(dt) {
    logic?.tick(dt);
    if (logic?.finished && !ended && ctx) {
      ended = true;
      ctx.requestEnd(logic.getScores(), 'completed');
    }
  },
  getBroadcastState() {
    return logic?.getBroadcast() ?? null;
  },
  getPrivateState(playerId) {
    return logic?.getPrivate(playerId) ?? null;
  },
  end() {
    return { scores: logic?.getScores() ?? {}, reason: 'completed' as const };
  },
  dispose() {
    logic = null;
    ctx = null;
  },
};

export { schema };
export type { PlayerInput };
export default game;
