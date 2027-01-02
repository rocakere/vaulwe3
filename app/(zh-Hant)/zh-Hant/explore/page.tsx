import type { Metadata } from 'next';
import ExplorePage from '@/components/pages/explore';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "Token Market | VAUL", "代币广场 | VAUL"),
  description: tx('zh-Hant', "Every token launched on VAUL, ranked by bonding-curve progress and volume. Supply, price and burn data read live from Solana.", "VAUL 上发射的全部代币，按曲线进度与成交量浏览；供应量、价格与销毁数据实时从 Solana 链上读取。"),
  path: '/explore',
});

export default function Page() {
  return <ExplorePage lang="zh-Hant" />;
}
