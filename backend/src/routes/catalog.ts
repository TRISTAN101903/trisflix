import { Router } from 'express';
import { one } from '../db/connection.js';
import { resolvePlayable } from '../catalog/archive.js';
import { fetchTmdbDetail } from '../catalog/tmdb.js';
import { optionalAuth, type AuthedRequest } from '../middleware/auth.js';
import { getMovieRow, homeFeed, hydrate, listGenres, listMovies, relatedMovies } from '../services/movies.js';

const router = Router();

router.get('/genres', (_req, res) => {
  res.json({ genres: listGenres() });
});

router.get('/home', (_req, res) => {
  res.json(homeFeed());
});

router.get('/movies', (req, res) => {
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  res.json(
    listMovies({
      q: str(req.query.q),
      genre: str(req.query.genre),
      kind: str(req.query.kind),
      sort: str(req.query.sort),
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 24,
    }),
  );
});

router.get('/movies/:id', optionalAuth, async (req: AuthedRequest, res) => {
  let row = getMovieRow(req.params.id);
  if (!row) {
    res.status(404).json({ error: 'Không tìm thấy phim này.' });
    return;
  }
  if (row.source === 'tmdb') {
    // lần đầu mở: lấy thời lượng + trailer từ TMDB rồi lưu lại
    try {
      await fetchTmdbDetail(row.id);
      row = getMovieRow(row.id) ?? row;
    } catch (err) {
      console.warn('[TRISFLIX] Không lấy được chi tiết TMDB:', (err as Error).message);
    }
  }
  const [movie] = hydrate([row], true);
  let bookmarked = false;
  let progress: { position: number; duration: number } | null = null;
  if (req.user) {
    bookmarked = !!one('SELECT 1 AS x FROM bookmarks WHERE user_id = ? AND movie_id = ?', [req.user.sub, row.id]);
    const h = one<{ position_sec: number; duration_sec: number }>(
      'SELECT position_sec, duration_sec FROM history WHERE user_id = ? AND movie_id = ?',
      [req.user.sub, row.id],
    );
    if (h) progress = { position: h.position_sec, duration: h.duration_sec };
  }
  res.json({ movie, related: relatedMovies(row.id), bookmarked, progress });
});

router.get('/movies/:id/source', async (req, res) => {
  try {
    let row = getMovieRow(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'Không tìm thấy phim này.' });
      return;
    }
    if (row.source === 'tmdb') {
      if (!row.trailer_key) {
        await fetchTmdbDetail(row.id);
        row = getMovieRow(row.id) ?? row;
      }
      if (!row.trailer_key) {
        res.status(404).json({ error: 'Phim này chưa có trailer.' });
        return;
      }
      res.json({ kind: 'youtube', key: row.trailer_key });
      return;
    }
    if (row.source === 'youtube') {
      res.json({ kind: 'youtube', key: row.source_ref });
      return;
    }
    const src = await resolvePlayable(row.id);
    if (!src) {
      res.status(404).json({ error: 'Phim này hiện chưa có bản xem trực tiếp.' });
      return;
    }
    res.json({ kind: 'video', ...src });
  } catch (err) {
    console.warn('[TRISFLIX] Lỗi lấy nguồn phim:', (err as Error).message);
    res.status(502).json({ error: 'Chưa kết nối được kho phim, hãy thử lại sau ít phút.' });
  }
});

export default router;
