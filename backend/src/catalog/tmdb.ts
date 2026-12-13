import { env } from '../config/env.js';
import { one, run, transaction } from '../db/connection.js';
import { TMDB_GENRE_MAP } from './genres.js';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const CREDIT = 'Thông tin phim: TMDB (themoviedb.org). Chỉ có trailer, không phải bản phim đầy đủ.';

/** Token v4 (ưu tiên). Vẫn nhận token dán nhầm vào TMDB_API_KEY (bắt đầu bằng eyJ). */
function bearerToken(): string {
  if (env.tmdbReadToken) return env.tmdbReadToken;
  if (env.tmdbKey.startsWith('eyJ')) return env.tmdbKey;
  return '';
}

export function tmdbEnabled(): boolean {
  return !!(bearerToken() || env.tmdbKey);
}

let syncing = false;
export function isTmdbSyncing(): boolean {
  return syncing;
}

// ---------- gọi API (chỉ chạy ở backend, token không bao giờ ra ngoài) ----------
const cache = new Map<string, { at: number; data: unknown }>();
const CACHE_MAX = 300;

async function request(path: string, params: Record<string, string>, mode: 'bearer' | 'key'): Promise<Response> {
  const p = new URLSearchParams(params);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (mode === 'bearer') headers.Authorization = `Bearer ${bearerToken()}`;
  else p.set('api_key', env.tmdbKey);
  return fetch(`${API}${path}?${p.toString()}`, { headers, signal: AbortSignal.timeout(20000) });
}

