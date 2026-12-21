# 001 — Каркас проекта

Status: todo
Owner: unassigned
Milestone: Фаза 1 MVP
Depends on: —
Model: opencode-go/deepseek-v4.1-flash
Links: docs/DESIGN.md §4, §5, §6.6, §8.5

## Цель
Поднять проект Vite + TypeScript + Babylon.js, структуру каталогов из §8.5, i18n-слой, base-path для GitHub Pages, CI→Pages; сцена-заглушка + минимальное лобби (код + QR + join телефона по DataChannel через сигналинг-адаптер).

## Критерии приёмки
- [ ] `npm run dev` / `npm run build` работают; статический билд под base-path `/babylonjs-party-game/`
- [ ] структура каталогов `src/{core,shared,host,phone,games}` из §8.5
- [ ] Babylon-сцена-заглушка рендерится в host
- [ ] i18n-слой заведён (RU-контент)
- [ ] телефон подключается к хосту: QR + код комнаты → DataChannel → `hello` → host показывает игрока
- [ ] сигналинг за адаптером (PeerJS по умолчанию)
- [ ] CI: Actions собирает и деплоит в Pages
- [ ] экран «Что нового» в host: версия + человекочитаемый список изменений из `CHANGELOG.md` (§6.6)

## Прогресс / Handoff
- —

## Проверки
- `npm run build` — —
- смоук join (2 устройства) — —

## Блокеры
- —
