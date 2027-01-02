import type { Metadata } from 'next';
import DryRunClient from '@/components/dryrun';

// Internal measurement page. Kept out of search engines: it is a tool for one
// question (how many bytes the wallet adds after we hand the transaction over),
// not a product surface.
export const metadata: Metadata = {
  title: 'dry-run | VAUL',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <DryRunClient />;
}