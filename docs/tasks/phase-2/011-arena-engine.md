# 011 — Движок A (arena)

Status: done
Owner: agent-main
Milestone: Фаза 2
Depends on: 009, 010
Model: opencode-go/deepseek-v4-pro
Links: docs/DESIGN.md §7.1, §9.9

## Цель
Вынести доказанно общий real-time движок арены (движение + контакт + физика) из Суматорио/Зомби/Футбола в `core/engines/arena`, версионированно (§9.9).

## Критерии приёмки
- [ ] `core/engines/arena` с версией (`engineVersion`); движение (accel/friction/maxSpeed), столкновения (расталкивание + импульс), отслеживание контакта
- [ ] Суматорио, Зомби, Футбол переведены на движок без изменения поведения (тесты зелёные)
- [ ] изменение движка требует поднятия версии
- [ ] conformance не нарушен; свои тесты движка

## Прогресс / Handoff
- 2026-12-23 agent-main: `core/engines/arena` (`ARENA_ENGINE_VERSION='A'`, `stepMovement`, `resolveCollisions` c `onContact`). Суматорио, Зомби, Футбол переведены на движок; `meta.engineVersion` теперь ссылается на константу версии (поднятие версии при изменении движка). Поведение не изменилось — тесты игр зелёные.

## Проверки
- тесты `core/engines/arena` — 3 зелёных (версия/движение/столкновение+контакт)
- тесты sumatorio/zombie/football — без изменений, зелёные (19)
- `npm run check` — 66 зелёных
- `npm run build` — зелёный

## Блокеры
- —
