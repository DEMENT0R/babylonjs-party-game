# 005 — «Суматорио»

Status: todo
Owner: unassigned
Milestone: Фаза 1 MVP
Depends on: 002
Model: opencode-go/deepseek-v4-pro
Links: docs/DESIGN.md §7.3

## Цель
Real-time арена: выталкивание с платформы, сжимающееся кольцо. Проверяет real-time ввод (tilt/стик + геймпад) и ненадёжный канал 30–60 Гц.

## Критерии приёмки
- [ ] модуль `games/sumatorio` (`index.ts` + `schema.ts`) реализует `MiniGame`
- [ ] ввод: tilt/стик на телефоне + геймпад на хосте
- [ ] физика выталкивания, сжимающееся кольцо
- [ ] раунды 60–90 с, очки за нокауты/последний выживший
- [ ] host-авторитетная симуляция, снапшоты 10–20 Гц
- [ ] conformance-тест + свои тесты

## Прогресс / Handoff
- —

## Проверки
- `check:contract` — —
- тесты `games/sumatorio` — —

## Блокеры
- —
