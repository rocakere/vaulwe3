import type { Metadata } from 'next';
import AuditPage from '@/components/pages/audit';
import { pageMetadata } from '@/lib/seo';
import { tx } from '@/lib/tx';

export const metadata: Metadata = pageMetadata({
  lang: 'pt',
  title: tx('pt', "Security Review | VAUL", "安全审查 | VAUL"),
  description: tx('pt', "Internal security review and on-chain regression for the VAUL protocol. Not a third-party audit.", "VAUL 协议内部安全审查与链上回归结果，非第三方审计。"),
  path: '/audit',
});

export default function Page() {
  return <AuditPage lang="pt" />;
}
