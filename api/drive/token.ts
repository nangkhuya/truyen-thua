import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  RT_COOKIE_MAX_AGE,
  RT_COOKIE_NAME,
  appendSetCookie,
  decryptCookieValue,
  encryptCookieValue,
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

export async function handleDriveToken(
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

  const secure = shouldUseSecureCookie(origin, req);
  const clearRtCookie = (): void => {
    appendSetCookie(
      res,
      formatSetCookie(RT_COOKIE_NAME, '', {
        maxAge: 0,
        path: '/api/drive',
        secure,
      }),
    );
  };

  const cookies = parseCookies(req);
  const rawRt = cookies[RT_COOKIE_NAME];
  const refreshToken = rawRt ? decryptCookieValue(RT_COOKIE_NAME, rawRt, cfg.sessionSecret) : null;
  if (!refreshToken) {
    if (rawRt) clearRtCookie();
    sendErrorJson(res, 401, 'not_connected');
    return;
  }

  try {
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const tokenRes = await fetchWithTimeout(
      fetchImpl,
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      },
      12000,
    );

    let data: {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      error?: string;
    } = {};
    try {
      data = (await tokenRes.json()) as typeof data;
    } catch {
      data = {};
    }

    if (!tokenRes.ok) {
      if (data.error === 'invalid_grant') {
        console.warn('[drive/token] invalid_grant');
        clearRtCookie();
        sendErrorJson(res, 401, 'reauth_required');
        return;
      }
      console.error('[drive/token] upstream_http_' + tokenRes.status);
      sendErrorJson(res, 502, 'upstream');
      return;
    }

    if (!data.access_token || typeof data.access_token !== 'string') {
      console.error('[drive/token] upstream_missing_access_token');
      sendErrorJson(res, 502, 'upstream');
      return;
    }

    const nextRefresh =
      typeof data.refresh_token === 'string' && data.refresh_token.trim()
        ? data.refresh_token.trim()
        : refreshToken;
    const encryptedNext = encryptCookieValue(RT_COOKIE_NAME, nextRefresh, cfg.sessionSecret);
    appendSetCookie(
      res,
      formatSetCookie(RT_COOKIE_NAME, encryptedNext, {
        maxAge: RT_COOKIE_MAX_AGE,
        path: '/api/drive',
        secure,
      }),
    );

    sendJson(res, 200, {
      access_token: data.access_token,
      expires_in: Number(data.expires_in) > 0 ? Number(data.expires_in) : 3600,
    });
  } catch {
    console.error('[drive/token] upstream_network');
    sendErrorJson(res, 502, 'upstream');
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleDriveToken(req, res);
}
