import type { Lang } from './locales';
import zhHant from './locale-ui/zh-Hant.json';
import ja from './locale-ui/ja.json';
import ko from './locale-ui/ko.json';
import pt from './locale-ui/pt.json';

const UI_TEXT: Partial<Record<Lang, Record<string, string>>> = {
  'zh-Hant': zhHant,
  ja,
  ko,
  pt,
};

/** Translate a short UI string from its English source into any locale. */
export function tx(lang: Lang, en: string, zh?: string): string {
  if (lang === 'en') return en;
  if (lang === 'zh') return zh ?? en;
  return UI_TEXT[lang]?.[en] ?? en;
}

/** Translate a template and fill {placeholders}. */
export function tf(lang: Lang, en: string, vars: Record<string, string | number>, zh?: string): string {
  const template = tx(lang, en, zh);
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] === undefined ? `{${key}}` : String(vars[key]),
  );
}
