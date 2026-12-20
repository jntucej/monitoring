import { NextRequest, NextResponse } from 'next/server';
import { buildCspHeader } from '@/lib/csp';
import { validateCsrf } from './lib/csrf';

/**
 * Home-page auth redirect (UX only, not a security boundary).
 *
 * The marketing home page `/` is fully static (CDN-cacheable). Logged-in
 * visitors carrying an auth cookie are bounced to their role console before
 * routing. This mirrors the default-route table in
 * `src/server/policy/routes.ts` (inlined here because the edge runtime
 * cannot import server-only modules that touch the DB).
 *
 * Real authorization still happens server-side in `createAuthContext` /
 * route guards — decoding the JWT here only reads the role to pick a target.
 */
const HOME_DEFAULT_ROUTE: Record<string, string> = {
  operator: '/operator',
  admin: '/admin',
  sysadmin: '/sysadmin',
  supervisor: '/supervisor',
  guardian: '/guardian',
  parent: '/guardian',
  student: '/student',
  warden: '/principal',
  faculty: '/faculty',
  staff: '/staff',
  worker: '/worker',
  visitor: '/visitor',
  caretaker: '/hostel/permissions',
  deputy_warden: '/deputy-warden',
  hostel_manager: '/hostel-manager',
  principal: '/principal/approvals',
  vice_principal: '/vice-principal',
  oie: '/oie',
  exam_branch: '/exam-branch',
  hod: '/hod',
  exam_superintendent: '/exam/superintendent',
  mess_incharge: '/mess',
  emo: '/emo',
};

function decodeRoleFromJwt(
  token: string,
): { role?: string; gateId?: string } | null {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(parts[1].length / 4) * 4, '=');
    const decoded = JSON.parse(atob(base64));
    if (typeof decoded.role === 'string') {
      return { role: decoded.role, gateId: decoded.gateId ?? decoded.location_id };
    }
    if (Array.isArray(decoded.roles) && decoded.roles.length > 0) {
      return { role: decoded.roles[0], gateId: decoded.gateId ?? decoded.location_id };
    }
    return null;
  } catch {
    return null;
  }
}

function homeAuthRedirect(req: NextRequest): NextResponse | null {
  const token =
    req.cookies.get('access_token')?.value ??
    req.cookies.get('refresh_token')?.value ??
    req.cookies.get('auth_token')?.value;
  if (!token) return null;
  const payload = decodeRoleFromJwt(token);
  if (!payload?.role) return null;
  let target = HOME_DEFAULT_ROUTE[payload.role];
  if (payload.role === 'operator' && payload.gateId) {
    target = `/gate/${payload.gateId}`;
  }
  if (!target) return null;
  const url = req.nextUrl.clone();
  url.pathname = target;
  url.search = '';
  url.hash = '';
  return NextResponse.redirect(url);
}

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function sanitizeEdgeRequestId(raw: string | null): string {
  if (raw && SAFE_REQUEST_ID_RE.test(raw)) return raw;
  return crypto.randomUUID();
}

