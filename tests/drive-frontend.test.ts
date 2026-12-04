import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  SCOPES,
  buildCleanReturnTo,
  buildDriveStartUrl,
  checkStatus,
  detectDriveEnvironmentFromUA,
  getAccessToken,
  getAuthState,
  getLastError,
  googleSignIn,
  invalidateAccessToken,
  logout,
  parseAuthParams,
  resetAuthStateForTest,
  shouldReuseCachedToken,
} from '../src/gdriveAuth.ts';

function jsonRes(status: number, body: unknown, contentType = 'application/json; charset=utf-8'): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': contentType },
  });
}

async function runTests() {
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  };

  const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const origNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origFetch = globalThis.fetch;

  const restoreGlobals = () => {
    if (origWindowDesc) Object.defineProperty(globalThis, 'window', origWindowDesc);
    else delete (globalThis as Record<string, unknown>).window;
    if (origNavigatorDesc) Object.defineProperty(globalThis, 'navigator', origNavigatorDesc);
    else delete (globalThis as Record<string, unknown>).navigator;
    globalThis.fetch = origFetch;
    resetAuthStateForTest();
  };

  const setBrowserEnv = (opts: {
    ua?: string;
    protocol?: string;
    pathname?: string;
    search?: string;
    standalone?: boolean;
    hasShareData?: boolean;
  } = {}) => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          protocol: opts.protocol ?? 'https:',
          pathname: opts.pathname ?? '/',
          search: opts.search ?? '',
          assign: () => {},
        },
        matchMedia: () => ({ matches: false }),
        ...(opts.hasShareData ? { __TRUYENTHUA_SHARE_DATA__: { test: true } } : {}),
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        userAgent: opts.ua ?? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Safari/537.36',
        ...(opts.standalone ? { standalone: true } : {}),
      },
      configurable: true,
      writable: true,
    });
  };

  try {
    await test('1. SCOPES chỉ giữ đúng 1 scope drive.file', () => {
      assert.deepEqual([...SCOPES], ['https://www.googleapis.com/auth/drive.file']);
    });

    await test('2. parseAuthParams và buildCleanReturnTo lọc sạch drive/reason nhưng giữ param khác', () => {
      const parsed = parseAuthParams('?foo=bar&drive=connected&reason=ok&baz=1');
      assert.equal(parsed.drive, 'connected');
      assert.equal(parsed.reason, 'ok');
      assert.equal(parsed.cleanSearch, '?foo=bar&baz=1');
      assert.equal(buildCleanReturnTo('/app', '?drive=error&reason=denied&tab=2'), '/app?tab=2');
      assert.equal(buildCleanReturnTo('//evil.com', '?drive=connected'), '/');
    });

    await test('3. buildDriveStartUrl tạo URL an toàn kèm login_hint hợp lệ', () => {
      setBrowserEnv({ pathname: '/', search: '?view=tree&drive=error' });
      assert.equal(
        buildDriveStartUrl({ loginHint: 'user@example.com' }),
        '/api/drive/start?returnTo=%2F%3Fview%3Dtree&login_hint=user%40example.com',
      );
      assert.equal(
        buildDriveStartUrl({ loginHint: 'not-an-email' }),
        '/api/drive/start?returnTo=%2F%3Fview%3Dtree',
      );
    });

    await test('4. detectDriveEnvironmentFromUA nhận diện in-app browser, iOS standalone, file:// và share HTML', () => {
      const zalo = detectDriveEnvironmentFromUA('Mozilla/5.0 Zalo/24.0');
      assert.equal(zalo.isInAppBrowser, true);
      assert.equal(zalo.inAppBrowserName, 'Zalo');
      assert.equal(zalo.supportsAuthRedirect, false);

      const fb = detectDriveEnvironmentFromUA('Mozilla/5.0 [FBAN/FBIOS;FBAV/420.0]');
      assert.equal(fb.isInAppBrowser, true);
      assert.equal(fb.inAppBrowserName, 'Facebook');

      const iosPwa = detectDriveEnvironmentFromUA(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        { standalone: true },
      );
      assert.equal(iosPwa.isInAppBrowser, false);
      assert.equal(iosPwa.isStandaloneIos, true);
      assert.equal(iosPwa.supportsAuthRedirect, true);

      const fileEnv = detectDriveEnvironmentFromUA('Mozilla/5.0 Chrome/120', { protocol: 'file:' });
      assert.equal(fileEnv.isFileOrShare, true);
      assert.equal(fileEnv.supportsAuthRedirect, false);

      const shareEnv = detectDriveEnvironmentFromUA('Mozilla/5.0 Chrome/120', { hasShareData: true });
      assert.equal(shareEnv.isFileOrShare, true);
      assert.equal(shareEnv.supportsAuthRedirect, false);
    });

    await test('5. checkStatus xử lý đúng JSON 200, HTML fallback 200 và file://', async () => {
      resetAuthStateForTest();
      setBrowserEnv();
      globalThis.fetch = async () => jsonRes(200, { configured: true, connected: true });
      const ok = await checkStatus();
      assert.equal(ok.serverAvailable, true);
      assert.equal(ok.configured, true);
      assert.equal(ok.connected, true);

      resetAuthStateForTest();
      globalThis.fetch = async () => jsonRes(200, '<!DOCTYPE html><html></html>', 'text/html');
      const spaFallback = await checkStatus();
      assert.equal(spaFallback.serverAvailable, false);
      assert.equal(spaFallback.configured, false);
      assert.equal(spaFallback.connected, false);

      resetAuthStateForTest();
      setBrowserEnv({ protocol: 'file:' });
      let called = false;
      globalThis.fetch = async () => {
        called = true;
        return jsonRes(200, { configured: true, connected: true });
      };
      const fileState = await checkStatus();
      assert.equal(called, false);
      assert.equal(fileState.serverAvailable, false);
    });

    await test('6. getAccessToken giữ trong RAM, gộp các request đồng thời, kiểm tra mốc 60 giây', async () => {
      resetAuthStateForTest();
      setBrowserEnv();
      let tokenCalls = 0;
      let capturedHeaders: Record<string, string> = {};
      globalThis.fetch = async (_input, init) => {
        tokenCalls += 1;
        const h = new Headers(init?.headers);
        capturedHeaders = Object.fromEntries(h.entries());
        await new Promise((r) => setTimeout(r, 15));
        return jsonRes(200, { access_token: `tok-${tokenCalls}`, expires_in: 3600 });
      };

      const results = await Promise.all([
        getAccessToken(),
        getAccessToken(),
        getAccessToken(),
        getAccessToken(),
        getAccessToken(),
      ]);
      assert.deepEqual(results, ['tok-1', 'tok-1', 'tok-1', 'tok-1', 'tok-1']);
      assert.equal(tokenCalls, 1);
      assert.equal(capturedHeaders['x-truyen-thua'], '1');

      const cachedAgain = await getAccessToken();
      assert.equal(cachedAgain, 'tok-1');
      assert.equal(tokenCalls, 1);

      const forced = await getAccessToken(true);
      assert.equal(forced, 'tok-2');
      assert.equal(tokenCalls, 2);

      invalidateAccessToken();
      assert.equal(getAuthState().hasToken, false);

      // Kiểm tra helper ngưỡng làm mới 60 giây
      assert.equal(shouldReuseCachedToken('abc', 100_000, 39_999), true);
      assert.equal(shouldReuseCachedToken('abc', 100_000, 40_000), false);
    });

    await test('7. getAccessToken phân biệt 401 reauth_required với lỗi tạm thời 502', async () => {
      resetAuthStateForTest();
      setBrowserEnv();
      globalThis.fetch = async () => jsonRes(502, { error: 'upstream' });
      const t502 = await getAccessToken();
      assert.equal(t502, null);
      assert.equal(getLastError(), 'temporary');
      assert.equal(getAuthState().needsReauth, false);

      globalThis.fetch = async () => jsonRes(401, { error: 'reauth_required' });
      const t401 = await getAccessToken();
      assert.equal(t401, null);
      assert.equal(getLastError(), 'reauth_required');
      assert.equal(getAuthState().needsReauth, true);
      assert.equal(getAuthState().connected, false);
    });

    await test('8. googleSignIn chuyển hướng toàn trang, chặn trên Zalo WebView và gọi logout đúng header', async () => {
      resetAuthStateForTest();
      setBrowserEnv({ ua: 'Mozilla/5.0 Zalo/24.0' });
      assert.throws(() => googleSignIn(), /Zalo/i);

      setBrowserEnv({ pathname: '/', search: '?drive=error&reason=denied&tree=1' });
      let navigatedTo = '';
      googleSignIn({
        loginHint: 'monk@example.com',
        navigate: (url) => {
          navigatedTo = url;
        },
      });
      assert.equal(navigatedTo, '/api/drive/start?returnTo=%2F%3Ftree%3D1&login_hint=monk%40example.com');

      let disconnectMethod = '';
      let disconnectHeader = '';
      globalThis.fetch = async (_input, init) => {
        disconnectMethod = init?.method || '';
        disconnectHeader = new Headers(init?.headers).get('X-Truyen-Thua') || '';
        return jsonRes(200, { ok: true });
      };
      await logout();
      assert.equal(disconnectMethod, 'POST');
      assert.equal(disconnectHeader, '1');
      assert.equal(getAuthState().connected, false);
    });

    await test('9. Kiểm tra cú pháp script #tt-main và không còn chuỗi Drive/Firebase cũ trong index.html', () => {
      const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      const match = html.match(/<script type="text\/plain" id="tt-main">([\s\S]*?)<\/script>/);
      assert.ok(match && match[1], 'Không tìm thấy #tt-main trong index.html');
      // Kiểm tra cú pháp JS của #tt-main
      assert.doesNotThrow(() => new Function(match[1]));

      const forbidden = [
        'Chờ đăng nhập phiên này',
        'Chờ kết nối phiên này',
        'Phiên làm việc mới cần xác nhận lại quyền truy cập Drive',
        'bấm để kết nối phiên này',
        'signInWithPopup',
        'firebase-applet-config',
      ];
      for (const token of forbidden) {
        assert.equal(html.includes(token), false, `index.html vẫn chứa chuỗi cũ: ${token}`);
      }
    });

    await test('10. ttdAux loại trừ truyenthua-gdrive-prefs để không rò email vào IndexedDB aux', () => {
      const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
      const fnMatch = html.match(/function ttdAux\(\)\{[\s\S]*?\n\}/m) || html.match(/function ttdAux\(\)\{[^\n]+\}/);
      assert.ok(fnMatch, 'Không tìm thấy hàm ttdAux trong index.html');

      const lsMap = new Map<string, string>([
        ['truyenthua-v1', '[]'],
        ['truyenthua-lines', '[]'],
        ['truyenthua-gdrive-prefs', JSON.stringify({ autoUpload: true, accountEmail: 'secret@example.com' })],
        ['truyenthua-colors', '{}'],
      ]);
      const sandbox = {
        KEY: 'truyenthua-v1',
        LK: 'truyenthua-lines',
        TT_REV_KEY: 'truyenthua-store-rev',
        localStorage: {
          get length() {
            return lsMap.size;
          },
          key(i: number) {
            return [...lsMap.keys()][i] ?? null;
          },
          getItem(k: string) {
            return lsMap.get(k) ?? null;
          },
        },
        result: null as unknown,
      };
      vm.runInNewContext(`${fnMatch[0]}; result = ttdAux();`, sandbox);
      const aux = sandbox.result as Record<string, string>;
      assert.equal('truyenthua-gdrive-prefs' in aux, false);
      assert.equal(JSON.stringify(aux).includes('secret@example.com'), false);
      assert.equal(aux['truyenthua-colors'], '{}');
    });

    console.log(`\nTất cả ${passed} test frontend đều ĐẠT.`);
  } finally {
    restoreGlobals();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
