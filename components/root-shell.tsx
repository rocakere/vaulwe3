import { SolanaProvider } from '@/components/solana-provider';
import Navbar from '@/components/navbar';
import Footer from '@/components/footer';
import HtmlLang from '@/components/html-lang';
import { LOCALE_INFO, type Lang } from '@/lib/locales';

export default function RootShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={LOCALE_INFO[lang].htmlLang}>
      <body className="theme-dark min-h-screen flex flex-col">
        <HtmlLang />
        <SolanaProvider>
          <Navbar />
          <main className="flex-grow">{children}</main>
          <Footer />
        </SolanaProvider>
      </body>
    </html>
  );
}
