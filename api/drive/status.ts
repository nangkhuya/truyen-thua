import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  RT_COOKIE_NAME,
  decryptCookieValue,
  getDriveOAuthConfig,
  parseCookies,
  resolveAllowedRequestOrigin,
  sendErrorJson,
  sendJson,
} from '../_lib/driveOAuth.js';

export function handleDriveStatus(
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
    sendJson(res, 200, { configured: false, connected: false });
    return;
  }

  const origin = resolveAllowedRequestOrigin(req, cfg.allowedOrigins);
  if (!origin) {
    sendJson(res, 200, { configured: false, connected: false });
    return;
  }

  const cookies = parseCookies(req);
  const rawRt = cookies[RT_COOKIE_NAME];
  const connected = !!(rawRt && decryptCookieValue(RT_COOKIE_NAME, rawRt, cfg.sessionSecret));

  sendJson(res, 200, { configured: true, connected });
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  handleDriveStatus(req, res);
}
