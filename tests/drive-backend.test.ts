import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DRIVE_FILE_SCOPE,
  RT_COOKIE_NAME,
  TX_COOKIE_NAME,
  constantTimeEqual,
  createPkcePair,
  decryptCookieValue,
  encryptCookieValue,
  getDriveOAuthConfig,
  sanitizeReturnTo,
  type TxPayload,
} from '../api/_lib/driveOAuth.ts';
import { handleDriveStart } from '../api/drive/start.ts';
import { handleDriveCallback } from '../api/drive/callback.ts';
import { handleDriveToken } from '../api/drive/token.ts';
import { handleDriveDisconnect } from '../api/drive/disconnect.ts';
import { handleDriveStatus } from '../api/drive/status.ts';

const TEST_ENV: NodeJS.ProcessEnv = {
  GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-client-secret-value',
  SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
  ALLOWED_ORIGINS: 'https://truyen-thua.vercel.app,https://staging.truyen-thua.vercel.app',
};

function makeReq(opts: {
  method: string;
  url: string;
  headers?: Record<string, string>;
}): IncomingMessage {
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.headers || {})) {
    headers[k.toLowerCase()] = v;
  }
  return {
    method: opts.method,
    url: opts.url,
    headers,
  } as unknown as IncomingMessage;
}

function makeRes() {
  const headers = new Map<string, string | string[]>();
  let body = '';
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string | string[]) {
      headers.set(name.toLowerCase(), value);
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    end(chunk?: string | Buffer) {
      if (chunk) body += chunk.toString();
    },
  };
  return {
    res: res as unknown as ServerResponse,
    headers,
    getBody: () => body,
    getJson: () => JSON.parse(body || '{}') as Record<string, unknown>,
    getSetCookies: () => {
      const sc = headers.get('set-cookie');
      if (!sc) return [];
      return Array.isArray(sc) ? sc : [sc];
    },
  };
}

function extractCookiePair(setCookieStr: string): string {
  return setCookieStr.split(';')[0] || '';
}

