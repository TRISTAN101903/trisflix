import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Movie, Progress } from '../api/types';
import MovieCard from './MovieCard';

interface Props {
  title: string;
  movies: (Movie & { progress?: Progress })[];
  moreTo?: string;
}

export default function Carousel({ title, movies, moreTo }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, movies.length]);

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  if (!movies.length) return null;

  return (
    <section className="group/row relative py-2" aria-label={title}>
      <div className="mb-2 flex items-end justify-between px-4 md:px-12">
        <h2 className="text-lg font-extrabold tracking-tight md:text-xl">{title}</h2>
        {moreTo && (
          <Link to={moreTo} className="text-xs font-semibold text-white/50 transition hover:text-brand-soft">
            Xem tất cả ›
          </Link>
        )}
      </div>
      <div className="relative">
        <div
          ref={ref}
          onScroll={update}
          className="no-scrollbar flex snap-x snap-proximity gap-2.5 overflow-x-auto scroll-smooth px-4 py-3 md:gap-3 md:px-12"
        >
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} progress={m.progress} />
          ))}
        </div>
        {canLeft && (
          <button
            onClick={() => scrollBy(-1)}
            aria-label="Cuộn sang trái"
            className="absolute inset-y-3 left-0 z-10 hidden w-12 items-center justify-center bg-gradient-to-r from-ink-950 to-transparent opacity-0 transition hover:from-black group-hover/row:opacity-100 md:flex"
          >
            <ChevronLeft size={32} />
          </button>
        )}
        {canRight && (
          <button
            onClick={() => scrollBy(1)}
            aria-label="Cuộn sang phải"
            className="absolute inset-y-3 right-0 z-10 hidden w-12 items-center justify-center bg-gradient-to-l from-ink-950 to-transparent opacity-0 transition hover:from-black group-hover/row:opacity-100 md:flex"
          >
            <ChevronRight size={32} />
          </button>
        )}
      </div>
    </section>
  );
}
