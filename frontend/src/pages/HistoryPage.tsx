import { History as HistoryIcon, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../api/client';
import type { MovieWithProgress } from '../api/types';
import Poster from '../components/Poster';
import { fmtTime, pct } from '../lib';

export default function HistoryPage() {
  const [items, setItems] = useState<MovieWithProgress[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ items: MovieWithProgress[] }>('/me/history')
      .then((r) => setItems(r.items))
      .catch((e) => setError(errMsg(e)));
  }, []);

  const remove = async (id: string) => {
    setItems((prev) => (prev ? prev.filter((m) => m.id !== id) : prev));
    await api(`/me/history/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
  };

  const clearAll = async () => {
    if (!window.confirm('Xóa toàn bộ lịch sử xem?')) return;
    setItems([]);
    await api('/me/history', { method: 'DELETE' }).catch(() => undefined);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-8 pt-24 md:px-12">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-black tracking-tight md:text-3xl">Lịch sử xem</h1>
        {items && items.length > 0 && (
          <button onClick={() => void clearAll()} className="text-sm font-semibold text-white/50 transition hover:text-brand-soft">
            Xóa tất cả
          </button>
        )}
      </div>
      {error && <p className="text-sm text-brand-soft">{error}</p>}
      {!items && !error && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-24 rounded-xl" />
          ))}
        </div>
      )}
      {items && items.length === 0 && (
        <div className="mx-auto flex max-w-sm flex-col items-center py-20 text-center">
          <HistoryIcon size={48} className="text-white/25" />
          <p className="mt-4 text-lg font-bold">Bạn chưa xem phim nào</p>
          <Link to="/" className="mt-6 rounded-md bg-brand px-6 py-2.5 text-sm font-bold shadow-red">
            Xem phim ngay
          </Link>
        </div>
      )}
      <ul className="space-y-3">
        {items?.map((m) => {
          const p = pct(m.progress);
          const done = p >= 0.95;
          return (
            <li key={m.id} className="group flex items-center gap-4 rounded-xl border border-white/5 bg-ink-800/70 p-3 transition hover:border-white/20">
              <Link to={`/movie/${encodeURIComponent(m.id)}`} className="shrink-0">
                <Poster src={m.poster} title={m.title} className="h-24 w-16 rounded-md" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/movie/${encodeURIComponent(m.id)}`} className="block truncate font-bold hover:text-brand-soft">
                  {m.title}
                </Link>
                <p className="mt-0.5 text-xs text-white/50">
                  {done ? 'Đã xem xong' : `Dừng ở ${fmtTime(m.progress.position)}`}
                  {m.progress.duration > 0 && !done ? ` / ${fmtTime(m.progress.duration)}` : ''}
                </p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full bg-brand" style={{ width: `${Math.round(p * 100)}%` }} />
                </div>
              </div>
              <Link
                to={`/watch/${encodeURIComponent(m.id)}`}
                className="hidden rounded-md bg-white/10 px-4 py-2 text-xs font-bold transition hover:bg-brand sm:block"
              >
                {done ? 'Xem lại' : 'Xem tiếp'}
              </Link>
              <button
                onClick={() => void remove(m.id)}
                aria-label={`Xóa ${m.title} khỏi lịch sử`}
                className="rounded-full p-2 text-white/40 transition hover:bg-white/10 hover:text-brand-soft"
              >
                <Trash2 size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
