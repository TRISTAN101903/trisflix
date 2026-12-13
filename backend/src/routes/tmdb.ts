import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { ensureTmdbMovie, fetchTmdbDetail, fetchTmdbList, searchTmdb, tmdbEnabled, type TmdbListKind, type TmdbPage } from '../catalog/tmdb.js';
import { getMovieRow, hydrate, moviesByIds } from '../services/movies.js';

/**
 * API phim từ TMDB, chạy qua backend: token TMDB nằm trong biến môi trường của máy chủ,
 * trình duyệt chỉ gọi /api/tmdb/... và không bao giờ nhìn thấy token.
 */
const router = Router();

// Giới hạn: 60 lần / phút / IP
const hits = new Map<string, { n: number; reset: number }>();
function limiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || 'x';
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) hits.set(ip, { n: 1, reset: now + 60 * 1000 });
  else if (++h.n > 60) {
    res.status(429).json({ error: 'Bạn gọi quá nhanh, hãy đợi một chút rồi thử lại.' });
    return;
  }
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}, 5 * 60 * 1000).unref();

router.use(limiter);
router.use((_req, res, next) => {
  if (!tmdbEnabled()) {
    res.status(503).json({ error: 'TMDB chưa được cấu hình (thiếu TMDB_READ_ACCESS_TOKEN trên máy chủ).' });
    return;
  }
  next();
});

function pageOf(req: Request): number {
  const n = Number(req.query.page);
  return Number.isFinite(n) && n >= 1 ? Math.min(500, Math.floor(n)) : 1;
}

function send(res: Response, p: TmdbPage) {
  res.json({ items: moviesByIds(p.ids), page: p.page, pages: p.totalPages, total: p.totalResults });
}

function fail(res: Response, err: unknown) {
  console.warn('[TRISFLIX] Lỗi TMDB:', (err as Error).message);
  res.status(502).json({ error: 'Chưa kết nối được TMDB, hãy thử lại sau ít phút.' });
}

router.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) {
    res.status(400).json({ error: 'Từ khóa cần ít nhất 2 ký tự.' });
    return;
  }
  try {
    send(res, await searchTmdb(q, pageOf(req)));
  } catch (err) {
    fail(res, err);
  }
});

const LISTS: [string, TmdbListKind][] = [
  ['trending', 'trending'],
  ['popular', 'popular'],
  ['now-playing', 'now-playing'],
  ['upcoming', 'upcoming'],
  ['top-rated', 'top-rated'],
];
for (const [path, kind] of LISTS) {
  router.get(`/${path}`, async (req, res) => {
    try {
      const win = req.query.window === 'day' ? 'day' : 'week';
      send(res, await fetchTmdbList(kind, pageOf(req), win));
    } catch (err) {
      fail(res, err);
    }
  });
}

/** Chi tiết + diễn viên (credits) + video, theo mã phim TMDB. */
router.get('/movie/:tmdbId', async (req, res) => {
  if (!/^\d{1,9}$/.test(req.params.tmdbId)) {
    res.status(400).json({ error: 'Mã phim TMDB không hợp lệ.' });
    return;
  }
  try {
    const id = await ensureTmdbMovie(Number(req.params.tmdbId));
    if (!id) {
      res.status(404).json({ error: 'Không tìm thấy phim này trên TMDB.' });
      return;
    }
    await fetchTmdbDetail(id);
    const row = getMovieRow(id);
    if (!row) {
      res.status(404).json({ error: 'Không tìm thấy phim này.' });
      return;
    }
    res.json({ movie: hydrate([row], true)[0] });
  } catch (err) {
    if ((err as Error).message.includes('HTTP 404')) {
      res.status(404).json({ error: 'Không tìm thấy phim này trên TMDB.' });
      return;
    }
    fail(res, err);
  }
});

export default router;
