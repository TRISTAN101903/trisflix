import { useEffect, useState } from 'react';
import { api, errMsg } from '../api/client';
import type { HomeData, Movie, MovieWithProgress } from '../api/types';
import Carousel from '../components/Carousel';
import Hero from '../components/Hero';
import { HeroSkeleton, RowSkeleton } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { useList } from '../context/ListContext';

export default function HomePage() {
  const { user } = useAuth();
  const { version } = useList();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState('');
  const [cont, setCont] = useState<MovieWithProgress[]>([]);
  const [mine, setMine] = useState<Movie[]>([]);

  const load = () => {
    setError('');
    api<HomeData>('/home')
      .then(setData)
      .catch((e) => setError(errMsg(e)));
  };
  useEffect(load, []);

  useEffect(() => {
    if (!user) {
      setCont([]);
      setMine([]);
      return;
    }
    api<{ items: MovieWithProgress[] }>('/me/continue')
      .then((r) => setCont(r.items))
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    api<{ items: Movie[] }>('/me/bookmarks')
      .then((r) => setMine(r.items))
      .catch(() => undefined);
  }, [user, version]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-lg font-bold">Không tải được danh sách phim</p>
        <p className="text-sm text-white/60">{error}</p>
        <button onClick={load} className="rounded-md bg-brand px-5 py-2 text-sm font-bold shadow-red">
          Thử lại
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <>
        <HeroSkeleton />
        <div className="-mt-16 relative z-10">
          <RowSkeleton />
          <RowSkeleton />
        </div>
      </>
    );
  }

  return (
    <>
      <Hero movies={data.hero} />
      <div className="relative z-10 -mt-16 md:-mt-24">
        {cont.length > 0 && <Carousel title="Tiếp tục xem" movies={cont} />}
        {mine.length > 0 && <Carousel title="Danh sách của tôi" movies={mine} moreTo="/my-list" />}
        {data.rows.map((r) => (
          <Carousel key={r.id} title={r.title} movies={r.movies} moreTo={r.genre ? `/browse?genre=${r.genre}` : '/browse'} />
        ))}
      </div>
    </>
  );
}
