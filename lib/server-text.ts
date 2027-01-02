import type { Lang } from './locales';
import zhHant from './locale-text/zh-Hant.json';
import ja from './locale-text/ja.json';
import ko from './locale-text/ko.json';
import pt from './locale-text/pt.json';

const MAPS: Partial<Record<Lang, Record<string, string>>> = {
  'zh-Hant': zhHant,
  ja,
  ko,
  pt,
};

export function normalizeText(s: string): string {
  return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Server-side translator for long-form JSX pages (audit, whitepaper). */
export function translateText(lang: Lang, raw: string): string {
  if (lang === 'en' || lang === 'zh') return raw;
  const map = MAPS[lang];
  if (!map) return raw;
  const key = normalizeText(raw);
  if (!key) return raw;
  const hit = map[key];
  if (!hit) return raw;
  const lead = raw.match(/^\s*/)?.[0] ?? '';
  const tail = raw.match(/\s*$/)?.[0] ?? '';
  return `${lead}${hit}${tail}`;
}
