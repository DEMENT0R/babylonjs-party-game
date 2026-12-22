import type { DobivashkaBroadcast, DobivashkaPrivate } from '@/games/dobivashka/logic';
import type { SumatorioPrivate } from '@/games/sumatorio/logic';
import type { PravdaBroadcast, PravdaPrivate } from '@/games/pravda-ili-lazha/logic';
import type { KarakuliBroadcast, KarakuliPrivate } from '@/games/karakuli/logic';
import type { ZombieBroadcast, ZombiePrivate } from '@/games/zombie-tag/logic';
import type { FootballPrivate } from '@/games/football-chaos/logic';
import type { RacingPrivate } from '@/games/racing-chaos/logic';
import type { SnowboardPrivate } from '@/games/snowboard-crash/logic';
import type { CharadesPrivate } from '@/games/charades/logic';
import type { HotBombPrivate } from '@/games/hot-bomb/logic';
import type { TowerPrivate } from '@/games/tower/logic';
import type { BridgeBroadcast, BridgePrivate } from '@/games/bridge-disaster/logic';
import type { KeepyPrivate } from '@/games/keepy-uppy/logic';
import type { TriviaBroadcast, TriviaPrivate } from '@/games/trivia/logic';
import type { JustOneBroadcast, JustOnePrivate } from '@/games/just-one/logic';
import type { MostLikelyBroadcast, MostLikelyPrivate } from '@/games/most-likely/logic';
import { renderStrokesSvg } from '@/shared/svg';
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
    case 'pravda-ili-lazha':
      return renderPravda(broadcast as PravdaBroadcast, privateState as PravdaPrivate, nameOf);
    case 'karakuli':
      return renderKarakuli(broadcast as KarakuliBroadcast, privateState as KarakuliPrivate, nameOf);
    case 'zombie-tag':
      return renderZombie(broadcast as ZombieBroadcast, privateState as ZombiePrivate);
    case 'football-chaos':
      return renderFootball(privateState as FootballPrivate);
    case 'racing-chaos':
      return renderRacing(privateState as RacingPrivate);
    case 'snowboard-crash':
      return renderSnowboard(privateState as SnowboardPrivate);
    case 'charades':
      return renderCharades(privateState as CharadesPrivate);
    case 'hot-bomb':
      return renderHotBomb(privateState as HotBombPrivate);
    case 'tower':
      return renderTower(privateState as TowerPrivate);
    case 'bridge-disaster':
      return renderBridge(broadcast as BridgeBroadcast, privateState as BridgePrivate);
    case 'keepy-uppy':
      return renderKeepy(privateState as KeepyPrivate);
    case 'trivia':
      return renderTrivia(broadcast as TriviaBroadcast, privateState as TriviaPrivate, nameOf);
    case 'just-one':
      return renderJustOne(broadcast as JustOneBroadcast, privateState as JustOnePrivate, nameOf);
    case 'most-likely':
      return renderMostLikely(broadcast as MostLikelyBroadcast, privateState as MostLikelyPrivate, nameOf);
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

function standingsRows(scores: Record<string, number>, nameOf: NameOf): string {
  return Object.entries(scores)
    .sort(([, a], [, c]) => c - a)
    .map(
      ([id, s]) =>
        `<li><span>${escapeHtml(nameOf(id))}</span><span class="spacer"></span><span class="score">${s}</span></li>`,
    )
    .join('');
}

