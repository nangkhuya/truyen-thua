import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  RT_COOKIE_MAX_AGE,
  RT_COOKIE_NAME,
  TX_COOKIE_NAME,
  appendSetCookie,
  buildReturnUrl,
  constantTimeEqual,
  decryptCookieValue,
  encryptCookieValue,
  fetchWithTimeout,
  formatSetCookie,
  getDriveOAuthConfig,
  getRequestUrl,
  hasDriveFileScope,
  parseCookies,
  resolveAllowedRequestOrigin,
  sanitizeReturnTo,
  sendErrorJson,
  sendRedirect,
  shouldUseSecureCookie,
  type CallbackErrorReason,
  type FetchLike,
  type TxPayload,
} from '../_lib/driveOAuth.ts';

export async function handleDriveCallback(
  req: IncomingMessage,
  res: ServerResponse,
  options: { env?: NodeJS.ProcessEnv; fetchImpl?: FetchLike } = {},
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendErrorJson(res, 405, 'method_not_allowed');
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
  if (!origin) {
    sendErrorJson(res, 403, 'bad_origin');
    return;
  }

  const secure = shouldUseSecureCookie(origin, req);
  const cookies = parseCookies(req);
  const rawTx = cookies[TX_COOKIE_NAME];

  // Luôn xóa cookie giao dịch tạm sau khi callback được gọi
  appendSetCookie(
    res,
    formatSetCookie(TX_COOKIE_NAME, '', {
      maxAge: 0,
      path: '/api/drive',
      secure,
    }),
  );

  let tx: TxPayload | null = null;
  if (rawTx) {
    const decrypted = decryptCookieValue(TX_COOKIE_NAME, rawTx, cfg.sessionSecret);
    if (decrypted) {
      try {
        const parsed = JSON.parse(decrypted) as Partial<TxPayload>;
        if (
          typeof parsed.state === 'string' &&
          typeof parsed.verifier === 'string' &&
          typeof parsed.exp === 'number'
        ) {
          tx = {
            state: parsed.state,
            verifier: parsed.verifier,
            returnTo: sanitizeReturnTo(parsed.returnTo),
            exp: parsed.exp,
          };
        }
      } catch {
        tx = null;
      }
    }
  }

  const safeReturnTo = sanitizeReturnTo(tx?.returnTo);
  const fail = (reason: CallbackErrorReason): void => {
    sendRedirect(res, buildReturnUrl(origin, safeReturnTo, { drive: 'error', reason }));
  };

  const reqUrl = getRequestUrl(req);
  const googleError = reqUrl.searchParams.get('error');
  if (googleError) {
    console.warn('[drive/callback] oauth_denied');
    fail('denied');
    return;
  }

  const queryState = reqUrl.searchParams.get('state') || '';
  const code = reqUrl.searchParams.get('code') || '';
  if (!tx || Date.now() > tx.exp || !queryState || !constantTimeEqual(queryState, tx.state) || !code) {
    console.warn('[drive/callback] invalid_state');
    fail('state');
    return;
  }

  let tokenPayload: {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    error?: string;
  };
  try {
    const params = new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: `${origin}/api/drive/callback`,
      grant_type: 'authorization_code',
      code_verifier: tx.verifier,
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
    if (!tokenRes.ok) {
      console.error('[drive/callback] exchange_http_' + tokenRes.status);
      fail('exchange');
      return;
    }
    tokenPayload = (await tokenRes.json()) as typeof tokenPayload;
  } catch {
    console.error('[drive/callback] exchange_network');
    fail('exchange');
    return;
  }

  if (!hasDriveFileScope(tokenPayload?.scope)) {
    console.warn('[drive/callback] missing_scope');
    fail('scope');
    return;
  }

  const refreshToken = typeof tokenPayload?.refresh_token === 'string' ? tokenPayload.refresh_token.trim() : '';
  if (!refreshToken) {
    console.warn('[drive/callback] missing_refresh_token');
    fail('no_refresh');
    return;
  }

  const encryptedRt = encryptCookieValue(RT_COOKIE_NAME, refreshToken, cfg.sessionSecret);
  appendSetCookie(
    res,
    formatSetCookie(RT_COOKIE_NAME, encryptedRt, {
      maxAge: RT_COOKIE_MAX_AGE,
      path: '/api/drive',
      secure,
    }),
  );

  sendRedirect(res, buildReturnUrl(origin, safeReturnTo, { drive: 'connected' }));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleDriveCallback(req, res);
}
