import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/apiApp.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createApiApp();

  // =========================================================================
  // STATIC UPLOADS (LOCAL PREVIEW) + VITE DEV MIDDLEWARE / PRODUCTION DIST
  // =========================================================================
  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), 'public', 'uploads'), { maxAge: '30d' }),
  );

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in preview */',
          )
          .replace(
            'this.transport.send(payload).catch((err) => {\n\t\t\tthis.logger.error(err);\n\t\t});',
            'this.transport.send(payload).catch((err) => {\n\t\t\tif (!(err instanceof SendBeforeConnectError)) this.logger.error(err);\n\t\t});',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(code);
      } catch {
        next();
      }
    });
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send('export default function registerDevSW() {}\n');
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Orga platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
