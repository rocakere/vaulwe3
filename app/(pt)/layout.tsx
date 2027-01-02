import type { Metadata, Viewport } from 'next';
import '../globals.css';
import '../theme-dark.css';
import RootShell from '@/components/root-shell';
import { rootMetadata, rootViewport } from '@/lib/root-meta';

export const metadata: Metadata = rootMetadata('pt');
export const viewport: Viewport = rootViewport;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootShell lang="pt">{children}</RootShell>;
}
