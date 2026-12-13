import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { isSyncing } from './catalog/archive.js';
import { movieCount } from './catalog/seed.js';
import { tmdbEnabled } from './catalog/tmdb.js';
import { youtubeEnabled } from './catalog/youtube.js';
import { PROJECT_ROOT } from './config/env.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import meRoutes from './routes/me.js';
import tmdbRoutes from './routes/tmdb.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  // referrerPolicy: YouTube bắt buộc biết trang nhúng, nếu không sẽ báo lỗi 153 (mặc định của helmet là no-referrer)
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false, referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'TRISFLIX', movies: movieCount(), tmdb: tmdbEnabled(), youtube: youtubeEnabled(), syncing: isSyncing(), time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/tmdb', tmdbRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api', meRoutes);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy.' });
  });

  const dist = path.join(PROJECT_ROOT, 'frontend', 'dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(
      express.static(dist, {
        setHeaders(res, file) {
          if (file.endsWith('sw.js') || file.endsWith('index.html') || file.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (file.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[TRISFLIX] Lỗi:', err);
    res.status(500).json({ error: 'Có lỗi xảy ra, hãy thử lại.' });
  });

  return app;
}
