import { createApp } from './app.js';
import { syncArchive } from './catalog/archive.js';
import { seedBlender, seedGenres, movieCount, purgeOld } from './catalog/seed.js';
import { syncTmdb, tmdbEnabled } from './catalog/tmdb.js';
import { syncItunes } from './catalog/itunes.js';
import { syncYoutube, youtubeEnabled } from './catalog/youtube.js';
import { env } from './config/env.js';
import { getDb } from './db/connection.js';

function start() {
  getDb();
  seedGenres();
  seedBlender();
  const purged = purgeOld(env.youtubeMinYear, !env.archiveSync);
  if (purged) console.log(`[TRISFLIX] Đã dọn ${purged} phim cũ`);

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[TRISFLIX] Chạy tại http://localhost:${env.port} | ${movieCount()} phim sẵn có`);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') console.error(`[TRISFLIX] Cổng ${env.port} đang bị chiếm bởi bản chạy cũ.`);
    else console.error('[TRISFLIX] Lỗi server:', err);
    process.exit(1);
  });

  const syncAll = async () => {
    void syncItunes()
      .then((s) => console.log(`[TRISFLIX] iTunes xong: +${s.added} phim, ${s.errors} lỗi, tổng ${movieCount()}`))
      .catch((e) => console.warn('[TRISFLIX] Bỏ qua iTunes:', (e as Error).message));
    if (tmdbEnabled()) {
      await syncTmdb()
        .then((s) => console.log(`[TRISFLIX] TMDB xong: +${s.added} phim, ${s.errors} lỗi, tổng ${movieCount()}`))
        .catch((e) => console.warn('[TRISFLIX] Bỏ qua TMDB:', (e as Error).message));
    } else {
      console.log('[TRISFLIX] Chưa có TMDB_READ_ACCESS_TOKEN: chỉ dùng trailer Apple iTunes + YouTube + Blender.');
    }
    if (youtubeEnabled()) {
      await syncYoutube()
        .then((s) => console.log(`[TRISFLIX] YouTube xong: +${s.added} phim, ${s.errors} lỗi, tổng ${movieCount()}`))
        .catch((e) => console.warn('[TRISFLIX] Bỏ qua YouTube:', (e as Error).message));
    }
    if (env.archiveSync) {
      await syncArchive()
        .then((s) => console.log(`[TRISFLIX] Internet Archive xong: +${s.added} phim, ${s.errors} lỗi, tổng ${movieCount()}`))
        .catch((e) => console.warn('[TRISFLIX] Bỏ qua Internet Archive:', (e as Error).message));
    }
  };
  void syncAll();
  setInterval(() => void syncAll(), 24 * 60 * 60 * 1000).unref();
}

start();
