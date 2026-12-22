import { describe, it, expect } from 'vitest';
import { SnowboardLogic } from '../logic';
import type { PlayerRef } from '@/shared/types';
import type { PlayerInput } from '@/core/contracts/types';

const p1: PlayerRef = { id: 'p1', name: 'A', avatar: '🦊' };
const p2: PlayerRef = { id: 'p2', name: 'B', avatar: '🐸' };

const rng = () => 0.5;
const DT = 1 / 60;

const jump = (): PlayerInput => ({ kind: 'button', payload: {} });

describe('SnowboardLogic', () => {
  it('спуск автоматический', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 100 });
    const before = logic.getBroadcast().rider!.distance;
    logic.tick(DT);
    expect(logic.getBroadcast().rider!.distance).toBeGreaterThan(before);
  });

  it('прыжок включает jumping и выключается после приземления', () => {
    const logic = new SnowboardLogic([p1, p2], rng);
    logic.onInput(p1.id, jump());
    expect(logic.getBroadcast().rider!.jumping).toBe(true);
    for (let i = 0; i < 60; i++) logic.tick(DT);
    expect(logic.getBroadcast().rider!.jumping).toBe(false);
  });

  it('препятствие сбивает без прыжка', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 20, obstacleCount: 1, descentSpeed: 5 });
    for (let i = 0; i < 60 * 5 && logic.getBroadcast().phase === 'riding'; i++) logic.tick(DT);
    expect(logic.getBroadcast().rider!.crashed).toBe(true);
    expect(logic.getBroadcast().phase).toBe('rating');
  });

  it('авария включает slow-mo (движок B) и откладывает конец заезда', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 20, obstacleCount: 1, descentSpeed: 5 });
    for (let i = 0; i < 60 * 3 && !logic.getBroadcast().rider!.crashed; i++) logic.tick(DT);
    expect(logic.getBroadcast().rider!.crashed).toBe(true);
    expect(logic.getBroadcast().slowMoActive).toBe(true);
    // сразу после аварии фаза ещё «riding» — рэгдолл-момент тянется в slow-mo
    expect(logic.getBroadcast().phase).toBe('riding');
    for (let i = 0; i < 60 * 4 && logic.getBroadcast().phase === 'riding'; i++) logic.tick(DT);
    expect(logic.getBroadcast().phase).toBe('rating');
    expect(logic.getBroadcast().slowMoActive).toBe(false);
  });

  it('прыжок через препятствие даёт очки', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 20, obstacleCount: 1, descentSpeed: 5 });
    // препятствие ~11.5; прыгаем на ~11
    for (let i = 0; i < 132; i++) logic.tick(DT);
    logic.onInput(p1.id, jump());
    for (let i = 0; i < 120; i++) logic.tick(DT);
    expect(logic.getScores()[p1.id]).toBeGreaterThanOrEqual(2);
  });

  it('оценка зрителей даёт бонус райдеру', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 10, obstacleCount: 0, descentSpeed: 5 });
    // доезжаем до конца (10) без препятствий → rating
    for (let i = 0; i < 60 * 4 && logic.getBroadcast().phase === 'riding'; i++) logic.tick(DT);
    expect(logic.getBroadcast().phase).toBe('rating');
    const before = logic.getScores()[p1.id];
    logic.onInput(p2.id, { kind: 'select', payload: { index: 5 } });
    expect(logic.getScores()[p1.id]).toBe(before + 5);
  });

  it('ротация райдера и завершение', () => {
    const logic = new SnowboardLogic([p1, p2], rng, { slopeLength: 5, obstacleCount: 0, descentSpeed: 5 });
    expect(logic.riderId).toBe('p1');
    // раунд 1: p1 доезжает, p2 оценивает
    for (let i = 0; i < 60 * 3 && logic.getBroadcast().phase === 'riding'; i++) logic.tick(DT);
    logic.onInput(p2.id, { kind: 'select', payload: { index: 3 } });
    expect(logic.riderId).toBe('p2');
    expect(logic.getBroadcast().round).toBe(2);
    // раунд 2: p2 доезжает, p1 оценивает
    for (let i = 0; i < 60 * 3 && logic.getBroadcast().phase === 'riding'; i++) logic.tick(DT);
    logic.onInput(p1.id, { kind: 'select', payload: { index: 3 } });
    expect(logic.finished).toBe(true);
  });
});
