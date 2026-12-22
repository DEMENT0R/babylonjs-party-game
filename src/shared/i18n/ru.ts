/** RU-контент. Ключи — плоские строки, параметры — `{name}`. */
export const ru: Record<string, string> = {
  // Общее
  'app.name': 'Party Game',
  'app.version': 'версия {version}',
  'common.back': 'Назад',
  'common.close': 'Закрыть',
  'common.cancel': 'Отмена',
  'common.ok': 'OK',
  'common.yes': 'Да',
  'common.no': 'Нет',

  // Хост — комната
  'host.title': 'Party Game — Хост',
  'host.room.title': 'Комната',
  'host.room.scan': 'Отсканируй QR или зайди по коду',
  'host.players.title': 'Игроки ({count})',
  'host.waiting': 'Ждём игроков…',
  'host.changelog': 'Что нового',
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
  'host.lobby.noEligible': 'Нет доступных игр',
  'host.lobby.director.you': 'Ты — ведущий',
  'host.lobby.director.skip': 'Пропустить голосование',
  'host.lobby.director.force': 'Выбрать игру',
  'host.lobby.director.kick': 'Выгнать',
  'host.lobby.director.countdown': 'Старт',
  'host.lobby.tiebreak': 'Ничья — рулетка!',

  // Телефон
  'phone.title': 'Party Game',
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
  'changelog.unreleased': 'Не выпущено',

  // Игры
  'game.dobivashka.title': 'Добивашка',
  'game.dobivashka.prompt': 'Подсказка',
  'game.sumatorio.title': 'Суматорио',
  'game.sumatorio.round': 'Раунд {n}',
  'game.sumatorio.eliminated': 'Выбыл: {name}',

  // Ошибки
  'error.badProtocol': 'Несовместимая версия протокола',
  'error.invalidMessage': 'Некорректное сообщение',
  'error.wrongGame': 'Ввод для неактивной игры',
  'error.roomNotFound': 'Комната не найдена',
  'error.roomFull': 'Комната заполнена',
  'error.connectionClosed': 'Соединение закрыто',
} as const;
