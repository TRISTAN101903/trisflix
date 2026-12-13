import { all, one } from '../db/connection.js';

export interface MovieRow {
  id: string;
  title: string;
  year: number | null;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  source: string;
  source_ref: string;
  runtime_min: number | null;
  popularity: number;
  featured: number;
  credit: string | null;
  rating: number | null;
  trailer_key: string | null;
  extra: string | null;
}

export interface GenreRef {
  id: string;
  name: string;
}

export interface MovieDto {
  id: string;
  title: string;
  year: number | null;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  runtimeMin: number | null;
  genres: GenreRef[];
  credit: string | null;
  sourceUrl: string | null;
  rating: number | null;
  /** film = xem trọn phim; trailer = chỉ có thông tin + trailer */
  kind: 'film' | 'trailer';
  trailer: boolean;
  /** chỉ có ở trang chi tiết phim TMDB */
  credits?: { directors: string[]; cast: { name: string; character: string; photo: string | null }[] };
  videos?: { key: string; name: string; type: string }[];
}

export const COLS =
  'm.id, m.title, m.year, m.overview, m.poster, m.backdrop, m.source, m.source_ref, m.runtime_min, m.popularity, m.featured, m.credit, m.rating, m.trailer_key, m.extra';

export function parseExtra(raw: string | null | undefined): Pick<MovieDto, 'credits' | 'videos'> {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as Pick<MovieDto, 'credits' | 'videos'>;
    return { credits: d.credits, videos: d.videos };
  } catch {
    return {};
  }
}

function clip(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

export function hydrate(rows: MovieRow[], full = false): MovieDto[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const gRows = all<{ movie_id: string; id: string; name: string }>(
    `SELECT mg.movie_id, g.id, g.name FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id
     WHERE mg.movie_id IN (${ids.map(() => '?').join(',')}) ORDER BY g.sort`,
    ids,
  );
  const byMovie = new Map<string, GenreRef[]>();
  for (const g of gRows) {
    const arr = byMovie.get(g.movie_id) ?? [];
    arr.push({ id: g.id, name: g.name });
    byMovie.set(g.movie_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    year: r.year,
    overview: full ? r.overview : clip(r.overview, 260),
    poster: r.poster,
    backdrop: r.backdrop,
    runtimeMin: r.runtime_min,
    genres: byMovie.get(r.id) ?? [],
    credit: full ? r.credit : null,
    sourceUrl:
      r.source === 'archive'
        ? `https://archive.org/details/${r.source_ref}`
        : r.source === 'tmdb'
          ? `https://www.themoviedb.org/movie/${r.source_ref}`
          : r.source === 'youtube'
            ? `https://www.youtube.com/watch?v=${r.source_ref}`
            : r.source === 'itunes'
              ? `https://itunes.apple.com/us/movie/id${r.source_ref}`
              : null,
    rating: r.rating ? Math.round(r.rating * 10) / 10 : null,
    kind: r.source === 'tmdb' || r.source === 'itunes' ? 'trailer' : 'film',
    trailer: !!r.trailer_key || r.source === 'itunes',
    ...(full ? parseExtra(r.extra) : {}),
  }));
}

