import type { Metadata } from 'next';
import NotePage from '@/components/pages/note';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  lang: 'en',
  title: 'My Account | VAUL',
  description: 'Wallet-connected view of your VAUL launches and holdings.',
  path: '/account',
  noindex: true,
});

export default function Page() {
  return <NotePage lang="en" kind="account" />;
}
