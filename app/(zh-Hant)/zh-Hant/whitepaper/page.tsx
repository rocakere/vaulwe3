import type { Metadata } from 'next';
import WhitepaperPage from '@/components/pages/whitepaper';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "Whitepaper | VAUL", "白皮书 | VAUL"),
  description: tx('zh-Hant', "VAUL protocol design: fixed supply, no pre-mine, fee and burn mechanics, Meteora DBC launch and DAMM v2 migration.", "VAUL 协议设计：固定总量、无预挖、手续费与销毁机制、Meteora DBC 发射与 DAMM v2 迁移。"),
  path: '/whitepaper',
});

export default function Page() {
  return <WhitepaperPage lang="zh-Hant" />;
}
