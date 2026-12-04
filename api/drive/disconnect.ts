import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  RT_COOKIE_NAME,
  TX_COOKIE_NAME,
  appendSetCookie,
  decryptCookieValue,
  enforceBodyLimit,
  fetchWithTimeout,
  formatSetCookie,
  getDriveOAuthConfig,
  parseCookies,
  resolveAllowedRequestOrigin,
  sendErrorJson,
  sendJson,
  shouldUseSecureCookie,
  verifyCsrfForPost,
  type FetchLike,
} from '../_lib/driveOAuth.ts';

export async function handleDriveDisconnect(
  req: IncomingMessage,
  res: ServerResponse,
  options: { env?: NodeJS.ProcessEnv; fetchImpl?: FetchLike } = {},
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendErrorJson(res, 405, 'method_not_allowed');
    return;
  }

  if (!enforceBodyLimit(req, 4096)) {
    sendErrorJson(res, 413, 'payload_too_large');
    return;
  }

  const env = options.env || process.env;
  const fetchImpl = options.fetchImpl || fetch;
  const cfg = getDriveOAuthConfig(env);
  if (!cfg) {
    sendErrorJson(res, 503, 'not_configured');
    return;
  }

  const origin = resolveAllowedRequestOrigin(req, cfg.allowedOrigins);
  if (!verifyCsrfForPost(req, cfg.allowedOrigins, origin)) {
    sendErrorJson(res, 403, 'bad_origin');
    return;
  }

  const cookies = parseCookies(req);
  const rawRt = cookies[RT_COOKIE_NAME];
  const refreshToken = rawRt ? decryptCookieValue(RT_COOKIE_NAME, rawRt, cfg.sessionSecret) : null;

  if (refreshToken) {
    try {
      const params = new URLSearchParams({ token: refreshToken });
      await fetchWithTimeout(
        fetchImpl,
        'https://oauth2.googleapis.com/revoke',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        },
        8000,
      );
    } catch {
      console.warn('[drive/disconnect] revoke_failed');
    }
  }

  const secure = shouldUseSecureCookie(origin, req);
  appendSetCookie(res, formatSetCookie(RT_COOKIE_NAME, '', { maxAge: 0, path: '/api/drive', secure }));
  appendSetCookie(res, formatSetCookie(TX_COOKIE_NAME, '', { maxAge: 0, path: '/api/drive', secure }));

  sendJson(res, 200, { ok: true });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleDriveDisconnect(req, res);
}