function renderPravda(b: PravdaBroadcast, p: PravdaPrivate, nameOf: NameOf): string {
  switch (p.phase) {
    case 'answering':
      if (p.hasAnswered) {
        return `<p>${t('game.pravda-ili-lazha.yourFake', { text: escapeHtml(p.myFake ?? '') })}</p>
          <p class="muted">${t('game.pravda-ili-lazha.fakeWaiting')}</p>`;
      }
      return `<p class="muted">${t('game.pravda-ili-lazha.writeFake')}</p>
        <p class="muted">${t('game.pravda-ili-lazha.fakeHint')}</p>
        <input id="answer-input" type="text" maxlength="140" placeholder="${t('game.pravda-ili-lazha.fakePlaceholder')}" autocomplete="off" />
        <button class="btn full" data-act="submit-answer">${t('game.dobivashka.submit')}</button>`;
    case 'guessing': {
      const buttons = b.options
        .map((o, i) => {
          if (i === p.myFakeIndex) {
            return `<button class="vote-btn" disabled>${escapeHtml(o)} <em>(твой)</em></button>`;
          }
          const selected = i === p.myChoice;
          return `<button class="vote-btn${selected ? ' selected' : ''}" data-act="vote-answer" data-id="${i}">${escapeHtml(o)}</button>`;
        })
        .join('');
      return `<h2>${t('game.pravda-ili-lazha.pick')}</h2><div class="vote-list">${buttons}</div>`;
    }
    case 'reveal':
    case 'results': {
      const correct = p.myChoice !== null && p.myChoice === b.correctIndex;
      const status = p.hasChosen
        ? correct
          ? t('game.pravda-ili-lazha.correct', { n: p.myGain })
          : t('game.pravda-ili-lazha.wrong')
        : t('phone.waiting');
      const deceived = p.deceivedByMine > 0 ? `<p class="muted">${t('game.pravda-ili-lazha.deceived', { n: p.deceivedByMine })}</p>` : '';
      return `<h2>${t('game.pravda-ili-lazha.reveal')}</h2>
        <p><strong>${escapeHtml(b.answer ?? '')}</strong></p>
        <p>${status}</p>${deceived}
        <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
    }
  }
}

function renderKarakuli(b: KarakuliBroadcast, p: KarakuliPrivate, nameOf: NameOf): string {
  if (p.isArtist) {
    if (p.phase === 'drawing') {
      return `<p>${t('game.karakuli.word', { word: escapeHtml(p.word ?? '') })}</p>
        <p class="muted">${t('game.karakuli.drawHint')}</p>
        <div class="draw-board"><svg id="draw-pad" viewBox="0 0 1 1">${renderStrokesSvg(b.strokes)}</svg></div>
        <button class="btn secondary" data-act="clear">${t('game.karakuli.clear')}</button>`;
    }
    return `<h2>${t('game.karakuli.reveal', { word: escapeHtml(b.word ?? '') })}</h2>
      <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
  }
  if (p.phase === 'drawing') {
    if (p.hasGuessedCorrectly) {
      return `<p>${t('game.karakuli.youGuessed')}</p><p class="muted">${t('phone.waiting')}</p>`;
    }
    return `<div class="draw-board"><svg viewBox="0 0 1 1">${renderStrokesSvg(b.strokes)}</svg></div>
      <input id="guess-input" type="text" maxlength="60" placeholder="${t('game.karakuli.guessPlaceholder')}" autocomplete="off" />
      <button class="btn full" data-act="submit-guess">${t('game.karakuli.sendGuess')}</button>`;
  }
  return `<h2>${t('game.karakuli.reveal', { word: escapeHtml(b.word ?? '') })}</h2>
    <p>${p.hasGuessedCorrectly ? t('game.karakuli.youGuessed') : ''}</p>
    <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
}

function renderZombie(b: ZombieBroadcast, p: ZombiePrivate): string {
  if (p.phase === 'finished') {
    const result = b.winner === 'zombies' ? t('game.zombie-tag.zombiesWin') : t('game.zombie-tag.humansWin');
    return `<h2>${result}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  const hint = p.role === 'zombie' ? t('game.zombie-tag.zombie') : t('game.zombie-tag.human');
  return `<p class="muted">${hint}</p>
    <div id="tilt-pad" class="tilt-pad"><div id="tilt-dot" class="tilt-dot"></div></div>
    <p class="muted">${t('game.zombie-tag.score', { n: p.score })}</p>`;
}

function renderFootball(p: FootballPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  return `<p class="muted">${t('game.football-chaos.hint')}</p>
    <div id="tilt-pad" class="tilt-pad"><div id="tilt-dot" class="tilt-dot"></div></div>
    <p class="muted">${t('game.football-chaos.score', { n: p.score })}</p>`;
}

function renderRacing(p: RacingPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  return `<p class="muted">${t('game.racing-chaos.hint')}</p>
    <button class="btn full" data-act="use-item">${t('game.racing-chaos.item')}</button>
    <p class="muted">${t('game.racing-chaos.lap', { n: p.lap + 1 })} · ${t('game.racing-chaos.score', { n: p.score })}</p>`;
}

function renderSnowboard(p: SnowboardPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.phase === 'rating') {
    if (p.isRider) return `<p class="muted">${t('game.snowboard-crash.waitingRating')}</p>`;
    if (p.myRating !== null) return `<p class="muted">${t('game.snowboard-crash.rated')}</p>`;
    const buttons = [1, 2, 3, 4, 5]
      .map((n) => `<button class="vote-btn" data-act="rate" data-id="${n}">${n}</button>`)
      .join('');
    return `<h2>${t('game.snowboard-crash.rate')}</h2><div class="vote-list">${buttons}</div>`;
  }
  if (p.isRider) {
    return `<p class="muted">${t('game.snowboard-crash.steer')}</p>
      <div id="tilt-pad" class="tilt-pad"><div id="tilt-dot" class="tilt-dot"></div></div>
      <button class="btn full" data-act="jump">${t('game.snowboard-crash.jump')}</button>`;
  }
  return `<p class="muted">${t('game.snowboard-crash.spectate')}</p>`;
}

function renderCharades(p: CharadesPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.isActor) {
    return `<p>${t('game.charades.word', { word: escapeHtml(p.word ?? '') })}</p>
      <button class="btn full" data-act="charades-guessed">${t('game.charades.guessed')}</button>
      <button class="btn secondary full" data-act="charades-skipped">${t('game.charades.skipped')}</button>`;
  }
  return `<p class="muted">${t('game.charades.watching')}</p>`;
}