/** Gọi TMDB. Lỗi chỉ nêu mã HTTP, không bao giờ kèm địa chỉ hay token. */
export async function tmdbGet(path: string, params: Record<string, string> = {}, ttlMs = 10 * 60 * 1000): Promise<unknown> {
  const key = `${path}?${new URLSearchParams(params).toString()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;

  const hasBearer = !!bearerToken();
  const hasKey = !!env.tmdbKey && !env.tmdbKey.startsWith('eyJ');
  let res = await request(path, params, hasBearer ? 'bearer' : 'key');
  // Token v4 sai/hết hạn nhưng có thêm khóa v3 thì thử lại bằng khóa v3
  if (res.status === 401 && hasBearer && hasKey) res = await request(path, params, 'key');
  if (res.status === 401) throw new Error('TMDB từ chối khóa (401): kiểm tra lại TMDB_READ_ACCESS_TOKEN');
  if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
  const data = await res.json();
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, { at: Date.now(), data });
  return data;
}

// ---------- lưu phim vào kho ----------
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
  genres?: { id: number }[];
  adult?: boolean;
}

export function upsertTmdb(it: TmdbItem, extraGenre?: string): string | null {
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
  for (const g of it.genres || []) if (TMDB_GENRE_MAP[g.id]) genres.add(TMDB_GENRE_MAP[g.id]);
  if (extraGenre) genres.add(extraGenre);
  for (const g of genres) run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [id, g]);
  return id;
}

// ---------- danh sách + tìm kiếm (dùng cho API /api/tmdb/* và tìm kiếm trên web) ----------
export type TmdbListKind = 'trending' | 'popular' | 'now-playing' | 'upcoming' | 'top-rated';

export interface TmdbPage {
  ids: string[];
  page: number;
  totalPages: number;
  totalResults: number;
}

interface TmdbListResponse {
  results?: TmdbItem[];
  page?: number;
  total_pages?: number;
  total_results?: number;
}

function savePage(data: TmdbListResponse, page: number): TmdbPage {
  const ids: string[] = [];
  transaction(() => {
    for (const it of data.results || []) {
      const id = upsertTmdb(it);
      if (id) ids.push(id);
    }
  });
  return {
    ids,
    page: data.page || page,
    totalPages: Math.min(500, data.total_pages || 1),
    totalResults: data.total_results || ids.length,
  };
}

function cleanPage(n: number): number {
  return Number.isFinite(n) ? Math.max(1, Math.min(500, Math.floor(n))) : 1;
}

export async function fetchTmdbList(kind: TmdbListKind, pageNo = 1, window: 'day' | 'week' = 'week'): Promise<TmdbPage> {
  const page = cleanPage(pageNo);
  const path =
    kind === 'trending'
      ? `/trending/movie/${window}`
      : kind === 'popular'
        ? '/movie/popular'
        : kind === 'now-playing'
          ? '/movie/now_playing'
          : kind === 'upcoming'
            ? '/movie/upcoming'
            : '/movie/top_rated';
  const params: Record<string, string> = { language: 'vi-VN', page: String(page) };
  if (kind === 'now-playing') params.region = 'VN';
  if (kind === 'upcoming') params.region = 'US';
  return savePage((await tmdbGet(path, params)) as TmdbListResponse, page);
}

export async function searchTmdb(query: string, pageNo = 1): Promise<TmdbPage> {
  const q = query.trim().slice(0, 80);
  const page = cleanPage(pageNo);
  if (q.length < 2) return { ids: [], page: 1, totalPages: 1, totalResults: 0 };
  const data = (await tmdbGet('/search/movie', { query: q, language: 'vi-VN', include_adult: 'false', page: String(page) }, 5 * 60 * 1000)) as TmdbListResponse;
  return savePage(data, page);
}

/** Bảo đảm phim TMDB có trong kho (để mở chi tiết theo mã TMDB). Trả về id nội bộ. */
export async function ensureTmdbMovie(tmdbId: number): Promise<string | null> {
  const id = `tmdb-${tmdbId}`;
  if (one('SELECT 1 AS x FROM movies WHERE id = ?', [id])) return id;
  const d = (await tmdbGet(`/movie/${tmdbId}`, { language: 'vi-VN' })) as TmdbItem;
  return upsertTmdb(d);
}

// ---------- đồng bộ định kỳ cho trang chủ ----------
const LISTS = [
  { id: 'tmdb-trending', path: '/trending/movie/week', pages: 2, extra: {} },
  { id: 'tmdb-popular', path: '/movie/popular', pages: 3, extra: {} },
  { id: 'tmdb-top', path: '/movie/top_rated', pages: 3, extra: {} },
  { id: 'tmdb-now', path: '/movie/now_playing', pages: 2, extra: { region: 'VN' } },
  { id: 'tmdb-upcoming', path: '/movie/upcoming', pages: 2, extra: { region: 'US' } },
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
          const data = (await tmdbGet(l.path, { language: 'vi-VN', page: String(page), ...l.extra }, 0)) as { results?: TmdbItem[] };
          transaction(() => {
            (data.results || []).forEach((it, idx) => {
              const id = upsertTmdb(it);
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
          const data = (await tmdbGet(
            '/discover/movie',
            {
              language: 'vi-VN',
              sort_by: 'popularity.desc',
              'vote_count.gte': '300',
              with_genres: String(tmdbId),
              page: String(page),
            },
            0,
          )) as { results?: TmdbItem[] };
          transaction(() => {
            for (const it of data.results || []) if (upsertTmdb(it, genre)) added += 1;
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

// ---------- chi tiết: diễn viên, đạo diễn, video ----------
interface Video {
  site?: string;
  type?: string;
  key?: string;
  name?: string;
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

export interface TmdbExtra {
  credits: { directors: string[]; cast: { name: string; character: string; photo: string | null }[] };
  videos: { key: string; name: string; type: string }[];
}

const VIDEO_ORDER: Record<string, number> = { Trailer: 0, Teaser: 1, Clip: 2, Featurette: 3, 'Behind the Scenes': 4 };

export function buildExtra(d: {
  credits?: { cast?: { name?: string; character?: string; profile_path?: string | null; order?: number }[]; crew?: { job?: string; name?: string }[] };
  videos?: { results?: Video[] };
}): TmdbExtra {
  const directors: string[] = [];
  for (const c of d.credits?.crew || []) {
    if (c.job === 'Director' && c.name && !directors.includes(c.name)) directors.push(c.name);
    if (directors.length >= 3) break;
  }
  const cast = (d.credits?.cast || [])
    .filter((c) => c.name)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .slice(0, 14)
    .map((c) => ({
      name: String(c.name),
      character: (c.character || '').trim(),
      photo: c.profile_path ? `${IMG}/w185${c.profile_path}` : null,
    }));
  const videos = (d.videos?.results || [])
    .filter((v) => v.site === 'YouTube' && v.key && /^[A-Za-z0-9_-]{6,20}$/.test(v.key) && v.type && v.type in VIDEO_ORDER)
    .sort((a, b) => VIDEO_ORDER[a.type as string] - VIDEO_ORDER[b.type as string] || (b.official ? 1 : 0) - (a.official ? 1 : 0))
    .slice(0, 8)
    .map((v) => ({ key: String(v.key), name: (v.name || v.type || 'Video').slice(0, 90), type: String(v.type) }));
  return { credits: { directors, cast }, videos };
}

/** Lấy thời lượng, diễn viên, đạo diễn, video, trailer (một lần cho mỗi phim) rồi lưu lại. */
export async function fetchTmdbDetail(movieId: string): Promise<void> {
  if (!tmdbEnabled()) return;
  const m = one<{ source: string; source_ref: string; detail_fetched: number; overview: string }>(
    'SELECT source, source_ref, detail_fetched, overview FROM movies WHERE id = ?',
    [movieId],
  );
  if (!m || m.source !== 'tmdb' || m.detail_fetched >= 2) return;
  const ref = encodeURIComponent(m.source_ref);
  const d = (await tmdbGet(`/movie/${ref}`, {
    language: 'vi-VN',
    append_to_response: 'videos,credits',
    include_video_language: 'vi,en,null',
  })) as TmdbItem & { runtime?: number; videos?: { results?: Video[] }; credits?: Parameters<typeof buildExtra>[0]['credits'] };
  let overview = (d.overview || '').trim();
  if (!overview && !m.overview) {
    try {
      const en = (await tmdbGet(`/movie/${ref}`, { language: 'en-US' })) as { overview?: string };
      overview = (en.overview || '').trim();
    } catch {
      /* bỏ qua */
    }
  }
  const results = d.videos?.results || [];
  const trailer = pickTrailer(results);
  const extra = buildExtra({ credits: d.credits, videos: { results } });
  run(
    `UPDATE movies SET runtime_min = COALESCE(?, runtime_min), trailer_key = ?, detail_fetched = 2, extra = ?,
       rating = COALESCE(?, rating), overview = CASE WHEN overview = '' THEN ? ELSE overview END WHERE id = ?`,
    [d.runtime && d.runtime > 0 ? d.runtime : null, trailer, JSON.stringify(extra), d.vote_average || null, overview, movieId],
  );
  for (const g of d.genres || []) {
    const mapped = TMDB_GENRE_MAP[g.id];
    if (mapped) run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [movieId, mapped]);
  }
}
