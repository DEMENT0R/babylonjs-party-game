import { isEnvelope } from '@/shared/protocol';
import type { PlayerId } from '@/shared/types';
import type { PlayerInput } from '../contracts/types';

export interface InputSink {
  onInput(playerId: PlayerId, input: PlayerInput): void;
}

export type PayloadParser = (payload: unknown) => PlayerInput;

/**
 * Маршрутизация и валидация ввода (§5.3): сообщение принимается активной игрой
 * только если `gameId` совпадает и payload проходит её схему; иначе — дроп.
 */
export class Router {
  private activeGameId: string | null = null;
  private parser: PayloadParser | null = null;
  private sink: InputSink | null = null;

  bind(gameId: string | null, parser: PayloadParser | null, sink: InputSink | null): void {
    this.activeGameId = gameId;
    this.parser = parser;
    this.sink = sink;
  }

  route(playerId: PlayerId, msg: unknown): boolean {
    if (!isEnvelope(msg)) return false;
    if (msg.kind !== 'game-input' && msg.kind !== 'game-stream') return false;
    if (this.activeGameId === null || this.parser === null || this.sink === null) return false;
    if (msg.gameId !== this.activeGameId) return false;
    let input: PlayerInput;
    try {
      input = this.parser(msg.payload);
    } catch {
      return false;
    }
    this.sink.onInput(playerId, input);
    return true;
  }
}
