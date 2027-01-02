import { NextResponse, type NextRequest } from 'next/server';

/**
 * English is the default and lives at the root (`/`); Chinese is under `/zh`,
 * Traditional Chinese under `/zh-Hant`, Japanese under `/ja`, Korean under `/ko`,
 * and Portuguese (pt-BR) under `/pt`. No cookie and no redirect on the root:
 * every visitor lands on English unless they explicitly navigate to a locale prefix
 * (navbar language switch).
 *
 * Legacy `/en/*` URLs (from before the flip) are permanently redirected to the root
 * equivalent so old shares / bookmarks keep working.
 */
export function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  const response = pathname === '/en' || pathname.startsWith('/en/')
    ? (() => {
        const url = req.nextUrl.clone();
        url.pathname = pathname === '/en' ? '/' : pathname.slice(3);
        return NextResponse.redirect(url, 308);
      })()
    : NextResponse.next();

  const rpcOrigin = (() => {
    try { return process.env.NEXT_PUBLIC_RPC_URL ? new URL(process.env.NEXT_PUBLIC_RPC_URL).origin : ''; } catch { return ''; }
  })();
  response.headers.set('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://api.mainnet-beta.solana.com https://*.helius-rpc.com https://lite-api.jup.ag https://quote-api.jup.ag https://arweave.net https://*.public.blob.vercel-storage.com wss://api.mainnet-beta.solana.com wss://*.helius-rpc.com ${rpcOrigin}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; '));
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};