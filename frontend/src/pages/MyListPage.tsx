import { ListVideo } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../api/client';
import type { Movie } from '../api/types';
import MovieCard from '../components/MovieCard';
import { GridSkeleton } from '../components/Skeletons';
import { useList } from '../context/ListContext';

export default function MyListPage() {
  const { ids } = useList();
  const [items, setItems] = useState<Movie[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ items: Movie[] }>('/me/bookmarks')
      .then((r) => setItems(r.items))
      .catch((e) => setError(errMsg(e)));
  }, []);

  // Khi bỏ lưu một phim ngay tại trang này thì ẩn luôn khỏi lưới
  const shown = (items ?? []).filter((m) => ids.has(m.id));

  return (
    <div className="px-4 pb-8 pt-24 md:px-12">
      <h1 className="mb-6 text-2xl font-black tracking-tight md:text-3xl">Danh sách của tôi</h1>
      {error && <p className="text-sm text-brand-soft">{error}</p>}
      {!items && !error ? (
        <GridSkeleton n={8} />
      ) : shown.length === 0 && !error ? (
        <div className="mx-auto flex max-w-sm flex-col items-center py-20 text-center">
          <ListVideo size={48} className="text-white/25" />
          <p className="mt-4 text-lg font-bold">Chưa có phim nào trong danh sách</p>
          <p className="mt-1 text-sm text-white/55">Bấm dấu + trên poster để lưu phim muốn xem sau.</p>
          <Link to="/browse" className="mt-6 rounded-md bg-brand px-6 py-2.5 text-sm font-bold shadow-red">
            Khám phá phim
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
          {shown.map((m) => (
            <MovieCard key={m.id} movie={m} fluid />
          ))}
        </div>
      )}
    </div>
  );
}