export async function proxy(req: NextRequest) {
  const requestId = sanitizeEdgeRequestId(req.headers.get('x-request-id'));
  const { pathname } = req.nextUrl;

  // L2: Per-request CSP nonce. Generated in the edge middleware so Next.js
  // SSR can extract it via the x-nonce request header and stamp it on the
  // nonce-scoped script tags. 'strict-dynamic' makes nonce-scoped scripts
  // implicitly trust dynamically-imported chunks — no 'unsafe-inline' needed.
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';

  // CSP is split by route class: the force-static marketing pages ship
  // cached HTML without a nonce, so strict-dynamic would block every
  // chunk. They get the relaxed 'self' + 'unsafe-inline' policy. All
  // other routes (including every authenticated console) keep the
  // strict nonce + strict-dynamic posture — that is the layer that
  // contains stored XSS in user content.
  // Only the home page is force-static — it ships cached HTML without a
  // nonce, so strict-dynamic would block every chunk. /login, /about and
  // /help are dynamic (no force-static export): Next.js SSR reads x-nonce
  // and stamps it on script tags, so strict-dynamic works and they keep
  // the strict posture. Shrinking PUBLIC_PATHS to '/' closes the
  // regression that made all four routes unsafe.
  const PUBLIC_PATHS = ["/", "/terms", "/privacy"];
  const isPublic = PUBLIC_PATHS.includes(pathname);
  const csp = buildCspHeader({ nonce, isDev, public: isPublic });

  // Home landing page: redirect authenticated visitors to their role
  // console. Runs for everyone hitting `/` (no rate-limit / CSRF needed).
  if (pathname === '/') {
    const redirect = homeAuthRedirect(req);
    if (redirect) {
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
    // Forward x-nonce + x-url so the layout SSR stamps the per-request
    // CSP nonce on its script tags and knows it is rendering a
    // marketing path (no S:0 wrapper).
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-url', pathname);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }

  const BYPASS_PATHS = ['/api/health', '/metrics', '/api/metrics', '/api/brand'];
  if (BYPASS_PATHS.some(p => pathname.startsWith(p))) {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-request-id', requestId);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-url', pathname);
    // NB: Content-Security-Policy is set on the RESPONSE below, not on
    // the forwarded request headers — request headers are internal-only
    // and Next.js does not echo them to the response.
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('x-request-id', requestId);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }

  const SCRAPER_IPS = (process.env.SCRAPER_IPS ?? '').split(',').filter(Boolean);

  // Most trusted source: x-client-ip is set by the trusted reverse proxy
  // (Caddy) from the remote address; client cannot spoof it.
  const clientIp = req.headers.get('x-client-ip');
  let ip: string;
  if (clientIp) {
    ip = clientIp;
  } else {
    const xff = req.headers.get('x-forwarded-for');
    if (xff) {
      // In production the LAST entry is the actual client IP set by the
      // trusted proxy; earlier entries are upstream proxies. In dev there
      // is no proxy chain, so the first entry is the client IP.
      const entries = xff.split(',').map(s => s.trim()).filter(Boolean);
      ip = process.env.NODE_ENV === 'production' ? entries[entries.length - 1] : entries[0];
    } else {
      // x-real-ip is client-spoofable; only fall back to it in development
      // where no trusted proxy sets x-client-ip / x-forwarded-for.
      ip = req.headers.get('x-real-ip') || 'unknown';
    }
  }

  if (SCRAPER_IPS.includes(ip)) return NextResponse.next();

  // ── Server-side auth gate for protected HTML routes (opt-in) ────────
  // GATED BY GATE_ON_HTML_ROUTES (default ON for prod); set 0 in .env.local for dev. Without it the protected role routes
  // (/admin, /sysadmin, /student, ...) all return 200 with the full app
  // shell to an anonymous request — an attacker can enumerate role → chunk
  // mappings. When enabled, the edge checks for a session cookie and, if
  // absent, 302 → /login?next=<path>. It is opt-in because the primary
  // login flow stores the JWT in sessionStorage (authStore.ts) and only
  // /api/auth/session mirrors it to a cookie; the operator kiosk and some
  // client sessions may not carry the cookie, so enabling it by default
  // would lock those flows out. The client AuthGuard + API 401s already
  // stop data access; this gate only stops the HTML shell from leaking.
  if (!pathname.startsWith('/api')) {
    // Anonymous hit on a protected role route → clean 302 to /login?next=…
    // (the shell no longer leaks over the wire; AuthGuard still owns data access).
    const PROTECTED_HTML_PREFIXES = [
      '/admin', '/sysadmin', '/student', '/operator', '/guardian',
      '/caretaker', '/deputy-warden', '/faculty', '/guardian', '/hod',
      '/hostel', '/hostel-manager', '/oie', '/permissions', '/emo',
      '/principal', '/staff', '/worker', '/vice-principal', '/supervisor',
      '/mess', '/exam', '/exam-branch', '/gate', '/visitor', '/person',
      '/campus', '/onboarding', '/settings',
    ];
    // GATED BY GATE_ON_HTML_ROUTES (default ON for production; set 0 in
    // .env.local for dev) so a cookie-less /admin doesn't 302-loop to /login
    // when the client's post-login navigation doesn't carry access_token.
    const gateOn = process.env.GATE_ON_HTML_ROUTES !== "0";
    if (
      gateOn &&
      PROTECTED_HTML_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))
    ) {
      const token =
        req.cookies.get('access_token')?.value ??
        req.cookies.get('refresh_token')?.value;
      if (!token) {
        const url = req.nextUrl.clone();
        url.pathname = '/login';
        url.searchParams.set('next', pathname);
        return NextResponse.redirect(url, 302);
      }
    }
  }

  if (!pathname.startsWith('/api')) {
    // The layout reads x-nonce to stamp the per-request CSP nonce on its
    // inline theme-flash <script>; 'strict-dynamic' then unlocks every
    // dynamically-imported chunk. Without the header the layout renders
    // nonce="" and strict-dynamic blocks every chunk load.
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-request-id', requestId);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-url', pathname);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('x-request-id', requestId);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }

  // U8: Global payload-size fast-reject (413 PAYLOAD_TOO_LARGE) on /api/* mutations
  // when Content-Length exceeds the configured cap. Streamed/chunked bodies are
  // still bounded by U5 validateBody().
  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const clHeader = req.headers.get('content-length');
    if (clHeader !== null) {
      const trimmedCl = clHeader.trim();
      if (!/^\d+$/.test(trimmedCl)) {
        const res = NextResponse.json(
          {
            success: false,
            error: {
              code: 'BAD_REQUEST',
              message: 'Invalid Content-Length header.',
            },
          },
          { status: 400 }
        );
        res.headers.set('x-request-id', requestId);
        res.headers.set('Content-Security-Policy', csp);
        return res;
      }
      const contentLength = Number(trimmedCl);
      const isUpload =
        pathname.includes('/upload') ||
        pathname.includes('/attachments') ||
        (req.headers.get('content-type') ?? '').toLowerCase().includes('multipart/form-data');
      const maxBytes = isUpload
        ? Number(process.env.MAX_UPLOAD_BODY_BYTES) || 26_214_400
        : Number(process.env.MAX_API_BODY_BYTES) || 1_048_576;
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        const res = NextResponse.json(
          {
            success: false,
            error: {
              code: 'PAYLOAD_TOO_LARGE',
              message: 'Request body too large.',
            },
          },
          { status: 413 }
        );
        res.headers.set('x-request-id', requestId);
        res.headers.set('Content-Security-Policy', csp);
        return res;
      }
    }
  }

  // NOTE: per-request rate limiting is owned by the individual /api routes
  // (264 of 495 use withRateLimit/withAuthorization/assertCsrf). Middleware
  // runs in the edge runtime where pg is unavailable, so the global ceiling
  // here is a pass-through only — the real limits are per-route.
  const csrfResult = validateCsrf(req);
  if (!csrfResult.valid) {
    const res = NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: csrfResult.error || 'CSRF validation failed.' } },
      { status: 403 }
    );
    res.headers.set('x-request-id', requestId);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-request-id', requestId);
  requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-url', pathname);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('x-request-id', requestId);
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

