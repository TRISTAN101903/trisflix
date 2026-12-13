import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, errMsg } from '../api/client';
import type { Movie, Progress } from '../api/types';
import Player from '../components/Player';
import { useAuth } from '../context/AuthContext';

interface Detail {
  movie: Movie;
  progress: Progress | null;
}
type Source = { kind: 'video'; url: string; mime: string } | { kind: 'youtube'; key: string };

export default function WatchPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const videoKey = search.get('v') || '';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const lastSent = useRef(0);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    setSource(null);
    setError('');
    Promise.all([api<Detail>(`/movies/${encodeURIComponent(id)}`), api<Source>(`/movies/${encodeURIComponent(id)}/source${videoKey ? `?v=${encodeURIComponent(videoKey)}` : ''}`)])
      .then(([d, s]) => {
        if (!alive) return;
        setDetail(d);
        setSource(s);
      })
      .catch((e) => alive && setError(errMsg(e)));
    return () => {
      alive = false;
    };
  }, [id, attempt, videoKey]);

  const onProgress = useCallback(
    (position: number, duration: number) => {
      if (!user || detail?.movie.kind === 'trailer') return;
      if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
      // tránh gửi dồn dập
      if (Date.now() - lastSent.current < 1500) return;
      lastSent.current = Date.now();
      api(`/me/history/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: { position: Math.floor(position), duration: Math.floor(duration) },
        keepalive: true,
      }).catch(() => undefined);
    },
    [user, id, detail],
  );

  const back = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(`/movie/${encodeURIComponent(id)}`);
  };

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black px-6 text-center">
        <p className="max-w-sm text-lg font-bold">{error}</p>
        <div className="flex gap-3">
          <button onClick={() => setAttempt((a) => a + 1)} className="rounded-md bg-brand px-5 py-2 text-sm font-bold shadow-red">
            Thử lại
          </button>
          <Link to={`/movie/${encodeURIComponent(id)}`} className="rounded-md bg-white/15 px-5 py-2 text-sm font-bold">
            Quay lại
          </Link>
        </div>
      </div>
    );
  }

  if (!detail || !source) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/15 border-t-brand" />
      </div>
    );
  }

  if (source.kind === 'youtube') {
    return (
      <div className="relative h-[100dvh] w-full bg-black">
        <iframe
          title={detail.movie.title}
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(source.key)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&origin=${encodeURIComponent(window.location.origin)}`}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="h-full w-full border-0"
        />
        <button
          onClick={back}
          aria-label="Quay lại"
          className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 backdrop-blur transition hover:bg-brand"
        >
          <ArrowLeft size={20} />
        </button>
        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-4 py-1 text-xs text-white/70">
          {detail.movie.kind === 'film' ? 'Phim' : 'Trailer'} · {detail.movie.title}
        </p>
      </div>
    );
  }

  return (
    <Player
      key={source.url}
      src={source.url}
      mime={source.mime}
      poster={detail.movie.backdrop || detail.movie.poster}
      title={detail.movie.title}
      startAt={detail.progress?.position ?? 0}
      onBack={back}
      onProgress={onProgress}
    />
  );
}
