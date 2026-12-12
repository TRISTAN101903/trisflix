import { Router } from 'express';
import { z } from 'zod';
import { all, one, run } from '../db/connection.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { COLS, getMovieRow, hydrate, type MovieRow } from '../services/movies.js';

const router = Router();
router.use('/me', requireAuth);

router.get('/me/bookmarks', (req: AuthedRequest, res) => {
  const rows = all<MovieRow>(
    `SELECT ${COLS} FROM bookmarks b JOIN movies m ON m.id = b.movie_id
     WHERE b.user_id = ? AND m.unplayable = 0 ORDER BY b.created_at DESC, m.title`,
    [req.user!.sub],
  );
  const items = hydrate(rows);
  res.json({ items, ids: items.map((m) => m.id) });
});

router.put('/me/bookmarks/:movieId', (req: AuthedRequest, res) => {
  if (!getMovieRow(req.params.movieId)) {
    res.status(404).json({ error: 'Không tìm thấy phim này.' });
    return;
  }
  run('INSERT OR IGNORE INTO bookmarks (user_id, movie_id) VALUES (?, ?)', [req.user!.sub, req.params.movieId]);
  res.json({ ok: true });
});

router.delete('/me/bookmarks/:movieId', (req: AuthedRequest, res) => {
  run('DELETE FROM bookmarks WHERE user_id = ? AND movie_id = ?', [req.user!.sub, req.params.movieId]);
  res.json({ ok: true });
});

interface HistRow extends MovieRow {
  position_sec: number;
  duration_sec: number;
  updated_at: string;
}

function withProgress(rows: HistRow[]) {
  const movies = hydrate(rows);
  return movies.map((m, i) => ({
    ...m,
    progress: { position: rows[i].position_sec, duration: rows[i].duration_sec },
    watchedAt: rows[i].updated_at,
  }));
}

router.get('/me/history', (req: AuthedRequest, res) => {
  const rows = all<HistRow>(
    `SELECT ${COLS}, h.position_sec, h.duration_sec, h.updated_at FROM history h JOIN movies m ON m.id = h.movie_id
     WHERE h.user_id = ? AND m.unplayable = 0 ORDER BY h.updated_at DESC LIMIT 100`,
    [req.user!.sub],
  );
  res.json({ items: withProgress(rows) });
});

router.get('/me/continue', (req: AuthedRequest, res) => {
  const rows = all<HistRow>(
    `SELECT ${COLS}, h.position_sec, h.duration_sec, h.updated_at FROM history h JOIN movies m ON m.id = h.movie_id
     WHERE h.user_id = ? AND m.unplayable = 0 AND h.position_sec > 5
       AND (h.duration_sec <= 0 OR h.position_sec / h.duration_sec < 0.95)
     ORDER BY h.updated_at DESC LIMIT 20`,
    [req.user!.sub],
  );
  res.json({ items: withProgress(rows) });
});

const progressSchema = z.object({
  position: z.number().min(0).max(100000),
  duration: z.number().min(0).max(100000),
});

router.put('/me/history/:movieId', (req: AuthedRequest, res) => {
  const parsed = progressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dữ liệu tiến độ không hợp lệ.' });
    return;
  }
  if (!one('SELECT 1 AS x FROM movies WHERE id = ?', [req.params.movieId])) {
    res.status(404).json({ error: 'Không tìm thấy phim này.' });
    return;
  }
  run(
    `INSERT INTO history (user_id, movie_id, position_sec, duration_sec, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, movie_id) DO UPDATE SET position_sec = excluded.position_sec,
       duration_sec = excluded.duration_sec, updated_at = datetime('now')`,
    [req.user!.sub, req.params.movieId, parsed.data.position, parsed.data.duration],
  );
  res.json({ ok: true });
});

router.delete('/me/history/:movieId', (req: AuthedRequest, res) => {
  run('DELETE FROM history WHERE user_id = ? AND movie_id = ?', [req.user!.sub, req.params.movieId]);
  res.json({ ok: true });
});

router.delete('/me/history', (req: AuthedRequest, res) => {
  run('DELETE FROM history WHERE user_id = ?', [req.user!.sub]);
  res.json({ ok: true });
});

export default router;