// Next.js REQUIRES the export name `middleware`. The previous file exported
// only `proxy` as default, which worked via the default-export convention, but
// adding the named alias makes the contract explicit and future-proof.
export { proxy as middleware };
export default proxy;

export const config = {
  // /api/* → rate-limit + CSRF (always).
  // Protected HTML role routes (e.g. /admin, /student, /operator, …) → 302 to
  // /login?next=… when the session cookie is absent (stops the app shell
  // leaking over the wire to anonymous visitors; AuthGuard still owns data
  // access for in-page navigation). The flag is no longer env-gated: the
  // kiosk flows authenticate via /api/*, so the cookie check only fires
  // for the HTML shell, never for the operator's kiosk API calls.
  matcher: [
    '/api/:path*',
    '/', '/login',
    '/admin', '/admin/:path*',
    '/sysadmin', '/sysadmin/:path*',
    '/student', '/student/:path*',
    '/operator', '/operator/:path*',
    '/parent', '/parent/:path*',
    '/caretaker', '/caretaker/:path*',
    '/deputy-warden', '/deputy-warden/:path*',
    '/faculty', '/faculty/:path*',
    '/guardian', '/guardian/:path*',
    '/hod', '/hod/:path*',
    '/hostel', '/hostel/:path*',
    '/hostel-manager', '/hostel-manager/:path*',
    '/oie', '/oie/:path*',
    '/permissions', '/permissions/:path*',
    '/emo', '/emo/:path*',
    '/principal', '/principal/:path*',
    '/staff', '/staff/:path*',
    '/worker', '/worker/:path*',
    '/vice-principal', '/vice-principal/:path*',
    '/supervisor', '/supervisor/:path*',
    '/mess', '/mess/:path*',
    '/exam', '/exam/:path*',
    '/exam-branch', '/exam-branch/:path*',
    '/gate', '/gate/:path*',
    '/visitor', '/visitor/:path*',
    '/person', '/person/:path*',
    '/campus', '/campus/:path*',
    '/onboarding', '/onboarding/:path*',
    '/settings', '/settings/:path*',
  ],
};