export function listGenres(): GenreRef[] {
  return all<GenreRef>(
    `SELECT g.id, g.name FROM genres g
     WHERE EXISTS (SELECT 1 FROM movie_genres mg JOIN movies m ON m.id = mg.movie_id WHERE mg.genre_id = g.id AND m.unplayable = 0)
     ORDER BY g.sort`,
  );
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export interface ListOpts {
  q?: string;
  genre?: string;
  kind?: string;
  sort?: string;
  /** phim TMDB khớp từ khóa (tìm theo cả tên tiếng Anh) */
  alsoIds?: string[];
  page: number;
  limit: number;
}

export function listMovies(opts: ListOpts) {
  const joinParams: (string | number)[] = [];
  const whereParams: (string | number)[] = [];
  const where = ['m.unplayable = 0'];
  let join = '';
  if (opts.genre) {
    join = 'JOIN movie_genres mgf ON mgf.movie_id = m.id AND mgf.genre_id = ?';
    joinParams.push(opts.genre);
  }
  if (opts.kind === 'film') where.push("m.source NOT IN ('tmdb', 'itunes')");
  else if (opts.kind === 'trailer') where.push("m.source IN ('tmdb', 'itunes')");
  const q = (opts.q || '').trim().slice(0, 80);
  let order = 'm.popularity DESC, m.title ASC';
  const orderParams: (string | number)[] = [];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    const ids = (opts.alsoIds || []).slice(0, 60);
    const ph = ids.map(() => '?').join(',');
    where.push(`(m.title LIKE ? ESCAPE '\\' OR m.overview LIKE ? ESCAPE '\\'${ids.length ? ` OR m.id IN (${ph})` : ''})`);
    whereParams.push(like, like, ...ids);
    order = `${ids.length ? `(m.id IN (${ph})) DESC, ` : ''}(m.title LIKE ? ESCAPE '\\') DESC, m.popularity DESC`;
    orderParams.push(...ids, like);
  } else if (opts.sort === 'title') order = 'm.title COLLATE NOCASE ASC';
  else if (opts.sort === 'year') order = 'm.year IS NULL, m.year DESC, m.popularity DESC';

  const base = `FROM movies m ${join} WHERE ${where.join(' AND ')}`;
  const total = one<{ c: number }>(`SELECT COUNT(*) AS c ${base}`, [...joinParams, ...whereParams])?.c ?? 0;
  const limit = Math.max(1, Math.min(60, opts.limit));
  const page = Math.max(1, opts.page);
  const rows = all<MovieRow>(
    `SELECT ${COLS} ${base} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...joinParams, ...whereParams, ...orderParams, limit, (page - 1) * limit],
  );
  return { items: hydrate(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export function getMovieRow(id: string): MovieRow | undefined {
  return one<MovieRow>(`SELECT ${COLS} FROM movies m WHERE m.id = ? AND m.unplayable = 0`, [id]);
}

/** Lấy danh sách phim theo đúng thứ tự mã đưa vào. */
export function moviesByIds(ids: string[]): MovieDto[] {
  if (!ids.length) return [];
  const rows = all<MovieRow>(`SELECT ${COLS} FROM movies m WHERE m.unplayable = 0 AND m.id IN (${ids.map(() => '?').join(',')})`, ids);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return hydrate(ids.map((id) => byId.get(id)).filter((r): r is MovieRow => !!r));
}

export function relatedMovies(id: string, limit = 14): MovieDto[] {
  const rows = all<MovieRow>(
    `SELECT ${COLS} FROM movies m JOIN movie_genres mg ON mg.movie_id = m.id
     WHERE m.unplayable = 0 AND m.id <> ?
       AND mg.genre_id IN (SELECT genre_id FROM movie_genres WHERE movie_id = ?)
     GROUP BY m.id ORDER BY COUNT(*) DESC, m.popularity DESC LIMIT ?`,
    [id, id, limit],
  );
  return hydrate(rows);
}

export interface HomeRow {
  id: string;
  title: string;
  genre?: string;
  movies: MovieDto[];
}

const LIST_TITLES: [string, string][] = [
  ['tmdb-trending', 'Hot tuần này'],
  ['itunes-hot', 'Phim hiện đại nổi tiếng'],
  ['tmdb-now', 'Đang chiếu rạp'],
  ['tmdb-upcoming', 'Sắp ra mắt'],
  ['tmdb-top', 'Đánh giá cao nhất'],
  ['tmdb-popular', 'Được xem nhiều'],
];

function listMoviesById(listId: string, limit = 20): MovieDto[] {
  return hydrate(
    all<MovieRow>(
      `SELECT ${COLS} FROM movie_lists ml JOIN movies m ON m.id = ml.movie_id
       WHERE ml.list_id = ? AND m.unplayable = 0 ORDER BY ml.rank LIMIT ?`,
      [listId, limit],
    ),
  );
}

export function homeFeed() {
  const rows: HomeRow[] = [];
  const tmdbRows = LIST_TITLES.map(([id, title]) => ({ id, title, movies: listMoviesById(id) })).filter((r) => r.movies.length >= 2);
  const hasTmdb = tmdbRows.length > 0;

  const fullFilms = hydrate(
    all<MovieRow>(
      `SELECT ${COLS} FROM movies m WHERE m.unplayable = 0 AND m.source NOT IN ('tmdb', 'itunes') ORDER BY m.popularity DESC LIMIT 20`,
    ),
  );

  // Banner: ưu tiên phim hot có ảnh nền đẹp từ TMDB, rồi tới phim xem trọn
  let hero: MovieDto[] = [];
  if (hasTmdb) {
    hero = hydrate(
      all<MovieRow>(
        `SELECT ${COLS} FROM movie_lists ml JOIN movies m ON m.id = ml.movie_id
         WHERE ml.list_id = 'tmdb-trending' AND m.backdrop IS NOT NULL ORDER BY ml.rank LIMIT 4`,
      ),
    );
  }
  if (hero.length < 4) {
    hero = [
      ...hero,
      ...hydrate(
        all<MovieRow>(
          `SELECT ${COLS} FROM movie_lists ml JOIN movies m ON m.id = ml.movie_id
           WHERE ml.list_id = 'itunes-hot' AND m.poster IS NOT NULL ORDER BY ml.rank LIMIT ?`,
          [4 - hero.length],
        ),
      ),
    ];
  }
  const need = 6 - hero.length;
  const full = hydrate(
    all<MovieRow>(
      `SELECT ${COLS} FROM movies m WHERE m.unplayable = 0 AND m.source NOT IN ('tmdb', 'itunes') AND m.poster IS NOT NULL
       ORDER BY m.featured DESC, m.popularity DESC LIMIT ?`,
      [hasTmdb ? Math.min(2, need) : need],
    ),
  );
  hero = [...hero, ...full];

  if (hasTmdb) {
    rows.push(tmdbRows[0]);
    if (fullFilms.length) rows.push({ id: 'full', title: 'Xem trọn phim miễn phí', movies: fullFilms });
    rows.push(...tmdbRows.slice(1));
  } else if (fullFilms.length) {
    rows.push({ id: 'trending', title: 'Thịnh hành', movies: fullFilms });
  }

  const vn = hydrate(
    all<MovieRow>(
      `SELECT ${COLS} FROM movie_lists ml JOIN movies m ON m.id = ml.movie_id
       WHERE ml.list_id = 'phim-viet' AND m.unplayable = 0 ORDER BY m.popularity DESC LIMIT 20`,
    ),
  );
  if (vn.length >= 2) rows.splice(Math.min(1, rows.length), 0, { id: 'phim-viet', title: 'Phim Việt Nam (chính thức)', movies: vn });

  for (const g of listGenres()) {
    const movies = hydrate(
      all<MovieRow>(
        `SELECT ${COLS} FROM movies m JOIN movie_genres mg ON mg.movie_id = m.id
         WHERE m.unplayable = 0 AND mg.genre_id = ? ORDER BY m.popularity DESC LIMIT 20`,
        [g.id],
      ),
    );
    if (movies.length >= 2) rows.push({ id: g.id, title: g.name, genre: g.id, movies });
  }
  return { hero, rows };
}
