import { describe, it, expect } from 'vitest';
import { createSignaling } from '../create-signaling';
import { LocalSignaling } from '../local-signaling';
import { PeerJSSignaling } from '../peerjs';

describe('createSignaling', () => {
  it('lan — локальный сигналинг на хосте', () => {
    expect(createSignaling('lan')).toBeInstanceOf(LocalSignaling);
  });

  it('internet — PeerJS-облако', () => {
    expect(createSignaling('internet')).toBeInstanceOf(PeerJSSignaling);
  });
});
