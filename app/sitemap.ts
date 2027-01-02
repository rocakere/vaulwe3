import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';
import { LANGS, LOCALE_INFO, pathFor } from '@/lib/locales';

const ROUTES = ['', '/explore', '/whitepaper', '/audit', '/help', '/launch'];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const route of ROUTES) {
    const priority = route === '' ? 1 : 0.8;
    const languages = Object.fromEntries(
      LANGS.map((locale) => [LOCALE_INFO[locale].hreflang, `${SITE_URL}${pathFor(locale, route || '/')}`]),
    );
    for (const locale of LANGS) {
      entries.push({
        url: `${SITE_URL}${pathFor(locale, route || '/')}`,
        lastModified,
        changeFrequency: 'weekly',
        priority,
        alternates: { languages },
      });
    }
  }

  return entries;
}
