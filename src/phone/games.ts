import type { DobivashkaBroadcast, DobivashkaPrivate } from '@/games/dobivashka/logic';
import type { SumatorioPrivate } from '@/games/sumatorio/logic';
import { escapeHtml } from '@/shared/dom';
import { t } from '@/core/i18n';

export type NameOf = (playerId: string) => string;

/**
 * Телефон рисует свой UI по broadcast/private-снимкам хоста.
 * Формы — часть контракта игры; телефон лишь отображает и шлёт ввод.
 */
export function renderGameUi(
  gameId: string,
  broadcast: unknown,
  privateState: unknown,
  nameOf: NameOf,
): string {
  switch (gameId) {
    case 'dobivashka':
      // Хост-авторитет: формы фиксированы контрактом игры.
      return renderDobivashka(broadcast as DobivashkaBroadcast, privateState as DobivashkaPrivate, nameOf);
    case 'sumatorio':
      return renderSumatorio(privateState as SumatorioPrivate);
    default:
      return `<p class="muted">${t('phone.waiting')}</p>`;
  }
}

function renderDobivashka(b: DobivashkaBroadcast, p: DobivashkaPrivate, nameOf: NameOf): string {
  switch (p.phase) {
    case 'answering':
      return renderAnswering(p);
    case 'reveal':
      return renderReveal(b);
    case 'voting':
      return renderVoting(b, p);
    case 'results':
      return renderRoundResults(b, nameOf);
  }
}

function renderAnswering(p: DobivashkaPrivate): string {
  if (p.hasAnswered) {
    return `<p>${t('game.dobivashka.yourAnswer', { text: escapeHtml(p.myAnswer ?? '') })}</p>
      <p class="muted">${t('game.dobivashka.answer.waiting')}</p>`;
  }
  return `<h2>${t('game.dobivashka.answer')}</h2>
    <p class="muted">${t('game.dobivashka.answer.hint')}</p>
    <input id="answer-input" type="text" maxlength="140" placeholder="${t('game.dobivashka.answer.placeholder')}" autocomplete="off" />
    <button class="btn full" data-act="submit-answer">${t('game.dobivashka.submit')}</button>`;
}

function renderReveal(b: DobivashkaBroadcast): string {
  const list = b.answers.map((a) => `<li>${escapeHtml(a)}</li>`).join('');
  return `<h2>${t('game.dobivashka.reveal')}</h2><ul class="answers-list">${list}</ul>
    <p class="muted">${t('phone.waiting')}</p>`;
}

function renderVoting(b: DobivashkaBroadcast, p: DobivashkaPrivate): string {
  const buttons = b.answers
    .map((a, i) => {
      const mine = i === p.myAnswerIndex;
      const selected = i === p.myVote;
      if (mine) {
        return `<button class="vote-btn" disabled>${escapeHtml(a)} <em>(твой)</em></button>`;
      }
      return `<button class="vote-btn${selected ? ' selected' : ''}" data-act="vote-answer" data-id="${i}">${escapeHtml(a)}</button>`;
    })
    .join('');
  return `<h2>${t('game.dobivashka.vote')}</h2><div class="vote-list">${buttons}</div>`;
}

function renderSumatorio(p: SumatorioPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (!p.alive) {
    return `<h2>${t('game.sumatorio.out')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  return `<p class="muted">${t('game.sumatorio.tilt')}</p>
    <div id="tilt-pad" class="tilt-pad"><div id="tilt-dot" class="tilt-dot"></div></div>
    <p class="muted">${t('game.sumatorio.score', { n: p.score })}</p>`;
}

function renderRoundResults(b: DobivashkaBroadcast, nameOf: NameOf): string {
  const rows = Object.entries(b.scores)
    .sort(([, a], [, c]) => c - a)
    .map(
      ([id, s]) =>
        `<li><span>${escapeHtml(nameOf(id))}</span><span class="spacer"></span><span class="score">${s}</span></li>`,
    )
    .join('');
  return `<h2>${t('host.lobby.results.title')}</h2><ul class="standings">${rows}</ul>
    <p class="muted">${t('phone.waiting')}</p>`;
}
