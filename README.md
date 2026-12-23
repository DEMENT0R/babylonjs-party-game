# Движ

Движ — мини-игры для компании у телевизора: телефоны — контроллеры, ТВ — экран (Babylon.js, GitHub Pages).

## Запуск

```bash
npm install
npm run dev    # dev-сервер: http://localhost:5173 (слушает и локальную сеть)
```

Два входа:

- `http://localhost:5173/` — хост (ТВ/ПК)
- `http://localhost:5173/play.html` — телефон-контроллер

Связка «хост ↔ телефон» работает через WebRTC + PeerJS (сигналинг — облако `0.peerjs.com`, нужен интернет). QR на хосте ведёт на LAN-IP машины, поэтому телефоны в той же Wi-Fi-сети подключаются напрямую (данные идут peer-to-peer); две вкладки на одном ПК тоже работают. Если IP в QR не подходит (несколько сетевых адаптеров), открой хост по нужному адресу из вывода Vite — тогда QR будет вести ровно на него. Продакшн-деплой — GitHub Pages (см. `.github/workflows/deploy.yml`, base-path `/babylonjs-party-game/`).

Остальные команды: `npm run build` (билд), `npm run preview` (просмотр билда), `npm run check` / `npm run typecheck` / `npm run test` (проверки).

Дизайн и архитектура: [docs/DESIGN.md](docs/DESIGN.md).

Правила внесения правок: [CONTRIBUTING.md](CONTRIBUTING.md).

Трекер работ: [docs/tasks/README.md](docs/tasks/README.md).

История изменений: [CHANGELOG.md](CHANGELOG.md).

