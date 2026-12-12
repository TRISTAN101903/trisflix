import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import type { Movie } from '../api/types';
import { useAuth } from './AuthContext';

interface ListState {
  ids: Set<string>;
  has: (id: string) => boolean;
  toggle: (id: string) => Promise<void>;
  /** tăng mỗi lần danh sách đổi, để trang "Danh sách" tải lại */
  version: number;
}

const Ctx = createContext<ListState | null>(null);

export function ListProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!user) {
      setIds(new Set());
      return;
    }
    let alive = true;
    api<{ items: Movie[]; ids: string[] }>('/me/bookmarks')
      .then((r) => alive && setIds(new Set(r.ids)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user]);

  const toggle = useCallback(
    async (id: string) => {
      if (!user) {
        navigate('/login', { state: { from: location.pathname + location.search } });
        return;
      }
      const had = ids.has(id);
      const next = new Set(ids);
      if (had) next.delete(id);
      else next.add(id);
      setIds(next); // cập nhật ngay cho mượt
      try {
        await api(`/me/bookmarks/${encodeURIComponent(id)}`, { method: had ? 'DELETE' : 'PUT' });
        setVersion((v) => v + 1);
      } catch {
        setIds(ids); // lỗi thì trả lại như cũ
      }
    },
    [user, ids, navigate, location.pathname, location.search],
  );

  const value = useMemo(() => ({ ids, has: (id: string) => ids.has(id), toggle, version }), [ids, toggle, version]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useList(): ListState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useList phải nằm trong ListProvider');
  return v;
}
