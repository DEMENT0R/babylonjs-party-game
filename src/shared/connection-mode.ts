/** Способ подключения телефонов к хосту (§3.3). */

export type ConnectionMode = 'lan' | 'internet';

/** Локальный адрес (loopback или частная сеть): страницу отдал сам хост, а не внешний хостинг. */
export function isLocalHostname(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]') return true;
  if (hostname.endsWith('.local')) return true;
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  return /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);
}

/**
 * Режим хоста по умолчанию: локальный запуск (dev или `npm run preview` на
 * localhost/LAN-IP) — своя Wi‑Fi и локальный сигналинг, внешний хостинг (Pages) — интернет.
 */
export const HOST_DEFAULT_MODE: ConnectionMode =
  import.meta.env.DEV || (typeof location !== 'undefined' && isLocalHostname(location.hostname))
    ? 'lan'
    : 'internet';

/** Режим телефона без `net` в ссылке (старый QR): локальный адрес → LAN, внешний → интернет. */
export const PHONE_DEFAULT_MODE: ConnectionMode =
  typeof location !== 'undefined' && isLocalHostname(location.hostname) ? 'lan' : 'internet';

export function parseMode(raw: string | null | undefined, fallback: ConnectionMode): ConnectionMode {
  return raw === 'lan' || raw === 'internet' ? raw : fallback;
}