function renderHotBomb(p: HotBombPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (!p.alive) return `<p class="muted">${t('game.hot-bomb.out')}</p>`;
  if (p.amIHolder) return `<button class="btn full" data-act="throw-bomb">${t('game.hot-bomb.throw')}</button>`;
  return `<p class="muted">${t('game.hot-bomb.waiting')}</p>`;
}

function renderTower(p: TowerPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.isMyTurn) return `<button class="btn full" data-act="tower-tap">${t('game.tower.tap')}</button>`;
  return `<p class="muted">${t('game.tower.waiting')}</p>`;
}

function renderBridge(b: BridgeBroadcast, p: BridgePrivate): string {
  if (p.phase === 'finished' || p.phase === 'testing') {
    const result = b.testResult === 'pass' ? t('game.bridge-disaster.pass') : t('game.bridge-disaster.fail');
    return `<h2>${result}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.phase === 'building') {
    if (p.isMyTurn) return `<button class="btn full" data-act="bridge-place">${t('game.bridge-disaster.place')}</button>`;
    return `<p class="muted">${t('game.bridge-disaster.waiting')}</p>`;
  }
  if (p.myBet) return `<p class="muted">${t('game.bridge-disaster.betted')}</p>`;
  return `<h2>${t('game.bridge-disaster.bet')}</h2>
    <button class="vote-btn" data-act="bridge-bet" data-id="0">${t('game.bridge-disaster.pass')}</button>
    <button class="vote-btn" data-act="bridge-bet" data-id="1">${t('game.bridge-disaster.fail')}</button>`;
}

function renderKeepy(p: KeepyPrivate): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  return `<p class="muted">${t('game.keepy-uppy.hint')}</p>
    <div id="tilt-pad" class="tilt-pad"><div id="tilt-dot" class="tilt-dot"></div></div>
    <p class="muted">${t('game.keepy-uppy.touches', { n: p.touches })}</p>`;
}

function renderTrivia(b: TriviaBroadcast, p: TriviaPrivate, nameOf: NameOf): string {
  if (p.phase === 'answering') {
    if (p.hasAnswered) return `<p class="muted">${t('phone.waiting')}</p>`;
    return `<p>${escapeHtml(b.question)}</p>
      <div class="vote-list">${b.options
        .map((o, i) => `<button class="vote-btn" data-act="trivia-answer" data-id="${i}">${escapeHtml(o)}</button>`)
        .join('')}</div>`;
  }
  const result = p.correct ? t('game.trivia.correct') : t('game.trivia.wrong');
  return `<h2>${result}</h2>
    <p>${escapeHtml(b.options[b.correctIndex ?? 0] ?? '')}</p>
    <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
}

function renderJustOne(b: JustOneBroadcast, p: JustOnePrivate, nameOf: NameOf): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.phase === 'clue') {
    if (p.isGuesser) return `<p class="muted">${t('game.just-one.guesserClue')}</p>`;
    if (p.hasSubmittedClue) return `<p class="muted">${t('phone.waiting')}</p>`;
    return `<p>${t('game.just-one.word', { word: escapeHtml(p.word ?? '') })}</p>
      <input id="answer-input" type="text" maxlength="40" placeholder="${t('game.just-one.cluePlaceholder')}" autocomplete="off" />
      <button class="btn full" data-act="submit-answer">${t('game.just-one.submitClue')}</button>`;
  }
  if (p.phase === 'guess') {
    if (!p.isGuesser) return `<p class="muted">${t('phone.waiting')}</p>`;
    return `<p>${b.clues.map((c) => escapeHtml(c)).join(' · ')}</p>
      <input id="guess-input" type="text" maxlength="40" placeholder="${t('game.just-one.guessPlaceholder')}" autocomplete="off" />
      <button class="btn full" data-act="submit-guess">${t('game.just-one.submitGuess')}</button>`;
  }
  const result = b.correct ? t('game.just-one.correct') : t('game.just-one.wrong');
  return `<h2>${result}</h2><p><strong>${escapeHtml(b.word ?? '')}</strong></p>
    <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
}

function renderMostLikely(b: MostLikelyBroadcast, p: MostLikelyPrivate, nameOf: NameOf): string {
  if (p.phase === 'finished') {
    return `<h2>${t('host.lobby.results.title')}</h2><p class="muted">${t('phone.waiting')}</p>`;
  }
  if (p.phase === 'voting') {
    if (p.hasVoted) return `<p class="muted">${t('phone.waiting')}</p>`;
    const buttons = b.playerIds
      .map((id, i) => `<button class="vote-btn" data-act="most-likely-vote" data-id="${i}">${escapeHtml(nameOf(id))}</button>`)
      .join('');
    return `<p>${escapeHtml(b.prompt)}</p><div class="vote-list">${buttons}</div>`;
  }
  const winners = b.winners.map((id) => escapeHtml(nameOf(id))).join(', ');
  return `<h2>${t('game.most-likely.winner')}</h2><p>${winners}</p>
    <ul class="standings">${standingsRows(b.scores, nameOf)}</ul>`;
}
