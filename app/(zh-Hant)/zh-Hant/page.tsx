import type { Metadata } from 'next';
import HomeContent from '@/components/pages/home';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "Vaul (VAUL) — Solana launch protocol", "Vaul (VAUL) — Solana 公平发射协议"),
  description: tx('zh-Hant', "Fair-launch protocol on Solana: fixed 1B supply, no pre-mine, mint and freeze authority revoked, LP locked forever. Launch or trade — every number is read from chain.", "Solana 上的公平发射协议：总量固定 10 亿、无预挖、mint 与 freeze 权限已弃、LP 永久锁定；发射与交易数据全部从链上读取。"),
  path: '/',
});

export default function Page() {
  return <HomeContent lang="zh-Hant" />;
}
