# 004 — «Добивашка»

Status: done
Owner: agent-main
Milestone: Фаза 1 MVP
Depends on: 002
Model: opencode-go/deepseek-v4-pro
Links: docs/DESIGN.md §7.3

## Цель
Игра «Добивашка» end-to-end: текст + голосование + скрытая информация. Проверяет путь private/broadcast состояний.

## Критерии приёмки
- [ ] модуль `games/dobivashka` (`index.ts` + `schema.ts`) реализует `MiniGame`
- [ ] флоу: подсказка на ТВ → все пишут ответ на телефоне → пары ответов → голосование → очки
- [ ] private state — только свой ответ; broadcast — подсказки/голоса
- [ ] очки за победы в голосовании, 2–3 раунда
- [ ] conformance-тест + свои тесты логики раундов

## Прогресс / Handoff
- 2026-12-23 agent-main: `games/dobivashka` (index+schema+meta+logic). Флоу: подсказка на ТВ → ответы на телефоне (private) → перемешанные ответы (broadcast без авторов) → голосование → очки за голоса, 3 раунда. Телефонный UI добавлен; игра — отдельный чанк (lazy import).

## Проверки
- `check:contract` — зелёный (conformance покрывает dobivashka)
- тесты `games/dobivashka` — 6 зелёных (скрытая инфа/голосование/очки/раунды)
- `npm run check` — 30 зелёных
- `npm run build` — зелёный (dobivashka — отдельный чанк)

## Блокеры
- —
