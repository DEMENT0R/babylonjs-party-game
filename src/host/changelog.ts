import changelogRaw from '../../CHANGELOG.md?raw';
import { t } from '@/core/i18n';

export interface ChangelogSection {
  category: string;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  date?: string;
  sections: ChangelogSection[];
}

const CATEGORY_KEYS: Record<string, string> = {
  Добавлено: 'changelog.added',
  Изменено: 'changelog.changed',
  Исправлено: 'changelog.fixed',
  Удалено: 'changelog.removed',
};

/** Разбирает Keep a Changelog-файл в структурированный список (§6.6). */
export function parseChangelog(raw: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;
  let section: ChangelogSection | null = null;

  for (const line of raw.split(/\r?\n/)) {
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      const [version, date] = splitVersion(h2[1]);
      current = { version, date, sections: [] };
      entries.push(current);
      section = null;
      continue;
    }
    const h3 = /^###\s+(.+)$/.exec(line);
    if (h3 && current) {
      section = { category: h3[1], items: [] };
      current.sections.push(section);
      continue;
    }
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    if (bullet && section) {
      section.items.push(bullet[1]);
    }
  }
  return entries;
}

function splitVersion(header: string): [string, string | undefined] {
  const m = /^\[([^\]]+)\](?:\s*-\s*(\S+))?$/.exec(header);
  if (m) return [m[1], m[2]];
  return [header, undefined];
}

const SEEN_KEY = 'bpg.seenVersion';

export function isNewVersion(version: string): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== version;
  } catch {
    return true;
  }
}

export function markVersionSeen(version: string): void {
  try {
    localStorage.setItem(SEEN_KEY, version);
  } catch {
    /* приватный режим — игнорируем */
  }
}

export function changelogEntries(): ChangelogEntry[] {
  // `[Unreleased]` — служебная секция Keep a Changelog; игроку показываем только релизы.
  return parseChangelog(changelogRaw).filter((entry) => entry.version.toLowerCase() !== 'unreleased');
}

/** Рендерит модальный диалог «Что нового». Возвращает закрывающую функцию. */
export function openChangelogDialog(root: HTMLElement, version: string): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'changelog-overlay';

  const dialog = document.createElement('div');
  dialog.className = 'changelog-dialog';
  overlay.appendChild(dialog);

  const header = document.createElement('h2');
  header.textContent = t('host.changelog.title');
  dialog.appendChild(header);

  const entries = changelogEntries();
  if (entries.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = t('changelog.empty');
    dialog.appendChild(empty);
  }
  for (const entry of entries) {
    dialog.appendChild(renderEntry(entry));
  }

  const close = document.createElement('button');
  close.className = 'btn';
  close.textContent = t('common.close');
  close.addEventListener('click', onClose);
  dialog.appendChild(close);

  root.appendChild(overlay);
  markVersionSeen(version);

  function onClose() {
    overlay.remove();
  }
  return onClose;
}

function renderEntry(entry: ChangelogEntry): HTMLElement {
  const block = document.createElement('section');
  block.className = 'changelog-entry';

  const title = document.createElement('h3');
  title.textContent = `v${entry.version}${entry.date ? ` — ${entry.date}` : ''}`;
  block.appendChild(title);

  for (const section of entry.sections) {
    const h4 = document.createElement('h4');
    h4.textContent = t(CATEGORY_KEYS[section.category] ?? section.category);
    block.appendChild(h4);

    const ul = document.createElement('ul');
    for (const item of section.items) {
      const li = document.createElement('li');
      li.textContent = item;
      ul.appendChild(li);
    }
    block.appendChild(ul);
  }
  return block;
}
