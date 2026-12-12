import { motion } from 'framer-motion';
import { Play, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Movie } from '../api/types';
import { pct } from '../lib';
import BookmarkButton from './BookmarkButton';
import Poster from './Poster';

interface Props {
  movie: Movie;
  progress?: { position: number; duration: number };
  /** true = chiếm hết bề rộng ô lưới; false = rộng cố định (trong carousel) */
  fluid?: boolean;
}

export default function MovieCard({ movie, progress, fluid }: Props) {
  const p = pct(progress);
  return (
    <motion.div
      whileHover={{ scale: 1.05, zIndex: 5 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={`group relative shrink-0 snap-start ${
        fluid ? 'w-full' : 'w-[128px] sm:w-[156px] lg:w-[184px]'
      }`}
    >
      <Link
        to={`/movie/${encodeURIComponent(movie.id)}`}
        className="relative block aspect-[2/3] overflow-hidden rounded-lg bg-ink-700 shadow-card ring-1 ring-white/5 transition group-hover:ring-white/30"
        aria-label={movie.title}
      >
        <Poster src={movie.poster} title={movie.title} className="h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent opacity-80 transition group-hover:opacity-100" />
        <span
          className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
            movie.kind === 'film' ? 'bg-brand text-white shadow-red' : 'bg-black/70 text-white/80 backdrop-blur'
          }`}
        >
          {movie.kind === 'film' ? 'Full' : 'Trailer'}
        </span>
        <div className="absolute inset-x-0 bottom-0 p-2.5">
          <p className="line-clamp-2 text-[13px] font-bold leading-tight drop-shadow">{movie.title}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/60">
            {movie.rating ? (
              <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                <Star size={10} fill="currentColor" /> {movie.rating.toFixed(1)}
              </span>
            ) : null}
            <span className="truncate">{[movie.year, movie.genres[0]?.name].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
        <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 scale-75 items-center justify-center rounded-full bg-brand/95 opacity-0 shadow-red transition group-hover:scale-100 group-hover:opacity-100">
          <Play size={20} fill="white" className="ml-0.5" />
        </span>
        {p > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div className="h-full bg-brand" style={{ width: `${Math.round(p * 100)}%` }} />
          </div>
        )}
      </Link>
      <div className="absolute right-2 top-2 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
        <BookmarkButton movieId={movie.id} variant="card" />
      </div>
    </motion.div>
  );
}
