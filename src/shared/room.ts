/** Коды комнат и связанные идентификаторы. */

// Без похожих символов: нет 0/O, 1/I/L.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_PREFIX = 'bpg-';

export function generateRoomCode(length = 4): string {
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

/** PeerJS-идентификатор хоста, выводимый из кода комнаты. */
export function roomPeerId(code: string): string {
  return `${ROOM_PREFIX}${code.toUpperCase()}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
