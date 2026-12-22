import type { Stroke } from './types';

const COLORS = ['#f28c38', '#4fd1c5', '#e5533c', '#8ac926', '#f9c74f', '#5a8dee', '#f472b6', '#a78bfa'];

/** SVG-полилинии рисунка в нормализованном квадрате 0..1 (для вставки в `<svg viewBox="0 0 1 1">`). */
export function renderStrokesSvg(strokes: Stroke[]): string {
  return strokes
    .map((s, i) => {
      const pts = s.points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />`;
    })
    .join('');
}
