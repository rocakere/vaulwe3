import type { Metadata } from 'next';
import NotePage from '@/components/pages/note';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "My Account | VAUL", "我的账户 | VAUL"),
  description: tx('zh-Hant', "Wallet-connected view of your VAUL launches and holdings.", "连接钱包查看你在 VAUL 的发射记录与持仓。"),
  path: '/account',
  noindex: true,
});

export default function Page() {
  return <NotePage lang="zh-Hant" kind="account" />;
}
