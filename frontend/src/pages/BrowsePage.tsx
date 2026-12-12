import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api, errMsg, isAbort } from '../api/client';
import type { Genre, Movie, MovieList } from '../api/types';
import MovieCard from '../components/MovieCard';
import { GridSkeleton } from '../components/Skeletons';
import { useDebounce } from '../hooks/useDebounce';

const SORTS = [
  { id: 'popular', label: 'Phổ biến' },
  { id: 'year', label: 'Mới nhất' },
  { id: 'title', label: 'Tên A–Z' },
];

export default function BrowsePage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const genre = params.get('genre') || '';
  const sort = params.get('sort') || 'popular';
  const kind = params.get('kind') || '';
  const urlQ = params.get('q') || '';

  const [text, setText] = useState(urlQ);
  const q = useDebounce(text, 350);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [items, setItems] = useState<Movie[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // Lấy từ khóa từ URL khi người dùng tìm từ thanh trên cùng
  useEffect(() => {
    setText(urlQ);
  }, [urlQ]);

  useEffect(() => {
    if ((location.state as { focus?: boolean } | null)?.focus) inputRef.current?.focus();
  }, [location.state]);

  useEffect(() => {
    api<{ genres: Genre[] }>('/genres')
      .then((r) => setGenres(r.genres))
      .catch(() => undefined);
  }, []);

  // Đồng bộ ô tìm kiếm -> URL
  useEffect(() => {
    if (q === urlQ) return;
    const next = new URLSearchParams(params);
    if (q) next.set('q', q);
    else next.delete('q');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // Tải trang đầu khi đổi bộ lọc
  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ page: '1', limit: '24', sort });
    if (urlQ) qs.set('q', urlQ);
    if (genre) qs.set('genre', genre);
    if (kind) qs.set('kind', kind);
    api<MovieList>(`/movies?${qs.toString()}`, { signal: ctrl.signal })
      .then((r) => {
        setItems(r.items);
        setTotal(r.total);
        setPage(r.page);
        setPages(r.pages);
        setLoading(false);
      })
      .catch((e) => {
        if (isAbort(e)) return;
        setError(errMsg(e));
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [urlQ, genre, sort, kind]);

  const loadMore = () => {
    if (loading || page >= pages) return;
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page + 1), limit: '24', sort });
    if (urlQ) qs.set('q', urlQ);
    if (genre) qs.set('genre', genre);
    if (kind) qs.set('kind', kind);
    api<MovieList>(`/movies?${qs.toString()}`)
      .then((r) => {
        setItems((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...r.items.filter((m) => !seen.has(m.id))];
        });
        setPage(r.page);
        setPages(r.pages);
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  };

  // Tự tải thêm khi cuộn tới cuối
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) loadMoreRef.current();
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  return (
    <div className="px-4 pb-8 pt-24 md:px-12">
      <h1 className="mb-5 text-2xl font-black tracking-tight md:text-3xl">
        {urlQ ? <>Kết quả cho “{urlQ}”</> : 'Khám phá phim'}
      </h1>

      <div className="relative mb-4 max-w-xl">
        <Search size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tìm theo tên phim hoặc nội dung..."
          aria-label="Tìm phim"
          className="w-full rounded-lg border border-white/15 bg-ink-800 py-3 pl-11 pr-10 text-sm outline-none transition placeholder:text-white/35 focus:border-brand"
        />
        {text && (
          <button onClick={() => setText('')} aria-label="Xóa" className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white">
            <X size={18} />
          </button>
        )}
      </div>

      <div className="mb-3 inline-flex rounded-lg border border-white/15 bg-ink-800 p-1 text-sm font-semibold" role="tablist" aria-label="Loại phim">
        {[
          ['', 'Tất cả'],
          ['film', 'Xem trọn phim'],
          ['trailer', 'Trailer'],
        ].map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={kind === k}
            onClick={() => setParam('kind', k)}
            className={`rounded-md px-3.5 py-1.5 transition ${kind === k ? 'bg-brand text-white shadow-red' : 'text-white/60 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="tablist" aria-label="Thể loại">
        <Chip active={!genre} onClick={() => setParam('genre', '')}>Tất cả</Chip>
        {genres.map((g) => (
          <Chip key={g.id} active={genre === g.id} onClick={() => setParam('genre', g.id)}>
            {g.name}
          </Chip>
        ))}
      </div>

      <div className="mb-5 flex items-center justify-between text-sm text-white/50">
        <span>{loading && !items.length ? 'Đang tải...' : `${total} phim`}</span>
        <label className="flex items-center gap-2">
          Sắp xếp
          <select
            value={sort}
            onChange={(e) => setParam('sort', e.target.value === 'popular' ? '' : e.target.value)}
            className="rounded-md border border-white/15 bg-ink-800 px-2 py-1.5 text-white outline-none focus:border-brand"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-brand/40 bg-brand/10 px-4 py-3 text-sm">
          {error}{' '}
          <button className="font-bold underline" onClick={() => setParams(new URLSearchParams(params))}>
            Thử lại
          </button>
        </div>
      )}

      {loading && !items.length ? (
        <GridSkeleton />
      ) : items.length === 0 && !error ? (
        <div className="py-20 text-center text-white/55">
          <p className="text-lg font-bold text-white">Không tìm thấy phim phù hợp</p>
          <p className="mt-1 text-sm">Thử từ khóa khác hoặc chọn thể loại “Tất cả”.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
          {items.map((m) => (
            <MovieCard key={m.id} movie={m} fluid />
          ))}
        </div>
      )}
      <div ref={sentinel} className="h-10" />
      {loading && items.length > 0 && <p className="py-4 text-center text-sm text-white/40">Đang tải thêm...</p>}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
        active ? 'border-brand bg-brand text-white shadow-red' : 'border-white/15 bg-ink-800 text-white/70 hover:border-white/40 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}
