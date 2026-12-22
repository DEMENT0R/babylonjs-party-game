# 001 — Каркас проекта

Status: done
Owner: agent-main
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
- 2026-12-23 agent-main: каркас готов — Vite+TS+Babylon, структура §8.5, i18n RU, base-path Pages, сигналинг PeerJS + 2 DataChannel-канала, сцена-заглушка, QR+код, экран «Что нового», CI→Pages.

## Проверки
- `npm run typecheck` — зелёный
- `npm run build` — зелёный (host 5.0 MB, play 4.0 kB)
- `npm run dev` smoke — index/play отвечают 200 под base-path `/babylonjs-party-game/`
- смоук join (2 устройства) — не прогнан: требует двух реальных WebRTC-пиров; end-to-end закрывается в 003

## Блокеры
- —
