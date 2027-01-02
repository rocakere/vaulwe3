export type Lang = 'en' | 'zh' | 'zh-Hant' | 'ja' | 'ko' | 'pt';

export const LANGS: readonly Lang[] = ['en', 'zh', 'zh-Hant', 'ja', 'ko', 'pt'];

export type LocaleInfo = {
  /** URL prefix. English stays at the root. */
  prefix: string;
  /** Value for the <html lang> attribute and Intl APIs. */
  htmlLang: string;
  /** hreflang value used in alternates. */
  hreflang: string;
  /** Open Graph locale. */
  ogLocale: string;
  /** Native language name shown in the language switcher. */
  label: string;
};

export const LOCALE_INFO: Record<Lang, LocaleInfo> = {
  en: { prefix: '', htmlLang: 'en', hreflang: 'en', ogLocale: 'en_US', label: 'English' },
  zh: { prefix: '/zh', htmlLang: 'zh-CN', hreflang: 'zh-CN', ogLocale: 'zh_CN', label: '简体中文' },
  'zh-Hant': { prefix: '/zh-Hant', htmlLang: 'zh-Hant', hreflang: 'zh-Hant', ogLocale: 'zh_TW', label: '繁體中文' },
  ja: { prefix: '/ja', htmlLang: 'ja', hreflang: 'ja', ogLocale: 'ja_JP', label: '日本語' },
  ko: { prefix: '/ko', htmlLang: 'ko', hreflang: 'ko', ogLocale: 'ko_KR', label: '한국어' },
  pt: { prefix: '/pt', htmlLang: 'pt-BR', hreflang: 'pt-BR', ogLocale: 'pt_BR', label: 'Português' },
};

// Longest prefixes first so /zh-Hant is never mistaken for /zh.
const PATH_LOCALES: readonly Lang[] = ['zh-Hant', 'zh', 'ja', 'ko', 'pt'];

export function langFromPath(pathname: string | null | undefined): Lang {
  const path = pathname || '/';
  for (const locale of PATH_LOCALES) {
    const prefix = LOCALE_INFO[locale].prefix;
    if (path === prefix || path.startsWith(`${prefix}/`)) return locale;
  }
  return 'en';
}

export function stripLocale(pathname: string | null | undefined): string {
  const path = pathname || '/';
  const locale = langFromPath(path);
  if (locale === 'en') return path || '/';
  const prefix = LOCALE_INFO[locale].prefix;
  const rest = path.slice(prefix.length);
  return rest ? (rest.startsWith('/') ? rest : `/${rest}`) : '/';
}

export function normalizePath(path: string): string {
  if (!path) return '/';
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  if (withSlash.length > 1 && withSlash.endsWith('/')) return withSlash.replace(/\/+$/, '') || '/';
  return withSlash;
}

export function pathFor(lang: Lang, path = '/'): string {
  const clean = normalizePath(path);
  const prefix = LOCALE_INFO[lang].prefix;
  if (!prefix) return clean;
  if (clean === prefix || clean.startsWith(`${prefix}/`)) return clean;
  return clean === '/' ? prefix : `${prefix}${clean}`;
}

export function switchLangPath(pathname: string | null | undefined, next: Lang, search = '', hash = ''): string {
  const base = stripLocale(pathname);
  return `${pathFor(next, base)}${search}${hash}`;
}
