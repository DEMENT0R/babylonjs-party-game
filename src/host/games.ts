import type { DobivashkaBroadcast } from '@/games/dobivashka/logic';
import type { PravdaBroadcast } from '@/games/pravda-ili-lazha/logic';
import type { KarakuliBroadcast } from '@/games/karakuli/logic';
import type { CharadesBroadcast } from '@/games/charades/logic';
import type { TriviaBroadcast } from '@/games/trivia/logic';
import type { JustOneBroadcast } from '@/games/just-one/logic';
import type { MostLikelyBroadcast } from '@/games/most-likely/logic';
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
    case 'trivia':
      return renderHostTrivia(broadcast as TriviaBroadcast, nameOf);
    case 'just-one':
      return renderHostJustOne(broadcast as JustOneBroadcast, nameOf);
    case 'most-likely':
      return renderHostMostLikely(broadcast as MostLikelyBroadcast, nameOf);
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

function renderHostTrivia(b: TriviaBroadcast, nameOf: HostNameOf): string {
  if (b.phase === 'finished') {
    return standingsHtml(b.scores, nameOf);
  }
  const revealed = b.phase === 'reveal';
  const list = b.options
    .map((o, i) => {
      const isCorrect = revealed && i === b.correctIndex;
      return `<li class="${isCorrect ? 'real' : ''}"><span>${i + 1}.</span> ${escapeHtml(o)}${isCorrect ? ' ✓' : ''}</li>`;
    })
    .join('');
  const who = revealed && b.correctAnswerers.length ? `<p class="muted">${b.correctAnswerers.map((id) => escapeHtml(nameOf(id))).join(', ')}</p>` : '';
  return `<p class="game-prompt">${escapeHtml(b.question)}</p>
    <ul class="answers-list">${list}</ul>
    ${who}
    ${revealed ? standingsHtml(b.scores, nameOf) : ''}`;
}

function renderHostJustOne(b: JustOneBroadcast, nameOf: HostNameOf): string {
  if (b.phase === 'finished') {
    return standingsHtml(b.scores, nameOf);
  }
  if (b.phase === 'clue') {
    return `<p class="game-prompt">${escapeHtml(nameOf(b.guesserId ?? ''))} ${t('game.just-one.guessing')}</p>`;
  }
  if (b.phase === 'guess') {
    return `<p class="game-prompt">${b.clues.map((c) => escapeHtml(c)).join(' · ')}</p>`;
  }
  const result = b.correct ? t('game.just-one.correct') : t('game.just-one.wrong');
  return `<p class="game-prompt">${result}: ${escapeHtml(b.word ?? '')}</p>${standingsHtml(b.scores, nameOf)}`;
}

function renderHostMostLikely(b: MostLikelyBroadcast, nameOf: HostNameOf): string {
  if (b.phase === 'finished') {
    return standingsHtml(b.scores, nameOf);
  }
  if (b.phase === 'voting') {
    return `<p class="game-prompt">${escapeHtml(b.prompt)}</p>`;
  }
  const winners = b.winners.map((id) => escapeHtml(nameOf(id))).join(', ');
  const counts = b.playerIds
    .map(
      (id) =>
        `<li><span>${escapeHtml(nameOf(id))}</span><span class="spacer"></span><span class="score">${b.voteCounts[id] ?? 0}</span></li>`,
    )
    .join('');
  return `<p class="game-prompt">${escapeHtml(b.prompt)}</p>
    <p class="muted">${t('game.most-likely.winner')}: ${winners}</p>
    <ul class="standings">${counts}</ul>
    ${standingsHtml(b.scores, nameOf)}`;
}
