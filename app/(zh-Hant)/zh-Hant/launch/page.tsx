import type { Metadata } from 'next';
import LaunchContent from '@/components/pages/launch';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "Launch a Token | VAUL", "发射代币 | VAUL"),
  description: tx('zh-Hant', "Launch a token on VAUL: fixed-supply Token-2022 mint, Meteora bonding curve, LP locked permanently after graduation.", "在 VAUL 发射代币：固定总量 Token-2022、Meteora 曲线池、毕业后 LP 永久锁定。"),
  path: '/launch',
});

export default function Page() {
  return <LaunchContent lang="zh-Hant" />;
}
