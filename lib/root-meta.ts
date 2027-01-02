import type { Metadata, Viewport } from 'next';
import { LANGS, LOCALE_INFO, pathFor, type Lang } from './locales';
import { OG_IMAGE_EN, OG_IMAGE_ZH, SITE_NAME, SITE_URL } from './seo';
import { tx } from './tx';

export const rootViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#08080d',
  colorScheme: 'dark',
};

export function rootMetadata(lang: Lang): Metadata {
  const title = tx(lang, 'Vaul (VAUL) — Solana launch protocol', 'Vaul (VAUL) — Solana 公平发射协议');
  const description = tx(
    lang,
    'Fair-launch protocol on Solana: fixed 1B supply, no pre-mine, mint and freeze authority revoked, LP locked forever. Launch or trade — every number is read from chain.',
    'Solana 上的公平发射协议：总量固定 10 亿、无预挖、mint 与 freeze 权限已弃、LP 永久锁定；发射与交易数据全部从链上读取。',
  );
  const altLanguages = Object.fromEntries(LANGS.map((locale) => [LOCALE_INFO[locale].hreflang, pathFor(locale, '/')]));
  const image = lang === 'zh' ? OG_IMAGE_ZH : OG_IMAGE_EN;

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: '%s' },
    description,
    applicationName: SITE_NAME,
    keywords: [
      'VAUL',
      'fair launch',
      'Solana',
      'token launch',
      'Meteora DBC',
      'bonding curve',
      'Token-2022',
      'LP locked',
    ],
    authors: [{ name: 'VAUL Protocol', url: SITE_URL }],
    creator: 'VAUL Protocol',
    publisher: 'VAUL Protocol',
    category: 'finance',
    alternates: {
      canonical: pathFor(lang, '/'),
      languages: { ...altLanguages, 'x-default': '/' },
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: pathFor(lang, '/'),
      locale: LOCALE_INFO[lang].ogLocale,
      alternateLocale: LANGS.filter((locale) => locale !== lang).map((locale) => LOCALE_INFO[locale].ogLocale),
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      site: '@vaulhq',
      creator: '@vaulhq',
      title,
      description,
      images: [image],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
    icons: {
      icon: [{ url: '/favicon.ico' }],
      shortcut: ['/favicon.ico'],
      apple: [{ url: '/logo.png' }],
    },
  };
}
