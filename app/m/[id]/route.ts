import { NextResponse } from 'next/server';
import { list } from '@vercel/blob';

// Immutable short metadata link: /m/<20 hex content hash>.
//
// The id is the first 20 hex characters of a SHA-256 over the image bytes plus
// the metadata fields, so the same launch material always maps to the same URL
// and different material maps to a different one. Nothing is ever overwritten:
// the upload route refuses to write a key whose bytes differ.
const ID_RE = /^[0-9a-f]{20}$/;

let cache: { ids: Map<string, { body: string; at: number }> } = { ids: new Map() };
const TTL_MS = 5 * 60 * 1000;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) {
    return NextResponse.json({ error: 'bad id' }, { status: 400 });
  }

  const hit = cache.ids.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return json(hit.body);
  }

  const key = `meta/${id}.json`;
  let body: string | null = null;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const found = await list({ prefix: key, limit: 1 });
    const blob = found.blobs.find((b) => b.pathname === key);
    if (blob) {
      const res = await fetch(blob.url, { cache: 'no-store' });
      if (res.ok) body = await res.text();
    }
  }

  if (!body) {
    // Local / self-hosted fallback: the file lives under public/meta.
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');
    body = await readFile(path.join(process.cwd(), 'public', key), 'utf8').catch(() => null);
  }

  if (!body) return NextResponse.json({ error: 'not found' }, { status: 404 });

  try {
    JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'stored metadata is not valid JSON' }, { status: 500 });
  }

  if (cache.ids.size > 2000) cache = { ids: new Map() };
  cache.ids.set(id, { body, at: Date.now() });
  return json(body);
}

function json(body: string) {
  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // Immutable by construction: the id is a content hash.
      'cache-control': 'public, max-age=31536000, immutable',
      'access-control-allow-origin': '*',
    },
  });
}