import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { APP_VERSION_META } from './src/version.ts';

import { handleDriveStart } from './api/drive/start.ts';
import { handleDriveCallback } from './api/drive/callback.ts';
import { handleDriveToken } from './api/drive/token.ts';
import { handleDriveDisconnect } from './api/drive/disconnect.ts';
import { handleDriveStatus } from './api/drive/status.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const distHtml = path.join(__dirname, 'dist', 'index.html');
const rootHtml = path.join(__dirname, 'index.html');
const targetHtml = isProd && fs.existsSync(distHtml) ? distHtml : rootHtml;
const appMetaScript = `<script id="tt-app-meta">window.__APP_META__=${JSON.stringify(APP_VERSION_META).replace(/<\//g, '<\\/')};</script>`;

function renderHtml(): string {
  const html = fs.readFileSync(targetHtml, 'utf8');
  if (html.includes('<!--APP_META-->')) {
    return html.replace('<!--APP_META-->', appMetaScript);
  }
  return html;
}

const swTemplatePath = isProd && fs.existsSync(path.join(__dirname, 'dist', 'sw.js'))
  ? path.join(__dirname, 'dist', 'sw.js')
  : path.join(__dirname, 'public', 'sw.js');

app.get('/sw.js', (_req, res) => {
  if (!fs.existsSync(swTemplatePath)) {
    res.status(404).end();
    return;
  }
  const source = fs.readFileSync(swTemplatePath, 'utf8').replaceAll('__SW_VERSION__', APP_VERSION_META.version);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  res.send(source);
});

app.get('/manifest.webmanifest', (_req, res) => {
  const manifestPath = isProd && fs.existsSync(path.join(__dirname, 'dist', 'manifest.webmanifest'))
    ? path.join(__dirname, 'dist', 'manifest.webmanifest')
    : path.join(__dirname, 'public', 'manifest.webmanifest');
  if (!fs.existsSync(manifestPath)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(fs.readFileSync(manifestPath, 'utf8'));
});

if (isProd && fs.existsSync(path.join(__dirname, 'dist'))) {
  app.use(express.static(path.join(__dirname, 'dist'), { index: false }));
}

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.all('/api/drive/start', (req, res) => handleDriveStart(req, res));
app.all('/api/drive/callback', (req, res) => { void handleDriveCallback(req, res); });
app.all('/api/drive/token', (req, res) => { void handleDriveToken(req, res); });
app.all('/api/drive/disconnect', (req, res) => { void handleDriveDisconnect(req, res); });
app.all('/api/drive/status', (req, res) => handleDriveStatus(req, res));

app.get('/', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(renderHtml());
});

const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|cjs|ts|tsx|jsx|css|map|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|wav|mp3|mp4|webm|json|webmanifest|xml|txt)$/i;
const NON_DOC_FETCH_DEST = new Set([
  'script',
  'worker',
  'sharedworker',
  'serviceworker',
  'style',
  'image',
  'font',
  'audio',
  'video',
  'manifest',
  'object',
  'embed',
  'track',
]);

app.get('*', (req, res) => {
  const dest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
  const accept = String(req.headers['accept'] || '').toLowerCase();
  const isInternalPath =
    req.path.startsWith('/api/') ||
    req.path.startsWith('/@') ||
    req.path.startsWith('/__') ||
    req.path.startsWith('/assets/') ||
    req.path.startsWith('/node_modules/');
  const isNonHtmlRequest =
    STATIC_ASSET_EXT_RE.test(req.path) ||
    NON_DOC_FETCH_DEST.has(dest) ||
    (accept !== '' && !accept.includes('text/html') && !accept.includes('*/*'));

  if (isInternalPath || isNonHtmlRequest) {
    res.status(404).type('text/plain; charset=utf-8').send('Not Found');
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(renderHtml());
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Static server listening on http://0.0.0.0:${port}`);
});
