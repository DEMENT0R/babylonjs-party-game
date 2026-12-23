import { describe, it, expect } from 'vitest';
import { parseMode } from '@/shared/connection-mode';
import { iceConfig } from '../transport/connection';

describe('connection-mode', () => {
  it('принимает валидные значения', () => {
    expect(parseMode('lan', 'internet')).toBe('lan');
    expect(parseMode('internet', 'lan')).toBe('internet');
  });

  it('падает на fallback при пустом/невалидном значении', () => {
    expect(parseMode(null, 'internet')).toBe('internet');
    expect(parseMode('garbage', 'lan')).toBe('lan');
    expect(parseMode(undefined, 'lan')).toBe('lan');
  });

  it('lan: без STUN/TURN (host-кандидаты)', () => {
    expect(iceConfig('lan')).toEqual({ iceServers: [] });
  });

  it('internet: включает STUN Google', () => {
    const cfg = iceConfig('internet');
    expect(cfg.iceServers?.some((s) => s.urls === 'stun:stun.l.google.com:19302')).toBe(true);
  });
});