async function runTests(): Promise<void> {
  // 1. Cấu hình biến môi trường & SESSION_SECRET >= 32
  assert.equal(getDriveOAuthConfig({ ...TEST_ENV, SESSION_SECRET: 'short' }), null);
  assert.equal(getDriveOAuthConfig({ ...TEST_ENV, GOOGLE_CLIENT_SECRET: '' }), null);
  assert.ok(getDriveOAuthConfig(TEST_ENV));

  // 2. Mã hóa/giải mã round-trip, tamper detection, và AAD theo tên cookie
  const enc = encryptCookieValue(RT_COOKIE_NAME, 'refresh-secret-123', TEST_ENV.SESSION_SECRET!);
  assert.equal(decryptCookieValue(RT_COOKIE_NAME, enc, TEST_ENV.SESSION_SECRET!), 'refresh-secret-123');
  assert.equal(decryptCookieValue(TX_COOKIE_NAME, enc, TEST_ENV.SESSION_SECRET!), null, 'AAD mismatch must fail');

  const parts = enc.split('.');
  const lastChar = parts[3].slice(-1);
  const flipped = parts[3].slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');
  assert.equal(
    decryptCookieValue(RT_COOKIE_NAME, `${parts[0]}.${parts[1]}.${parts[2]}.${flipped}`, TEST_ENV.SESSION_SECRET!),
    null,
    'Tampered ciphertext must fail',
  );

  // 3. PKCE S256 chuẩn RFC 7636
  const { verifier, challenge } = createPkcePair();
  const expectedChallenge = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
  assert.equal(challenge, expectedChallenge);
  assert.ok(verifier.length >= 43);

  // 4. constantTimeEqual
  assert.equal(constantTimeEqual('abc123', 'abc123'), true);
  assert.equal(constantTimeEqual('abc123', 'abc124'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);

  // 5. sanitizeReturnTo chống open redirect
  assert.equal(sanitizeReturnTo('/'), '/');
  assert.equal(sanitizeReturnTo('/?a=1&b=2'), '/?a=1&b=2');
  assert.equal(sanitizeReturnTo('//evil.com'), '/');
  assert.equal(sanitizeReturnTo('https://evil.com'), '/');
  assert.equal(sanitizeReturnTo('/\\evil.com'), '/');
  assert.equal(sanitizeReturnTo('/abc\r\ndef'), '/');

  // 6. Status khi chưa cấu hình & đã cấu hình
  {
    const { res, getJson, headers } = makeRes();
    handleDriveStatus(makeReq({ method: 'GET', url: '/api/drive/status', headers: { host: 'truyen-thua.vercel.app' } }), res, {});
    assert.deepEqual(getJson(), { configured: false, connected: false });
    assert.equal(headers.get('cache-control'), 'no-store');
  }
  {
    const { res, getJson } = makeRes();
    handleDriveStatus(
      makeReq({
        method: 'GET',
        url: '/api/drive/status',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: `${RT_COOKIE_NAME}=${encodeURIComponent(enc)}` },
      }),
      res,
      TEST_ENV,
    );
    assert.deepEqual(getJson(), { configured: true, connected: true });
  }

  // 7. Start -> tạo cookie tx + redirect Google đúng tham số
  let capturedTxCookie = '';
  let capturedState = '';
  {
    const { res, headers, getSetCookies } = makeRes();
    handleDriveStart(
      makeReq({
        method: 'GET',
        url: '/api/drive/start?returnTo=%2F%3Ftab%3D1&login_hint=user%40example.com',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https' },
      }),
      res,
      TEST_ENV,
    );
    assert.equal(res.statusCode, 302);
    const loc = new URL(String(headers.get('location')));
    assert.equal(loc.origin + loc.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(loc.searchParams.get('scope'), DRIVE_FILE_SCOPE);
    assert.equal(loc.searchParams.get('access_type'), 'offline');
    assert.equal(loc.searchParams.get('prompt'), 'consent');
    assert.equal(loc.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(loc.searchParams.get('login_hint'), 'user@example.com');
    assert.equal(loc.searchParams.get('redirect_uri'), 'https://truyen-thua.vercel.app/api/drive/callback');
    capturedState = loc.searchParams.get('state') || '';
    const cookies = getSetCookies();
    assert.equal(cookies.length, 1);
    assert.ok(cookies[0].includes('HttpOnly'));
    assert.ok(cookies[0].includes('SameSite=Lax'));
    assert.ok(cookies[0].includes('Secure'));
    assert.ok(cookies[0].includes('Path=/api/drive'));
    capturedTxCookie = extractCookiePair(cookies[0]);
  }

  // 8. Start từ host không hợp lệ -> 403 bad_origin
  {
    const { res, getJson } = makeRes();
    handleDriveStart(
      makeReq({
        method: 'GET',
        url: '/api/drive/start',
        headers: { 'x-forwarded-host': 'evil.example.com', 'x-forwarded-proto': 'https' },
      }),
      res,
      TEST_ENV,
    );
    assert.equal(res.statusCode, 403);
    assert.deepEqual(getJson(), { error: 'bad_origin' });
  }

  // 9. Callback: error=access_denied -> reason=denied & xóa tx cookie
  {
    const { res, headers, getSetCookies } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: `/api/drive/callback?error=access_denied&state=${encodeURIComponent(capturedState)}`,
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: capturedTxCookie },
      }),
      res,
      { env: TEST_ENV },
    );
    assert.equal(res.statusCode, 302);
    const loc = new URL(String(headers.get('location')));
    assert.equal(loc.searchParams.get('drive'), 'error');
    assert.equal(loc.searchParams.get('reason'), 'denied');
    assert.ok(getSetCookies().some((c) => c.startsWith(`${TX_COOKIE_NAME}=;`) && c.includes('Max-Age=0')));
  }

  // 10. Callback: state sai -> reason=state
  {
    const { res, headers } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: '/api/drive/callback?code=abc&state=wrong-state',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: capturedTxCookie },
      }),
      res,
      { env: TEST_ENV },
    );
    assert.equal(res.statusCode, 302);
    const loc = new URL(String(headers.get('location')));
    assert.equal(loc.searchParams.get('reason'), 'state');
  }

  // 11. Callback: tx hết hạn -> reason=state
  {
    const expiredTx: TxPayload = { state: 's1', verifier: 'v1', returnTo: '/', exp: Date.now() - 1000 };
    const expiredCookie = `${TX_COOKIE_NAME}=${encodeURIComponent(encryptCookieValue(TX_COOKIE_NAME, JSON.stringify(expiredTx), TEST_ENV.SESSION_SECRET!))}`;
    const { res, headers } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: '/api/drive/callback?code=abc&state=s1',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: expiredCookie },
      }),
      res,
      { env: TEST_ENV },
    );
    assert.equal(new URL(String(headers.get('location'))).searchParams.get('reason'), 'state');
  }

  // 12. Callback: thiếu scope drive.file -> reason=scope
  {
    const { res, headers } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: `/api/drive/callback?code=authcode&state=${encodeURIComponent(capturedState)}`,
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: capturedTxCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ access_token: 'at', refresh_token: 'rt', scope: 'openid' }), { status: 200 }),
      },
    );
    assert.equal(new URL(String(headers.get('location'))).searchParams.get('reason'), 'scope');
  }

  // 13. Callback: thiếu refresh_token -> reason=no_refresh
  {
    const { res, headers } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: `/api/drive/callback?code=authcode&state=${encodeURIComponent(capturedState)}`,
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: capturedTxCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ access_token: 'at', scope: DRIVE_FILE_SCOPE }), { status: 200 }),
      },
    );
    assert.equal(new URL(String(headers.get('location'))).searchParams.get('reason'), 'no_refresh');
  }

  // 14. Callback: thành công -> ghi tt_gd_rt & redirect ?drive=connected
  let validRtCookie = '';
  {
    const { res, headers, getSetCookies } = makeRes();
    await handleDriveCallback(
      makeReq({
        method: 'GET',
        url: `/api/drive/callback?code=authcode&state=${encodeURIComponent(capturedState)}`,
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', cookie: capturedTxCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () =>
          new Response(JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-secret-1', scope: DRIVE_FILE_SCOPE }), { status: 200 }),
      },
    );
    assert.equal(res.statusCode, 302);
    const loc = new URL(String(headers.get('location')));
    assert.equal(loc.searchParams.get('drive'), 'connected');
    assert.equal(loc.searchParams.get('tab'), '1');
    const rtSet = getSetCookies().find((c) => c.startsWith(`${RT_COOKIE_NAME}=`));
    assert.ok(rtSet && !rtSet.includes('Max-Age=0'));
    validRtCookie = extractCookiePair(rtSet);
  }

  // 15. Token CSRF: thiếu header, origin lạ, Sec-Fetch-Site cross-site -> 403
  const badHeaderCases: Array<Record<string, string>> = [
    { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', origin: 'https://truyen-thua.vercel.app', cookie: validRtCookie },
    { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://evil.com', cookie: validRtCookie },
    { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app', 'sec-fetch-site': 'cross-site', cookie: validRtCookie },
  ];
  for (const badHeaders of badHeaderCases) {
    const { res, getJson } = makeRes();
    await handleDriveToken(makeReq({ method: 'POST', url: '/api/drive/token', headers: badHeaders }), res, { env: TEST_ENV });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(getJson(), { error: 'bad_origin' });
  }

  // 16. Token: không có cookie -> 401 not_connected
  {
    const { res, getJson } = makeRes();
    await handleDriveToken(
      makeReq({
        method: 'POST',
        url: '/api/drive/token',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app' },
      }),
      res,
      { env: TEST_ENV },
    );
    assert.equal(res.statusCode, 401);
    assert.deepEqual(getJson(), { error: 'not_connected' });
  }

  // 17. Token: lỗi tạm thời upstream -> 502 upstream và KHÔNG xóa cookie
  {
    const { res, getJson, getSetCookies } = makeRes();
    await handleDriveToken(
      makeReq({
        method: 'POST',
        url: '/api/drive/token',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app', cookie: validRtCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ error: 'temporarily_unavailable' }), { status: 503 }),
      },
    );
    assert.equal(res.statusCode, 502);
    assert.deepEqual(getJson(), { error: 'upstream' });
    assert.equal(getSetCookies().length, 0, 'Temporary upstream error must not clear cookie');
  }

  // 18. Token: invalid_grant -> 401 reauth_required và XÓA cookie
  {
    const { res, getJson, getSetCookies } = makeRes();
    await handleDriveToken(
      makeReq({
        method: 'POST',
        url: '/api/drive/token',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app', cookie: validRtCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
      },
    );
    assert.equal(res.statusCode, 401);
    assert.deepEqual(getJson(), { error: 'reauth_required' });
    assert.ok(getSetCookies().some((c) => c.startsWith(`${RT_COOKIE_NAME}=;`) && c.includes('Max-Age=0')));
  }

  // 19. Token: thành công -> 200 { access_token, expires_in } + gia hạn cookie
  {
    const { res, getJson, getSetCookies } = makeRes();
    await handleDriveToken(
      makeReq({
        method: 'POST',
        url: '/api/drive/token',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app', cookie: validRtCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async () => new Response(JSON.stringify({ access_token: 'fresh-at', expires_in: 3599 }), { status: 200 }),
      },
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(getJson(), { access_token: 'fresh-at', expires_in: 3599 });
    assert.ok(getSetCookies().some((c) => c.startsWith(`${RT_COOKIE_NAME}=`) && !c.includes('Max-Age=0')));
  }

  // 20. Disconnect -> gọi revoke và xóa cookie
  {
    let revokedBody = '';
    const { res, getJson, getSetCookies } = makeRes();
    await handleDriveDisconnect(
      makeReq({
        method: 'POST',
        url: '/api/drive/disconnect',
        headers: { 'x-forwarded-host': 'truyen-thua.vercel.app', 'x-forwarded-proto': 'https', 'x-truyen-thua': '1', origin: 'https://truyen-thua.vercel.app', cookie: validRtCookie },
      }),
      res,
      {
        env: TEST_ENV,
        fetchImpl: async (_url, init) => {
          revokedBody = String(init?.body || '');
          return new Response('', { status: 200 });
        },
      },
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(getJson(), { ok: true });
    assert.equal(revokedBody, 'token=rt-secret-1');
    assert.ok(getSetCookies().some((c) => c.startsWith(`${RT_COOKIE_NAME}=;`) && c.includes('Max-Age=0')));
  }

  console.log('ALL 20 BACKEND DRIVE OAUTH TESTS PASSED');
}

void runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
