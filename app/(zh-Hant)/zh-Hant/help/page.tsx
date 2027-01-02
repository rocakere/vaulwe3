import type { Metadata } from 'next';
import HelpPage from '@/components/pages/help';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'zh-Hant',
  title: tx('zh-Hant', "Help Center | VAUL", "帮助中心 | VAUL"),
  description: tx('zh-Hant', "VAUL FAQ: token parameters, fee allocation, burn mechanics, wallet connection and launch steps.", "VAUL 常见问题：代币参数、手续费分配、销毁机制、钱包连接与发射步骤。"),
  path: '/help',
});

export default function Page() {
  return <HelpPage lang="zh-Hant" />;
}
