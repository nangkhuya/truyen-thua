import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { APP_VERSION_META } from './src/version.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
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

if (isProd && fs.existsSync(path.join(__dirname, 'dist'))) {
  app.use(express.static(path.join(__dirname, 'dist'), { index: false }));
}

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.get('/', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderHtml());
});

app.get('*', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderHtml());
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Static server listening on http://0.0.0.0:${port}`);
});
