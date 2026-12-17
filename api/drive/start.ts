import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  TX_COOKIE_MAX_AGE,
  TX_COOKIE_NAME,
  DRIVE_FILE_SCOPE,
  appendSetCookie,
  createOAuthState,
  createPkcePair,
  encryptCookieValue,
  formatSetCookie,
  getDriveOAuthConfig,
  getRequestUrl,
  resolveAllowedRequestOrigin,
  sanitizeLoginHint,
  sanitizeReturnTo,
  sendErrorJson,
  sendRedirect,
  shouldUseSecureCookie,
  type TxPayload,
} from '../_lib/driveOAuth.ts';

export function handleDriveStart(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendErrorJson(res, 405, 'method_not_allowed');
    return;
  }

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

  const reqUrl = getRequestUrl(req);
  const returnTo = sanitizeReturnTo(reqUrl.searchParams.get('returnTo'));
  const loginHint = sanitizeLoginHint(reqUrl.searchParams.get('login_hint'));

  const state = createOAuthState();
  const { verifier, challenge } = createPkcePair();
  const txPayload: TxPayload = {
    state,
    verifier,
    returnTo,
    exp: Date.now() + TX_COOKIE_MAX_AGE * 1000,
  };

  const encryptedTx = encryptCookieValue(TX_COOKIE_NAME, JSON.stringify(txPayload), cfg.sessionSecret);
  appendSetCookie(
    res,
    formatSetCookie(TX_COOKIE_NAME, encryptedTx, {
      maxAge: TX_COOKIE_MAX_AGE,
      path: '/api/drive',
      secure: shouldUseSecureCookie(origin, req),
    }),
  );

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', `${origin}/api/drive/callback`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', DRIVE_FILE_SCOPE);
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'select_account consent');
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  if (loginHint) {
    authUrl.searchParams.set('login_hint', loginHint);
  }

  sendRedirect(res, authUrl.toString());
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  handleDriveStart(req, res);
}
