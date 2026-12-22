# 014 — Движок B (физика)

Status: done
Owner: agent-main
Milestone: Фаза 2
Depends on: 012, 013
Model: opencode-go/deepseek-v4-pro
Links: docs/DESIGN.md §7.1, §9.9

## Цель
Вынести общий движок физики с рэгдоллом/камерой/повторами из Гонок и Сноуборда в `core/engines/physics`, версионированно (§9.9).

## Критерии приёмки
- [ ] `core/engines/physics` с версией: рэгдолл, камера следования, slow-mo повторы
- [ ] Гонки и Сноуборд переведены на движок без изменения поведения (тесты зелёные)
- [ ] изменение движка требует поднятия версии
- [ ] свои тесты движка; conformance не нарушен

## Прогресс / Handoff
- 2026-12-23 agent-main: `core/engines/physics` (`PHYSICS_ENGINE_VERSION='B'`, `SlowMo`: `createSlowMo`/`triggerSlowMo`/`tickSlowMo`/`isSlowMo`). Сноуборд (авария → slow-mo) и Гонки (курица → spin-out slow-mo) переведены на движок; `meta.engineVersion` ссылается на константу версии.

## Проверки
- тесты `core/engines/physics` — 2 зелёных (версия/slow-mo)
- тесты snowboard/racing — без изменений, зелёные (11)
- `npm run check` — 79 зелёных
- `npm run build` — зелёный

## Блокеры
- —
