export interface Genre {
  id: string;
  name: string;
}

export interface Movie {
  id: string;
  title: string;
  year: number | null;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  runtimeMin: number | null;
  genres: Genre[];
  credit: string | null;
  sourceUrl: string | null;
  rating: number | null;
  /** film = xem trọn phim; trailer = thông tin + trailer */
  kind: 'film' | 'trailer';
  trailer: boolean;
  /** chỉ có ở trang chi tiết phim TMDB */
  credits?: { directors: string[]; cast: { name: string; character: string; photo: string | null }[] };
  videos?: { key: string; name: string; type: string }[];
}

export interface Progress {
  position: number;
  duration: number;
}

export interface MovieWithProgress extends Movie {
  progress: Progress;
  watchedAt: string;
}

export interface HomeRow {
  id: string;
  title: string;
  genre?: string;
  movies: Movie[];
}

export interface HomeData {
  hero: Movie[];
  rows: HomeRow[];
}

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface MovieList {
  items: Movie[];
  total: number;
  page: number;
  pages: number;
}
