# 004 — «Добивашка»

Status: todo
Owner: unassigned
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
- —

## Проверки
- `check:contract` — —
- тесты `games/dobivashka` — —

## Блокеры
- —
