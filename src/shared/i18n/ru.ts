/** RU-контент. Ключи — плоские строки, параметры — `{name}`. */
export const ru: Record<string, string> = {
  // Общее
  'app.name': 'Движ',
  'app.version': 'версия {version}',
  'common.back': 'Назад',
  'common.close': 'Закрыть',
  'common.cancel': 'Отмена',
  'common.ok': 'OK',
  'common.yes': 'Да',
  'common.no': 'Нет',
  'game.exit': 'Выйти из игры',

  // Хост — комната
  'host.title': 'Движ — Хост',
  'host.room.title': 'Комната',
  'host.room.scan': 'Отсканируй QR или зайди по коду',
  'host.players.title': 'Игроки ({count})',
  'host.waiting': 'Ждём игроков…',
  'host.changelog': 'Что нового',
  'host.net.title': 'Как подключаются игроки',
  'host.net.lan': 'Одна Wi‑Fi сеть',
  'host.net.lan.hint': 'Все в одной Wi‑Fi (например, домашней). Данные идут напрямую — быстро и надёжно.',
  'host.net.internet': 'Через интернет',
  'host.net.internet.hint': 'Друзья не рядом или на мобильном интернете. Работает не всегда — у части операторов подключение может не установиться. Если не выходит, соберитесь в одной Wi‑Fi.',
  'host.net.qrNote': 'После переключения QR-код обновится — отсканируйте его заново.',
  'host.net.failed': 'Не удалось запустить комнату в этом режиме. Попробуй другой способ подключения или проверь интернет.',
  'host.changelog.title': 'Что нового',
  'host.noPlayers': 'Пока никого нет',

  // Хост — лобби (003)
  'host.lobby.vote.title': 'Голосуем за следующую игру',
  'host.lobby.vote.soon': 'Скоро:',
  'host.lobby.pick.forced': 'Игра выбрана ведущим',
  'host.lobby.starting': 'Старт через {n}…',
  'host.lobby.results.title': 'Результаты',
  'host.lobby.results.next': 'Следующая игра',
  'host.lobby.standings': 'Турнирная таблица',
  'host.lobby.needPlayers': 'Нужно минимум {n} игроков',
  'host.lobby.director.you': 'Ты — ведущий',
  'host.lobby.director.skip': 'Пропустить голосование',
  'host.lobby.director.force': 'Выбрать игру',
  'host.lobby.director.kick': 'Выгнать',
  'host.lobby.director.countdown': 'Старт',
  'host.lobby.tiebreak': 'Ничья — рулетка!',

  // Телефон
  'phone.title': 'Движ',
  'phone.join.title': 'Вход в игру',
  'phone.join.name': 'Твоё имя',
  'phone.join.avatar': 'Аватар',
  'phone.join.button': 'Присоединиться',
  'phone.connecting': 'Подключаемся…',
  'phone.connected': 'Подключено!',
  'phone.waiting': 'Следи за экраном',
  'phone.spectator': 'Ты — зритель до следующего выбора',
  'phone.vote.title': 'Выбери игру',
  'phone.vote.abstain': 'Воздержаться',
  'phone.vote.cast': 'Голос за: {title}',
  'phone.answer.prompt': 'Твой ответ',
  'phone.answer.submit': 'Отправить',
  'phone.answer.waiting': 'Ждём остальных…',
  'phone.answer.vote': 'Голосуй за лучший ответ',
  'phone.director.badge': 'Пульт ведущего',

  // Changelog
  'changelog.empty': 'Изменений пока нет',
  'changelog.added': 'Добавлено',
  'changelog.changed': 'Изменено',
  'changelog.fixed': 'Исправлено',
  'changelog.removed': 'Удалено',

  // Игры
  'game.dobivashka.title': 'Добивашка',
  'game.dobivashka.prompt': 'Подсказка',
  'game.dobivashka.answer': 'Твой ответ',
  'game.dobivashka.answer.hint': 'Ответь на вопрос с экрана',
  'game.dobivashka.answer.placeholder': 'Смешной ответ…',
  'game.dobivashka.answer.waiting': 'Ждём остальных…',
  'game.dobivashka.vote': 'Голосуй за лучший ответ',
  'game.dobivashka.reveal': 'Ответы',
  'game.dobivashka.submit': 'Отправить',
  'game.dobivashka.yourAnswer': 'Твой ответ: {text}',
  'game.sumatorio.title': 'Суматорио',
  'game.sumatorio.round': 'Раунд {n}',
  'game.sumatorio.eliminated': 'Выбыл: {name}',
  'game.sumatorio.tilt': 'Наклоняй, чтобы толкать',
  'game.sumatorio.out': 'Ты выбыл',
  'game.sumatorio.score': 'Очки: {n}',

  // Правда-или-лажа
  'game.pravda-ili-lazha.title': 'Правда-или-лажа',
  'game.pravda-ili-lazha.writeFake': 'Придумай правдоподобный ответ',
  'game.pravda-ili-lazha.fakeHint': 'Заполни пропуск так, чтобы все поверили',
  'game.pravda-ili-lazha.fakePlaceholder': 'Правдоподобная лажа…',
  'game.pravda-ili-lazha.fakeWaiting': 'Ждём остальных…',
  'game.pravda-ili-lazha.pick': 'Где настоящий ответ?',
  'game.pravda-ili-lazha.reveal': 'Настоящий ответ',
  'game.pravda-ili-lazha.correct': 'Верно! +{n}',
  'game.pravda-ili-lazha.wrong': 'Мимо',
  'game.pravda-ili-lazha.deceived': 'Твой фейк обманул: {n}',
  'game.pravda-ili-lazha.yourFake': 'Твой фейк: {text}',

  // Каракули
  'game.karakuli.title': 'Каракули',
  'game.karakuli.word': 'Твоё слово: {word}',
  'game.karakuli.drawHint': 'Рисуй, остальные угадывают',
  'game.karakuli.clear': 'Стереть',
  'game.karakuli.guess': 'Что это?',
  'game.karakuli.guessPlaceholder': 'Догадка…',
  'game.karakuli.sendGuess': 'Отправить',
  'game.karakuli.watching': 'Смотри на экран и угадывай',
  'game.karakuli.reveal': 'Это было: {word}',
  'game.karakuli.youGuessed': 'Угадал!',

  // Финал
  'host.finale.title': 'Финал',
  'host.finale.podium': 'Подиум',
  'host.finale.finish': 'Завершить сессию',
  'host.finale.rematch': 'Реванш',
  'phone.finale.title': 'Финал',
  'phone.finale.yourPlace': 'Твоё место: {n}',
  'phone.finale.rematch': 'Реванш',

  // Зомби-пятнашки
  'game.zombie-tag.title': 'Зомби-пятнашки',
  'game.zombie-tag.zombie': 'Ты зомби — заражай!',
  'game.zombie-tag.human': 'Ты человек — беги!',
  'game.zombie-tag.score': 'Очки: {n}',
  'game.zombie-tag.humansWin': 'Люди победили!',
  'game.zombie-tag.zombiesWin': 'Зомби победили!',

  // Футбол-хаос
  'game.football-chaos.title': 'Футбол-хаос',
  'game.football-chaos.hint': 'Толкай мяч в ворота!',
  'game.football-chaos.score': 'Голы: {n}',

  // Гонки-хаос
  'game.racing-chaos.title': 'Гонки-хаос',
  'game.racing-chaos.hint': 'Машина едет сама — жми предмет!',
  'game.racing-chaos.item': 'Предмет',
  'game.racing-chaos.lap': 'Круг {n}',
  'game.racing-chaos.score': 'Очки: {n}',

  // Сноуборд-краш
  'game.snowboard-crash.title': 'Сноуборд-краш',
  'game.snowboard-crash.steer': 'Наклоняй, чтобы рулить',
  'game.snowboard-crash.jump': 'Прыжок',
  'game.snowboard-crash.rate': 'Оцени заезд',
  'game.snowboard-crash.rated': 'Оценка принята',
  'game.snowboard-crash.spectate': 'Смотри заезд',
  'game.snowboard-crash.waitingRating': 'Ждём оценки зрителей…',

  // Шарады
  'game.charades.title': 'Шарады',
  'game.charades.word': 'Твоё слово: {word}',
  'game.charades.guessed': 'Угадали',
  'game.charades.skipped': 'Пропустить',
  'game.charades.watching': 'Смотри и угадывай вживую',
  'game.charades.acting': 'показывает слово…',
  'game.charades.guessedCount': 'Отгадано: {n}',

  // Горячая бомба
  'game.hot-bomb.title': 'Горячая бомба',
  'game.hot-bomb.throw': 'Бросить бомбу',
  'game.hot-bomb.waiting': 'Бомба у другого…',
  'game.hot-bomb.out': 'Ты выбыл',

  // Башня
  'game.tower.title': 'Башня',
  'game.tower.tap': 'Поставить блок',
  'game.tower.waiting': 'Ход другого…',

  // Мост-катастрофа
  'game.bridge-disaster.title': 'Мост-катастрофа',
  'game.bridge-disaster.place': 'Добавить секцию',
  'game.bridge-disaster.waiting': 'Ход другого…',
  'game.bridge-disaster.bet': 'Доедет манекен?',
  'game.bridge-disaster.betted': 'Ставка принята',
  'game.bridge-disaster.pass': 'Доехал!',
  'game.bridge-disaster.fail': 'Упал!',

  // Кипи мяч
  'game.keepy-uppy.title': 'Кипи мяч',
  'game.keepy-uppy.hint': 'Держите мяч в воздухе!',
  'game.keepy-uppy.touches': 'Касаний: {n}',

  // Статистика
  'stats.title': 'Моя статистика',
  'stats.button': '📊 Статистика',
  'stats.gamesPlayed': 'Игр сыграно',
  'stats.winRate': 'Побед: {n}%',
  'stats.streak': 'Серия побед: {n}',
  'stats.bestStreak': 'Лучшая серия: {n}',
  'stats.bestScore': 'Лучший счёт: {n}',
  'stats.totalScore': 'Всего очков: {n}',
  'stats.byGame': 'По играм (игр · побед · лучший)',
  'stats.achievements': 'Достижения',
  'stats.back': 'Назад',
  'stats.empty': 'Пока нет сыгранных игр',
  'stats.ach.first-game': 'Первая игра',
  'stats.ach.first-win': 'Первый выигрыш',
  'stats.ach.streak-3': 'Серия из 3 побед',
  'stats.ach.streak-5': 'Серия из 5 побед',
  'stats.ach.century': '100 очков за игру',
  'stats.ach.all-rounder': 'Сыграл в 5 разных игр',

  // Тривия
  'game.trivia.title': 'Тривия',
  'game.trivia.correct': 'Верно!',
  'game.trivia.wrong': 'Мимо',

  // Одно слово
  'game.just-one.title': 'Одно слово',
  'game.just-one.word': 'Слово: {word}',
  'game.just-one.cluePlaceholder': 'Одна подсказка…',
  'game.just-one.submitClue': 'Отправить',
  'game.just-one.guessPlaceholder': 'Твоя догадка…',
  'game.just-one.submitGuess': 'Угадать',
  'game.just-one.correct': 'Угадал!',
  'game.just-one.wrong': 'Не угадал',
  'game.just-one.guesserClue': 'Закрой глаза — ты отгадываешь',
  'game.just-one.guessing': 'отгадывает…',

  // Кто из нас
  'game.most-likely.title': 'Кто из нас?',
  'game.most-likely.winner': 'Победитель',

  // Ошибки
  'error.badProtocol': 'Несовместимая версия протокола',
  'error.invalidMessage': 'Некорректное сообщение',
  'error.wrongGame': 'Ввод для неактивной игры',
  'error.roomNotFound': 'Комната не найдена',
  'error.roomFull': 'Комната заполнена',
  'error.connectionClosed': 'Соединение закрыто',
  'error.signaling': 'Нет связи с сервером подключения',
  'error.connectionFailed': 'Не удалось подключиться к комнате',
} as const;
