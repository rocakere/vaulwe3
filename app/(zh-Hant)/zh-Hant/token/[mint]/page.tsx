import type { Metadata } from 'next';
import TokenDetail from '@/components/token-detail';
import { getTokenMeta } from '@/lib/token-meta';
import { pageMetadata } from '@/lib/seo';
import { tf, tx } from '@/lib/tx';

export const instant = false;

const shortMint = (m: string) => `${m.slice(0, 4)}…${m.slice(-4)}`;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mint: string }>;
}): Promise<Metadata> {
  const { mint } = await params;
  const meta = await getTokenMeta(mint).catch(() => null);

  const name = (meta?.name ?? '').trim().slice(0, 40);
  const symbol = (meta?.symbol ?? '').trim().slice(0, 16);
  const fallback = tf('zh-Hant', 'Token {mint}', { mint: shortMint(mint) }, `代币 ${shortMint(mint)}`);
  const label = name && symbol ? `${name} (${symbol})` : name || symbol || fallback;

  return pageMetadata({
    lang: 'zh-Hant',
    title: `${label} | VAUL`,
    description: tf('zh-Hant', '{label} on VAUL — fair launch on Solana. Contract {mint}; supply, price and burn data read live from chain.', { label, mint }, `${label} — VAUL 上发射的 Solana 公平发射代币。合约 ${mint}；供应量、价格与销毁数据实时读链。`),
    path: `/token/${mint}`,
    image: null,
  });
}

export default async function Page({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  return <TokenDetail mint={mint} lang="zh-Hant" />;
}
