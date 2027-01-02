'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { langFromPath, LOCALE_INFO } from '@/lib/i18n';

export default function HtmlLang() {
  const pathname = usePathname();
  useEffect(() => {
    document.documentElement.lang = LOCALE_INFO[langFromPath(pathname)].htmlLang;
  }, [pathname]);
  return null;
}
