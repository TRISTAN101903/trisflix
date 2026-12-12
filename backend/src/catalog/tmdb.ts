import { env } from '../config/env.js';
import { one, run, transaction } from '../db/connection.js';
import { TMDB_GENRE_MAP } from './genres.js';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const CREDIT = 'Thông tin phim: TMDB (themoviedb.org). Chỉ có trailer, không phải bản phim đầy đủ.';

export function tmdbEnabled(): boolean {
  return !!env.tmdbKey;
}

let syncing = false;
export function isTmdbSyncing(): boolean {
  return syncing;
}

async function tmdb(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const p = new URLSearchParams(params);
  const headers: Record<string, string> = { Accept: 'application/json' };
  // Hỗ trợ cả khóa v3 (api_key) lẫn "API Read Access Token" v4 (bắt đầu bằng eyJ)
  if (env.tmdbKey.startsWith('eyJ')) headers.Authorization = `Bearer ${env.tmdbKey}`;
  else p.set('api_key', env.tmdbKey);
  const res = await fetch(`${API}${path}?${p.toString()}`, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
  return res.json();
}

interface TmdbItem {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  popularity?: number;
  genre_ids?: number[];
  adult?: boolean;
}

function upsert(it: TmdbItem, extraGenre?: string): string | null {
  if (!it || !it.id || it.adult || !it.title || !it.poster_path) return null;
  const id = `tmdb-${it.id}`;
  const y = Number.parseInt((it.release_date || '').slice(0, 4), 10);
  const year = Number.isFinite(y) && y > 1880 ? y : null;
  const poster = `${IMG}/w500${it.poster_path}`;
  const backdrop = it.backdrop_path ? `${IMG}/w1280${it.backdrop_path}` : null;
  run(
    `INSERT INTO movies (id, title, year, overview, poster, backdrop, source, source_ref, popularity, rating, credit)
     VALUES (?, ?, ?, ?, ?, ?, 'tmdb', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, year = excluded.year,
       overview = CASE WHEN excluded.overview <> '' THEN excluded.overview ELSE movies.overview END,
       poster = excluded.poster, backdrop = excluded.backdrop, popularity = excluded.popularity, rating = excluded.rating`,
    [id, it.title, year, (it.overview || '').trim(), poster, backdrop, String(it.id), Math.round((it.popularity || 0) * 2000), it.vote_average || null, CREDIT],
  );
  const genres = new Set<string>();
  for (const g of it.genre_ids || []) if (TMDB_GENRE_MAP[g]) genres.add(TMDB_GENRE_MAP[g]);
  if (extraGenre) genres.add(extraGenre);
  for (const g of genres) run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [id, g]);
  return id;
}

const LISTS = [
  { id: 'tmdb-trending', path: '/trending/movie/week', pages: 2, extra: {} },
  { id: 'tmdb-popular', path: '/movie/popular', pages: 3, extra: {} },
  { id: 'tmdb-top', path: '/movie/top_rated', pages: 3, extra: {} },
  { id: 'tmdb-now', path: '/movie/now_playing', pages: 2, extra: { region: 'VN' } },
];

const DISCOVER: [string, number][] = [
  ['hanh-dong', 28], ['kinh-di', 27], ['vien-tuong', 878], ['hai', 35], ['chinh-kich', 18], ['lang-man', 10749],
  ['hinh-su', 80], ['hoat-hinh', 16], ['gia-tuong', 14], ['gia-dinh', 10751], ['chien-tranh', 10752], ['tai-lieu', 99],
];

export async function syncTmdb(): Promise<{ added: number; errors: number }> {
  if (!tmdbEnabled() || syncing) return { added: 0, errors: 0 };
  syncing = true;
  let added = 0;
  let errors = 0;
  try {
    for (const l of LISTS) {
      for (let page = 1; page <= l.pages; page++) {
        try {
          const data = (await tmdb(l.path, { language: 'vi-VN', page: String(page), ...l.extra })) as { results?: TmdbItem[] };
          transaction(() => {
            (data.results || []).forEach((it, idx) => {
              const id = upsert(it);
              if (!id) return;
              added += 1;
              run('INSERT OR REPLACE INTO movie_lists (movie_id, list_id, rank) VALUES (?, ?, ?)', [id, l.id, (page - 1) * 20 + idx]);
            });
          });
        } catch (err) {
          errors += 1;
          console.warn(`[TRISFLIX] TMDB bỏ qua ${l.id} trang ${page}:`, (err as Error).message);
        }
      }
    }
    for (const [genre, tmdbId] of DISCOVER) {
      for (const page of [1, 2]) {
        try {
          const data = (await tmdb('/discover/movie', {
            language: 'vi-VN',
            sort_by: 'popularity.desc',
            'vote_count.gte': '300',
            with_genres: String(tmdbId),
            page: String(page),
          })) as { results?: TmdbItem[] };
          transaction(() => {
            for (const it of data.results || []) if (upsert(it, genre)) added += 1;
          });
        } catch (err) {
          errors += 1;
          console.warn(`[TRISFLIX] TMDB bỏ qua thể loại ${genre}:`, (err as Error).message);
        }
      }
    }
  } finally {
    syncing = false;
  }
  return { added, errors };
}

interface Video {
  site?: string;
  type?: string;
  key?: string;
  official?: boolean;
  iso_639_1?: string;
}

export function pickTrailer(videos: Video[]): string | null {
  let best: { key: string; score: number } | null = null;
  for (const v of videos) {
    if (v.site !== 'YouTube' || !v.key || !/^[A-Za-z0-9_-]{6,20}$/.test(v.key)) continue;
    if (v.type !== 'Trailer' && v.type !== 'Teaser') continue;
    const score = (v.type === 'Trailer' ? 0 : 10) + (v.official ? 0 : 3) + (v.iso_639_1 === 'vi' ? 0 : 1);
    if (!best || score < best.score) best = { key: v.key, score };
  }
  return best?.key ?? null;
}

/** Lấy thời lượng + trailer (một lần cho mỗi phim), lưu lại để lần sau khỏi gọi. */
export async function fetchTmdbDetail(movieId: string): Promise<void> {
  if (!tmdbEnabled()) return;
  const m = one<{ source: string; source_ref: string; detail_fetched: number; overview: string }>(
    'SELECT source, source_ref, detail_fetched, overview FROM movies WHERE id = ?',
    [movieId],
  );
  if (!m || m.source !== 'tmdb' || m.detail_fetched) return;
  const d = (await tmdb(`/movie/${encodeURIComponent(m.source_ref)}`, {
    language: 'vi-VN',
    append_to_response: 'videos',
    include_video_language: 'vi,en',
  })) as { runtime?: number; overview?: string; videos?: { results?: Video[] } };
  let overview = (d.overview || '').trim();
  if (!overview && !m.overview) {
    try {
      const en = (await tmdb(`/movie/${encodeURIComponent(m.source_ref)}`, { language: 'en-US' })) as { overview?: string };
      overview = (en.overview || '').trim();
    } catch {
      /* bỏ qua */
    }
  }
  const trailer = pickTrailer(d.videos?.results || []);
  run(
    `UPDATE movies SET runtime_min = COALESCE(?, runtime_min), trailer_key = ?, detail_fetched = 1,
       overview = CASE WHEN overview = '' THEN ? ELSE overview END WHERE id = ?`,
    [d.runtime && d.runtime > 0 ? d.runtime : null, trailer, overview, movieId],
  );
}
