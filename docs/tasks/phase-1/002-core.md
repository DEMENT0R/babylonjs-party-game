# 002 — Ядро и контракт

Status: done
Owner: agent-main
Milestone: Фаза 1 MVP
Depends on: 001
Model: opencode-go/deepseek-v4-pro
Links: docs/DESIGN.md §5.3, §8

## Цель
Контракт `MiniGame`, песочница `GameContext`, стейт-машина lifecycle, транспорт с маршрутизацией и валидацией по `gameId`, детерминированное ядро с фикс. шагом; conformance-харнесс + тесты.

## Критерии приёмки
- [ ] типы `MiniGame`, `GameContext`, `PlayerInput`, `PlayerRef`, `GameMeta` из §8.2/§8.3
- [ ] lifecycle `lobby → loading → running → results → lobby`
- [ ] транспорт: 2 канала (надёжный/ненадёжный), валидация payload по `gameId`, ввод только в активную игру
- [ ] реестр игр с lazy `import()` + флаги `enabled/beta`
- [ ] conformance-тест проходит для каждой зарегистрированной игры (мок `GameContext`)
- [ ] ESLint-границы `import/no-restricted-paths`

## Прогресс / Handoff
- 2026-12-23 agent-main: контракт `MiniGame`/`GameContext`, стейт-машина `Session` (lobby→loading→running→results→lobby), фикс. шаг + снапшоты, `Router` с валидацией по `gameId`, реестр с lazy `import()`, conformance-харнесс и границы `import/no-restricted-paths`.

## Проверки
- `check:boundaries` — зелёный (eslint src)
- `check:contract` — зелёный (conformance)
- тесты router/session — 13 зелёных
- `npm run typecheck` — зелёный

## Блокеры
- —
