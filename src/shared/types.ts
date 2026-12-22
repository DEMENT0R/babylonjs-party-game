/** Фундаментальные типы идентичности и очков — общие для core, games, host, phone. */

export type PlayerId = string;

export interface PlayerRef {
  id: PlayerId;
  name: string;
  avatar: string;
}

export type ScoreMap = Record<PlayerId, number>;

export type InputCapability = 'phone' | 'gamepad' | 'canvas';

/** Точка штриха рисунка (координаты в нормализованном диапазоне 0..1). */
export interface StrokePoint {
  x: number;
  y: number;
}

/** Штрих (полилиния) — единица canvas-ввода «Каракулей». */
export interface Stroke {
  points: StrokePoint[];
}
