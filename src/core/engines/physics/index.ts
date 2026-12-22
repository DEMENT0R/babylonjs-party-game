/**
 * Движок B — физика с рэгдоллом/камерой/повторами (§7.1, §9.9).
 *
 * Общий модуль slow-motion/повторов для аварийных моментов (Сноуборд-краш,
 * Гонки-хаос). Меняется только с поднятием `PHYSICS_ENGINE_VERSION`.
 */
export const PHYSICS_ENGINE_VERSION = 'B' as const;

export interface SlowMo {
  remaining: number;
  duration: number;
  scale: number;
}

export function createSlowMo(scale = 0.3): SlowMo {
  return { remaining: 0, duration: 0, scale };
}

/** Запускает slow-motion окно на `duration` секунд. */
export function triggerSlowMo(s: SlowMo, duration: number): void {
  s.duration = duration;
  s.remaining = duration;
}

/**
 * Продвигает slow-motion; возвращает текущий масштаб времени (1.0 — обычная
 * скорость, `scale` — во время slow-motion). Детерминировано при фикс. `dt`.
 */
export function tickSlowMo(s: SlowMo, dt: number): number {
  if (s.remaining > 0) {
    s.remaining -= dt;
    if (s.remaining <= 0) s.remaining = 0;
  }
  return s.remaining > 0 ? s.scale : 1;
}

/** Активно ли slow-motion окно. */
export function isSlowMo(s: SlowMo): boolean {
  return s.remaining > 0;
}
