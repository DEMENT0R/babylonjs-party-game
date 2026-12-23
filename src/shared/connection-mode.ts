/** Способ подключения телефонов к хосту (§3.3). */

export type ConnectionMode = 'lan' | 'internet';

/** Режим хоста по умолчанию: в dev (локальный запуск на хосте) — одна Wi‑Fi, на Pages — интернет. */
export const HOST_DEFAULT_MODE: ConnectionMode = import.meta.env.DEV ? 'lan' : 'internet';

/** Режим телефона, если в ссылке нет параметра (старый QR): как раньше — со STUN. */
export const PHONE_DEFAULT_MODE: ConnectionMode = 'internet';

export function parseMode(raw: string | null | undefined, fallback: ConnectionMode): ConnectionMode {
  return raw === 'lan' || raw === 'internet' ? raw : fallback;
}
