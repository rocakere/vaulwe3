import type { Metadata } from 'next';
import { LANGS, LOCALE_INFO, pathFor, stripLocale, type Lang } from './locales';

export const SITE_URL = 'https://vaul.one';
export const SITE_NAME = 'VAUL';
export const OG_IMAGE_EN = '/og/vaul-og.png';
export const OG_IMAGE_ZH = '/og/vaul-og-zh.png';

type PageMetaInput = {
  lang: Lang;
  title: string;
  description: string;
  /** Path with or without a locale prefix; it is normalized for the given lang. */
  path: string;
  image?: string | null;
  noindex?: boolean;
};

export function pageMetadata({
  lang,
  title,
  description,
  path,
  image,
  noindex,
}: PageMetaInput): Metadata {
  const img = image === undefined ? (lang === 'zh' ? OG_IMAGE_ZH : OG_IMAGE_EN) : image;
  const basePath = stripLocale(path);
  const canonical = pathFor(lang, basePath);

  const languages: Record<string, string> = {};
  for (const locale of LANGS) {
    languages[LOCALE_INFO[locale].hreflang] = pathFor(locale, basePath);
  }
  languages['x-default'] = pathFor('en', basePath);

  const images = img ? [{ url: img, width: 1200, height: 630, alt: SITE_NAME }] : undefined;
  const alternateLocale = LANGS.filter((locale) => locale !== lang).map((locale) => LOCALE_INFO[locale].ogLocale);

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
      languages,
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: canonical,
      locale: LOCALE_INFO[lang].ogLocale,
      alternateLocale,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      site: '@vaulhq',
      creator: '@vaulhq',
      title,
      description,
      ...(img ? { images: [img] } : {}),
    },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
