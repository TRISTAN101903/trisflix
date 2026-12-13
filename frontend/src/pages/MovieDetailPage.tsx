import { motion } from 'framer-motion';
import { ArrowLeft, ExternalLink, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errMsg } from '../api/client';
import type { Movie, Progress } from '../api/types';
import BookmarkButton from '../components/BookmarkButton';
import Carousel from '../components/Carousel';
import Poster from '../components/Poster';
import { fmtRuntime, fmtTime, pct } from '../lib';

interface Detail {
  movie: Movie;
  related: Movie[];
  bookmarked: boolean;
  progress: Progress | null;
}

export default function MovieDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    api<Detail>(`/movies/${encodeURIComponent(id)}`)
      .then(setData)
      .catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-lg font-bold">{error}</p>
        <Link to="/" className="rounded-md bg-brand px-5 py-2 text-sm font-bold shadow-red">
          Về trang chủ
        </Link>
      </div>
    );
  }
  if (!data) return <div className="skeleton h-[70vh] w-full" aria-hidden="true" />;

  const { movie: m, related, progress } = data;
  const p = pct(progress);
  const resume = progress && progress.position > 5 && p < 0.95;
  const runtime = fmtRuntime(m.runtimeMin);

  return (
    <>
      <section className="relative min-h-[70vh] w-full overflow-hidden">
        <div className="absolute inset-0">
          {m.backdrop ? (
            <Poster src={m.backdrop} title={m.title} className="h-full w-full" eager />
          ) : (
            <Poster src={m.poster} title={m.title} className="h-full w-full scale-125 opacity-40 blur-2xl" eager />
          )}
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-ink-950/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/60" />

        <button
          onClick={() => navigate(-1)}
          aria-label="Quay lại"
          className="absolute left-4 top-20 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 backdrop-blur transition hover:bg-black/80 md:left-12"
        >
          <ArrowLeft size={20} />
        </button>

        <div className="relative z-10 flex min-h-[70vh] flex-col items-start justify-end gap-8 px-4 pb-12 pt-32 md:flex-row md:items-end md:px-12">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="hidden w-52 shrink-0 md:block"
          >
            <Poster src={m.poster} title={m.title} eager className="aspect-[2/3] w-full rounded-xl shadow-card ring-1 ring-white/15" />
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.08 }} className="max-w-2xl">
            <h1 className="text-4xl font-black leading-tight tracking-tight md:text-5xl">{m.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/70">
              {m.rating ? <span className="font-bold text-amber-300">★ {m.rating.toFixed(1)}</span> : null}
              {m.year && <span className="font-semibold text-white/90">{m.year}</span>}
              {runtime && <span>{runtime}</span>}
              <span className="rounded border border-white/30 px-1.5 text-[11px] font-bold">{m.kind === 'film' ? 'FULL HD' : 'TRAILER'}</span>
              {m.genres.map((g) => (
                <Link key={g.id} to={`/browse?genre=${g.id}`} className="rounded-full bg-white/10 px-3 py-0.5 text-xs font-semibold hover:bg-brand/70">
                  {g.name}
                </Link>
              ))}
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-white/80">{m.overview || 'Chưa có mô tả cho phim này.'}</p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {m.kind === 'trailer' && !m.trailer ? (
                <span className="inline-flex items-center rounded-md bg-white/10 px-6 py-3 text-sm font-bold text-white/60">
                  Chưa có trailer
                </span>
              ) : (
                <Link
                  to={`/watch/${encodeURIComponent(m.id)}`}
                  className="inline-flex items-center gap-2 rounded-md bg-brand px-7 py-3 text-sm font-extrabold shadow-red transition hover:bg-brand-glow active:scale-95"
                >
                  <Play size={20} fill="white" />
                  {resume ? `Xem tiếp từ ${fmtTime(progress!.position)}` : m.kind === 'film' ? 'Phát ngay' : 'Xem trailer'}
                </Link>
              )}
              <BookmarkButton movieId={m.id} variant="pill" />
            </div>
            {resume && (
              <div className="mt-4 h-1 w-64 max-w-full overflow-hidden rounded-full bg-white/20">
                <div className="h-full bg-brand" style={{ width: `${Math.round(p * 100)}%` }} />
              </div>
            )}

            {m.kind === 'trailer' && (
              <p className="mt-4 max-w-md text-xs leading-relaxed text-white/45">
                Phim này chỉ có thông tin và trailer. Bản đầy đủ có ở các phim gắn nhãn “Full”.
              </p>
            )}

            <div className="mt-6 space-y-1 text-xs text-white/40">
              {m.credit && <p>{m.credit}</p>}
              {m.sourceUrl && (
                <a href={m.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-white/70">
                  {m.sourceUrl.includes('apple.com') ? 'Trang Apple (thông tin & trailer)' : 'Trang nguồn'} <ExternalLink size={12} />
                </a>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {m.credits && m.credits.cast.length > 0 && (
        <section className="relative z-10 mt-6 px-4 md:px-12" aria-label="Diễn viên">
          <h2 className="text-lg font-extrabold tracking-tight md:text-xl">Diễn viên</h2>
          {m.credits.directors.length > 0 && <p className="mt-1 text-xs text-white/50">Đạo diễn: {m.credits.directors.join(', ')}</p>}
          <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-2">
            {m.credits.cast.map((c) => (
              <div key={`${c.name}-${c.character}`} className="w-24 shrink-0 text-center">
                {c.photo ? (
                  <img src={c.photo} alt={c.name} loading="lazy" className="mx-auto h-24 w-24 rounded-full bg-white/10 object-cover" />
                ) : (
                  <div className="mx-auto h-24 w-24 rounded-full bg-white/10" aria-hidden="true" />
                )}
                <p className="mt-2 text-xs font-bold leading-tight">{c.name}</p>
                {c.character && <p className="mt-0.5 text-[11px] leading-tight text-white/45">{c.character}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {m.videos && m.videos.length > 1 && (
        <section className="relative z-10 mt-4 px-4 md:px-12" aria-label="Video">
          <h2 className="text-lg font-extrabold tracking-tight md:text-xl">Video</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {m.videos.map((v) => (
              <Link
                key={v.key}
                to={`/watch/${encodeURIComponent(m.id)}?v=${encodeURIComponent(v.key)}`}
                className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold transition hover:border-brand hover:bg-white/10"
              >
                <Play size={12} fill="white" />
                <span className="truncate">{v.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="relative z-10 mt-4">
        <Carousel title="Có thể bạn cũng thích" movies={related} />
      </div>
    </>
  );
}
