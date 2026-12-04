import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const TX_COOKIE_NAME = 'tt_gd_tx';
export const RT_COOKIE_NAME = 'tt_gd_rt';
export const TX_COOKIE_MAX_AGE = 600; // 10 phút
export const RT_COOKIE_MAX_AGE = 180 * 24 * 60 * 60; // 180 ngày

const DEFAULT_ALLOWED_ORIGIN = 'https://truyen-thua.vercel.app';
const APP_COOKIE_SALT = Buffer.from('truyen-thua-tong-mon-gdrive-oauth-salt-v1', 'utf8');
const APP_COOKIE_INFO = Buffer.from('cookie-v1', 'utf8');
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export type CallbackErrorReason = 'denied' | 'state' | 'exchange' | 'scope' | 'no_refresh' | 'config';

export interface DriveOAuthConfig {
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  allowedOrigins: string[];
}

export interface TxPayload {
  state: string;
  verifier: string;
  returnTo: string;
  exp: number;
}

export type FetchLike = typeof fetch;

export function parseAllowedOrigins(raw?: string): string[] {
  const source = raw && raw.trim() ? raw : DEFAULT_ALLOWED_ORIGIN;
  const out: string[] = [];
  for (const part of source.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      if (!out.includes(parsed.origin)) out.push(parsed.origin);
    } catch {
      // Bỏ qua giá trị không hợp lệ
    }
  }
  return out.length ? out : [DEFAULT_ALLOWED_ORIGIN];
}

export function getDriveOAuthConfig(env: NodeJS.ProcessEnv = process.env): DriveOAuthConfig | null {
  const clientId = String(env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || '').trim();
  const sessionSecret = String(env.SESSION_SECRET || '');
  if (!clientId || !clientSecret || sessionSecret.length < 32) {
    return null;
  }
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  if (!allowedOrigins.length) return null;
  return { clientId, clientSecret, sessionSecret, allowedOrigins };
}

export function getSingleHeader(req: IncomingMessage, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveAllowedRequestOrigin(req: IncomingMessage, allowedOrigins: string[]): string | null {
  const fwdHost = getSingleHeader(req, 'x-forwarded-host').split(',')[0]?.trim() || '';
  const rawHost = fwdHost || getSingleHeader(req, 'host').split(',')[0]?.trim() || '';
  if (!rawHost || /[@/?#\s\\]/.test(rawHost)) return null;

  const fwdProto = getSingleHeader(req, 'x-forwarded-proto').split(',')[0]?.trim().toLowerCase() || '';
  let proto = fwdProto;
  if (!proto) {
    const isLocal = /^localhost(?::\d+)?$/i.test(rawHost) || /^127\.0\.0\.1(?::\d+)?$/.test(rawHost);
    proto = isLocal ? 'http' : 'https';
  }
  if (proto !== 'https' && proto !== 'http') return null;

  try {
    const candidate = new URL(`${proto}://${rawHost}`).origin;
    return allowedOrigins.includes(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function verifyCsrfForPost(
  req: IncomingMessage,
  allowedOrigins: string[],
  resolvedOrigin: string | null,
): boolean {
  if (!resolvedOrigin) return false;
  if (getSingleHeader(req, 'x-truyen-thua') !== '1') return false;

  const secFetchSite = getSingleHeader(req, 'sec-fetch-site').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false;
  }

  const originHeader = getSingleHeader(req, 'origin');
  if (originHeader) {
    try {
      const normalized = new URL(originHeader).origin;
      return allowedOrigins.includes(normalized) && normalized === resolvedOrigin;
    } catch {
      return false;
    }
  }

  return secFetchSite === 'same-origin';
}

export function enforceBodyLimit(req: IncomingMessage, maxBytes = 4096): boolean {
  const lenHeader = getSingleHeader(req, 'content-length');
  if (!lenHeader) return true;
  const len = Number(lenHeader);
  return Number.isFinite(len) && len >= 0 && len <= maxBytes;
}

export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/';
  if (!raw || raw.length > 512) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (raw.includes('\\') || raw.includes('://')) return '/';
  if (/[\u0000-\u001F\u007F]/.test(raw)) return '/';
  try {
    const parsed = new URL(raw, 'https://truyen-thua.invalid');
    if (parsed.origin !== 'https://truyen-thua.invalid') return '/';
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return '/';
  }
}

export function sanitizeLoginHint(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254 || !EMAIL_RE.test(trimmed)) return null;
  return trimmed;
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
  return { verifier, challenge };
}

export function createOAuthState(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return a.length === b.length && crypto.timingSafeEqual(hashA, hashB);
}

function deriveCookieKey(sessionSecret: string): Buffer {
  const derived = crypto.hkdfSync(
    'sha256',
    Buffer.from(sessionSecret, 'utf8'),
    APP_COOKIE_SALT,
    APP_COOKIE_INFO,
    32,
  );
  return Buffer.from(derived);
}

export function encryptCookieValue(cookieName: string, plaintext: string, sessionSecret: string): string {
  const key = deriveCookieKey(sessionSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(cookieName, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptCookieValue(cookieName: string, token: string, sessionSecret: string): string | null {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || !ciphertext.length) return null;
    const key = deriveCookieKey(sessionSecret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(cookieName, 'utf8'));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const raw = getSingleHeader(req, 'cookie');
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(val);
    } catch {
      out[name] = val;
    }
  }
  return out;
}

export function formatSetCookie(
  name: string,
  value: string,
  options: {
    maxAge: number;
    path: string;
    secure: boolean;
  },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${Math.max(0, Math.floor(options.maxAge))}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function shouldUseSecureCookie(origin: string | null, req: IncomingMessage): boolean {
  if (origin) return origin.startsWith('https://');
  const proto = getSingleHeader(req, 'x-forwarded-proto').split(',')[0]?.trim().toLowerCase();
  if (proto === 'http') return false;
  return true;
}

export function setSecurityHeaders(res: ServerResponse): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
}

export function appendSetCookie(res: ServerResponse, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieValue);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

export function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  setSecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function sendErrorJson(res: ServerResponse, statusCode: number, code: string): void {
  sendJson(res, statusCode, { error: code });
}

export function sendRedirect(res: ServerResponse, location: string): void {
  setSecurityHeaders(res);
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}

export function getRequestUrl(req: IncomingMessage): URL {
  return new URL(req.url || '/', 'https://truyen-thua.invalid');
}

export function buildReturnUrl(origin: string, returnTo: string, params: Record<string, string>): string {
  const target = new URL(sanitizeReturnTo(returnTo), origin);
  for (const [k, v] of Object.entries(params)) {
    target.searchParams.set(k, v);
  }
  return target.toString();
}

export function hasDriveFileScope(scopeString: unknown): boolean {
  if (typeof scopeString !== 'string' || !scopeString.trim()) return false;
  return scopeString.trim().split(/\s+/).includes(DRIVE_FILE_SCOPE);
}

export async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs = 12000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
