/** Join-ссылка: подбор адреса, по которому телефоны достучатся до хоста. */

import lanHosts from 'virtual:lan-hosts';

const LOOPBACK_HOSTS: Record<string, true> = {
  localhost: true,
  '127.0.0.1': true,
  '::1': true,
  '[::1]': true,
};

/**
 * Origin для QR-кода.
 *
 * Если хост открыт по `localhost`/`127.0.0.1`, такой адрес недоступен телефонам
 * в той же сети — подставляем LAN-IP машины (в dev его отдаёт `virtual:lan-hosts`).
 * В остальных случаях (открыли по IP/имени, продакшн на Pages) `location.origin`
 * уже корректен.
 */
export function joinOrigin(): string {
  if (!(location.hostname in LOOPBACK_HOSTS)) return location.origin;
  for (const ip of lanHosts) {
    if (!ip) continue;
    return `${location.protocol}//${location.port ? `${ip}:${location.port}` : ip}`;
  }
  return location.origin;
}
