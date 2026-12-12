import { AnimatePresence, motion } from 'framer-motion';
import { Info, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Movie } from '../api/types';
import { fmtRuntime } from '../lib';
import BookmarkButton from './BookmarkButton';
import Poster from './Poster';

const item = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' as const } },
};

export default function Hero({ movies }: { movies: Movie[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || movies.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % movies.length), 8000);
    return () => clearInterval(t);
  }, [paused, movies.length]);

  if (!movies.length) return null;
  const m = movies[i % movies.length];
  const meta = [m.rating ? `★ ${m.rating.toFixed(1)}` : null, m.year, fmtRuntime(m.runtimeMin), m.genres.slice(0, 2).map((g) => g.name).join(', ')].filter(Boolean);

  return (
    <section
      className="relative h-[78vh] min-h-[480px] w-full overflow-hidden md:h-[88vh]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
    >
      <AnimatePresence mode="sync">
        <motion.div
          key={`bg-${m.id}`}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
        >
          {m.backdrop ? (
            <Poster src={m.backdrop} title={m.title} className="h-full w-full" eager />
          ) : (
            <>
              <Poster src={m.poster} title={m.title} className="h-full w-full scale-125 opacity-50 blur-2xl" eager />
              <div className="absolute inset-y-0 right-6 hidden items-center md:right-[8%] md:flex">
                <Poster
                  src={m.poster}
                  title={m.title}
                  eager
                  className="aspect-[2/3] h-[62%] max-h-[520px] min-h-[300px] rounded-xl shadow-card ring-1 ring-white/15"
                />
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/70 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/50" />

      <div className="relative z-10 flex h-full items-end px-4 pb-24 md:items-center md:px-12 md:pb-0">
        <motion.div key={`txt-${m.id}`} initial="hidden" animate="show" transition={{ staggerChildren: 0.1 }} className="max-w-xl">
          <motion.p variants={item} className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-brand-soft">
            <span className="h-0.5 w-6 bg-brand" /> Nổi bật
          </motion.p>
          <motion.h1 variants={item} className="text-4xl font-black leading-[1.05] tracking-tight drop-shadow-lg md:text-6xl">
            {m.title}
          </motion.h1>
          <motion.p variants={item} className="mt-3 text-sm font-medium text-white/70">
            {meta.join('  •  ')}
          </motion.p>
          <motion.p variants={item} className="mt-4 line-clamp-3 text-sm leading-relaxed text-white/80 md:text-base">
            {m.overview || 'Phim miễn phí xem ngay trên TRISFLIX.'}
          </motion.p>
          <motion.div variants={item} className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={`/watch/${encodeURIComponent(m.id)}`}
              className="inline-flex items-center gap-2 rounded-md bg-brand px-6 py-2.5 text-sm font-extrabold text-white shadow-red transition hover:bg-brand-glow active:scale-95"
            >
              <Play size={20} fill="white" /> {m.kind === 'film' ? 'Phát' : 'Xem trailer'}
            </Link>
            <Link
              to={`/movie/${encodeURIComponent(m.id)}`}
              className="inline-flex items-center gap-2 rounded-md bg-white/15 px-5 py-2.5 text-sm font-bold backdrop-blur transition hover:bg-white/25 active:scale-95"
            >
              <Info size={19} /> Thông tin
            </Link>
            <BookmarkButton movieId={m.id} />
          </motion.div>
        </motion.div>
      </div>

      {movies.length > 1 && (
        <div className="absolute bottom-10 right-4 z-10 flex gap-2 md:bottom-14 md:right-12">
          {movies.map((x, idx) => (
            <button
              key={x.id}
              onClick={() => setI(idx)}
              aria-label={`Xem ${x.title}`}
              className="py-2"
            >
              <span className={`block h-1 rounded-full transition-all duration-500 ${idx === i ? 'w-8 bg-brand' : 'w-4 bg-white/35 hover:bg-white/60'}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
