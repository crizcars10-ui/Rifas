/**
 * CRISTIANRIFAS — Cloudflare Worker edge wrapper.
 * Serves the existing static site and applies security headers at the edge.
 * Purchase and admin RPCs remain in Supabase; no request body is intercepted.
 */
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), microphone=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://unpkg.com",
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
    "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
    "img-src 'self' data: blob: https://dyzlprijwoxyxvynlkai.supabase.co https://*.supabase.co",
    "media-src 'self' data: blob: https://dyzlprijwoxyxvynlkai.supabase.co https://*.supabase.co",
    "connect-src 'self' https://dyzlprijwoxyxvynlkai.supabase.co wss://dyzlprijwoxyxvynlkai.supabase.co https://*.supabase.co https://cdn.jsdelivr.net https://unpkg.com",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests"
  ].join("; ")
};

function withSecurityHeaders(response, request) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  const pathname = new URL(request.url).pathname;
  if (pathname === "/" || pathname.endsWith(".html") || pathname === "/manifest.webmanifest" || pathname === "/service-worker.js") {
    headers.set("Cache-Control", "no-cache, must-revalidate");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return withSecurityHeaders(new Response("Method not allowed", { status: 405 }), request);
    }
    const response = await env.ASSETS.fetch(request);
    return withSecurityHeaders(response, request);
  }
};
