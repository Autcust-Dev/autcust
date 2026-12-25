import { defineMiddleware } from 'astro:middleware';

// Security headers (previously configured in vercel.json).
// public/_headers only applies to static assets, so server-rendered responses get them here.
const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// ---------- Edge page cache ----------
// Public pages are rendered from Firestore on every request, which can take a second or more.
// The finished HTML is kept in Cloudflare's edge cache for a short time, so most visitors get the
// page instantly. Admin pages, API routes and file downloads are never cached. Saving in the admin
// panel clears the affected pages right away in the local Cloudflare location; elsewhere they
// refresh within EDGE_TTL seconds.
const EDGE_TTL = 60;
const CACHEABLE = /^\/(?:|apps\/[^/]+|docs\/[^/]+|policies\/[^/]+|download\/torrentxdesk\/?|sitemap\.xml)$/;
const ADMIN_WRITE = /^\/api\/admin\/(update|delete)-(app|doc|policy|home|settings)$/;

function edgeCache(): Cache | null {
  return typeof caches !== 'undefined' && (caches as unknown as { default?: Cache }).default
    ? (caches as unknown as { default: Cache }).default
    : null;
}

function withSecurityHeaders(response: Response): Response {
  try {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) response.headers.set(k, v);
    return response;
  } catch {
    // Headers are immutable (e.g. on some redirects) — clone the response.
    const copy = new Response(response.body, response);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) copy.headers.set(k, v);
    return copy;
  }
}

/** Pages affected by an admin save, so their cached copies can be dropped. */
function pathsForAdminWrite(kind: string, slug: unknown): string[] {
  const paths = ['/', '/sitemap.xml'];
  const s = typeof slug === 'string' && slug ? encodeURIComponent(slug) : null;
  if (s && kind === 'app') paths.push(`/apps/${s}`);
  if (s && kind === 'doc') paths.push(`/docs/${s}`);
  if (s && kind === 'policy') paths.push(`/policies/${s}`);
  return paths;
}

export const onRequest = defineMiddleware(async ({ request }, next) => {
  const url = new URL(request.url);
  const cache = edgeCache();

  // Admin save: remember what changed, then purge those pages once the save succeeds.
  const adminWrite = request.method === 'POST' ? url.pathname.match(ADMIN_WRITE) : null;
  let adminSlug: unknown = null;
  if (adminWrite) {
    try { adminSlug = ((await request.clone().json()) as { slug?: unknown })?.slug; } catch { /* no body */ }
  }

  const cacheKey = cache && request.method === 'GET' && CACHEABLE.test(url.pathname)
    ? new Request(url.origin + url.pathname, { method: 'GET' })
    : null;

  if (cacheKey) {
    const hit = await cache!.match(cacheKey);
    if (hit) {
      const res = new Response(hit.body, hit);
      res.headers.set('X-Edge-Cache', 'HIT');
      return res;
    }
  }

  let response = withSecurityHeaders(await next());

  if (cacheKey && response.status === 200 && !response.headers.has('Set-Cookie')) {
    const stored = new Response(response.clone().body, response);
    // Kept at the edge for EDGE_TTL seconds; browsers still check back each visit.
    stored.headers.set('Cache-Control', `public, max-age=0, s-maxage=${EDGE_TTL}`);
    try { await cache!.put(cacheKey, stored); } catch { /* caching is best-effort */ }
    response = new Response(response.body, response);
    response.headers.set('X-Edge-Cache', 'MISS');
  }

  if (adminWrite && cache && response.ok) {
    await Promise.all(
      pathsForAdminWrite(adminWrite[2], adminSlug).map((p) =>
        cache.delete(new Request(url.origin + p, { method: 'GET' })).catch(() => false),
      ),
    );
  }

  return response;
});
