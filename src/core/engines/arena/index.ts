/**
 * Движок A — real-time арена (§7.1, §9.9).
 *
 * Общая физика «движение + контакт» для аренных игр (Суматорио, Зомби-пятнашки,
 * Футбол-хаос, Кипи мяч). Вынесен после того, как 3+ игр доказали одинаковую
 * потребность. Меняется только с поднятием `ARENA_ENGINE_VERSION`.
 */
export const ARENA_ENGINE_VERSION = 'A' as const;

export interface ArenaBody {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface ArenaInput {
  x: number;
  y: number;
}

export interface ArenaMovementConfig {
  accel: number;
  maxSpeed: number;
  friction: number;
}

/**
 * Интеграция движения: ускорение по вводу, трение, ограничение скорости,
 * смещение позиции. Детерминировано при фиксированном `dt`.
 */
export function stepMovement(
  bodies: ArenaBody[],
  getInput: (id: string) => ArenaInput,
  cfg: ArenaMovementConfig,
  dt: number,
): void {
  for (const b of bodies) {
    const input = getInput(b.id) ?? { x: 0, y: 0 };
    b.vx += input.x * cfg.accel * dt;
    b.vy += input.y * cfg.accel * dt;
    const damp = Math.max(0, 1 - cfg.friction * dt);
    b.vx *= damp;
    b.vy *= damp;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > cfg.maxSpeed) {
      b.vx = (b.vx / speed) * cfg.maxSpeed;
      b.vy = (b.vy / speed) * cfg.maxSpeed;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
}

/**
 * Разрешение столкновений кругов: расталкивание без перекрытия + импульс по
 * нормали. `onContact` вызывается для каждой касающейся пары.
 */
export function resolveCollisions(
  bodies: ArenaBody[],
  radius: number,
  onContact?: (aId: string, bId: string) => void,
): void {
  const min = radius * 2;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = min - dist;
      a.x -= nx * overlap / 2;
      a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2;
      b.y += ny * overlap / 2;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.5;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
      }
      onContact?.(a.id, b.id);
    }
  }
}
