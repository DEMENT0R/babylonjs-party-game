const fs = require('node:fs');
const path = require('node:path');

// Границы изоляции (§8.4). Игры — самодостаточные модули:
// им запрещён cross-game импорт и доступ к оболочке/сырому транспорту.
const gamesDir = path.resolve(__dirname, 'src/games');
const gameDirs = fs
  .readdirSync(gamesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const crossGameZones = gameDirs.map((id) => ({
  target: `./src/games/${id}`,
  from: gameDirs.filter((other) => other !== id).map((other) => `./src/games/${other}`),
}));

module.exports = {
  root: true,
  env: { browser: true, es2022: true, node: true },
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  plugins: ['@typescript-eslint', 'import'],
  extends: ['eslint:recommended'],
  settings: {
    'import/resolver': {
      typescript: { project: './tsconfig.json' },
    },
  },
  rules: {
    // tsc (noUnusedLocals/Parameters) — единый источник правды по неиспользуемым.
    'no-unused-vars': 'off',
    'no-undef': 'off',
    'import/no-restricted-paths': [
      'error',
      {
        zones: [
          // 1. Игра не импортирует другую игру.
          ...crossGameZones,
          // 2. Игра не видит оболочку и сырой транспорт/жизненный цикл (§8.3).
          {
            target: './src/games',
            from: ['./src/host', './src/phone', './src/core/transport', './src/core/lifecycle', './src/core/input'],
          },
        ],
      },
    ],
  },
  ignorePatterns: ['dist', 'node_modules', '*.config.ts', '*.config.js'],
};
