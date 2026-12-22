import type { DobivashkaBroadcast } from '@/games/dobivashka/logic';
import type { PravdaBroadcast } from '@/games/pravda-ili-lazha/logic';
import type { KarakuliBroadcast } from '@/games/karakuli/logic';
import type { CharadesBroadcast } from '@/games/charades/logic';
import { renderStrokesSvg } from '@/shared/svg';
import { escapeHtml } from '@/shared/dom';
import { t } from '@/core/i18n';

export type HostNameOf = (playerId: string) => string;

/**
 * ТВ-рендер broadcast-состояния текстовых игр (только чтение, без ввода).
 * 3D-игры рисуют свою Babylon-сцену; текстовые показывают контент здесь.
 */
export function renderHostGameUi(gameId: string, broadcast: unknown, nameOf: HostNameOf): string {
  switch (gameId) {
    case 'dobivashka':
      return renderHostDobivashka(broadcast as DobivashkaBroadcast, nameOf);
    case 'pravda-ili-lazha':
      return renderHostPravda(broadcast as PravdaBroadcast, nameOf);
    case 'karakuli':
      return renderHostKarakuli(broadcast as KarakuliBroadcast, nameOf);
    case 'charades':
      return renderHostCharades(broadcast as CharadesBroadcast, nameOf);
    default:
      return '';
  }
}

function promptBlock(prompt: string): string {
  return `<p class="game-prompt">${escapeHtml(prompt)}</p>`;
}

function standingsHtml(scores: Record<string, number>, nameOf: HostNameOf): string {
  const rows = Object.entries(scores)
    .sort(([, a], [, c]) => c - a)
    .map(
      ([id, s]) =>
        `<li><span>${escapeHtml(nameOf(id))}</span><span class="spacer"></span><span class="score">${s}</span></li>`,
    )
    .join('');
  return `<ul class="standings">${rows}</ul>`;
}

function renderHostDobivashka(b: DobivashkaBroadcast, nameOf: HostNameOf): string {
  switch (b.phase) {
    case 'answering':
      return promptBlock(b.prompt);
    case 'reveal':
    case 'voting': {
      const list = b.answers.map((a, i) => `<li><span>${i + 1}.</span> ${escapeHtml(a)}</li>`).join('');
      return `${promptBlock(b.prompt)}<ul class="answers-list">${list}</ul>`;
    }
    case 'results':
      return standingsHtml(b.scores, nameOf);
  }
}

function renderHostPravda(b: PravdaBroadcast, nameOf: HostNameOf): string {
  switch (b.phase) {
    case 'answering':
      return promptBlock(b.prompt);
    case 'guessing': {
      const list = b.options.map((o, i) => `<li><span>${i + 1}.</span> ${escapeHtml(o)}</li>`).join('');
      return `${promptBlock(b.prompt)}<ul class="answers-list">${list}</ul>`;
    }
    case 'reveal': {
      const list = b.options
        .map((o, i) => {
          const real = i === b.correctIndex;
          const count = b.choiceCounts[i] ?? 0;
          return `<li class="${real ? 'real' : ''}"><span>${i + 1}.</span> ${escapeHtml(o)} <em>${count}</em>${real ? ' ✓' : ''}</li>`;
        })
        .join('');
      return `${promptBlock(b.prompt)}<ul class="answers-list">${list}</ul>`;
    }
    case 'results':
      return standingsHtml(b.scores, nameOf);
  }
}

function renderHostKarakuli(b: KarakuliBroadcast, nameOf: HostNameOf): string {
  const board = `<div class="draw-board tv"><svg viewBox="0 0 1 1">${renderStrokesSvg(b.strokes)}</svg></div>`;
  if (b.phase === 'drawing') {
    const guesses = b.wrongGuesses.length
      ? `<p class="muted">${b.wrongGuesses.map((g) => escapeHtml(g)).join(' · ')}</p>`
      : '';
    return `${board}${guesses}`;
  }
  const who = b.correctGuessers.map((id) => escapeHtml(nameOf(id))).join(', ');
  return `${board}
    <p class="game-prompt">${t('game.karakuli.reveal', { word: escapeHtml(b.word ?? '') })}</p>
    ${who ? `<p class="muted">${who}</p>` : ''}
    ${standingsHtml(b.scores, nameOf)}`;
}

function renderHostCharades(b: CharadesBroadcast, nameOf: HostNameOf): string {
  if (b.phase === 'finished') {
    return standingsHtml(b.scores, nameOf);
  }
  return `<p class="game-prompt">${escapeHtml(nameOf(b.actorId ?? ''))} ${t('game.charades.acting')}</p>
    <p class="muted">${t('game.charades.guessedCount', { n: b.guessedCount })}</p>
    ${standingsHtml(b.scores, nameOf)}`;
}
