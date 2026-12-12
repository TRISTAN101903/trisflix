import { AnimatePresence, motion } from 'framer-motion';
import { Download, History, ListVideo, LogOut, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useInstall } from '../hooks/useInstall';
import Logo from './Logo';

const links = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/browse', label: 'Phim', end: false },
  { to: '/my-list', label: 'Danh sách của tôi', end: false },
  { to: '/history', label: 'Lịch sử xem', end: false },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const { available, install } = useInstall();
  const navigate = useNavigate();
  const location = useLocation();
  const [solid, setSolid] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenu(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/browse?q=${encodeURIComponent(term)}` : '/browse');
    setSearchOpen(false);
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
        solid ? 'bg-ink-950/90 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.9)] backdrop-blur-md' : 'bg-gradient-to-b from-black/80 to-transparent'
      }`}
    >
      <div className="flex h-16 items-center gap-6 px-4 md:px-12">
        <Logo />
        <nav className="hidden items-center gap-5 lg:flex" aria-label="Điều hướng chính">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `text-sm font-semibold transition hover:text-white ${isActive ? 'text-white' : 'text-white/60'}`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <form onSubmit={submit} className="hidden items-center md:flex">
            <AnimatePresence initial={false}>
              {searchOpen && (
                <motion.input
                  key="input"
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onBlur={() => !q && setSearchOpen(false)}
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 240, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  placeholder="Tìm phim..."
                  aria-label="Tìm phim"
                  className="mr-1 rounded-md border border-white/25 bg-black/70 px-3 py-1.5 text-sm outline-none placeholder:text-white/40 focus:border-brand"
                />
              )}
            </AnimatePresence>
            <button
              type={searchOpen && q ? 'submit' : 'button'}
              onClick={() => !searchOpen && setSearchOpen(true)}
              aria-label="Tìm kiếm"
              className="rounded-full p-2 text-white/80 transition hover:text-white"
            >
              {searchOpen && !q ? <X size={20} onClick={() => setSearchOpen(false)} /> : <Search size={20} />}
            </button>
          </form>
          <Link to="/browse" state={{ focus: true }} aria-label="Tìm kiếm" className="rounded-full p-2 text-white/80 md:hidden">
            <Search size={21} />
          </Link>

          {user ? (
            <div className="relative">
              <button
                onClick={() => setMenu((v) => !v)}
                aria-label="Tài khoản"
                aria-expanded={menu}
                className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-brand to-brand-dark text-sm font-black shadow-red"
              >
                {user.name.trim().charAt(0).toUpperCase()}
              </button>
              <AnimatePresence>
                {menu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-xl border border-white/10 bg-ink-800/95 p-1.5 shadow-card backdrop-blur"
                    >
                      <div className="border-b border-white/10 px-3 py-2.5">
                        <p className="truncate text-sm font-bold">{user.name}</p>
                        <p className="truncate text-xs text-white/50">{user.email}</p>
                      </div>
                      <MenuLink to="/my-list" icon={<ListVideo size={17} />} label="Danh sách của tôi" />
                      <MenuLink to="/history" icon={<History size={17} />} label="Lịch sử xem" />
                      {available && (
                        <button onClick={() => void install()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-white/80 hover:bg-white/10">
                          <Download size={17} /> Cài ứng dụng
                        </button>
                      )}
                      <button
                        onClick={() => {
                          logout();
                          setMenu(false);
                          navigate('/');
                        }}
                        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-brand-soft hover:bg-white/10"
                      >
                        <LogOut size={17} /> Đăng xuất
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              to="/login"
              className="rounded-md bg-brand px-4 py-1.5 text-sm font-bold shadow-red transition hover:bg-brand-glow active:scale-95"
            >
              Đăng nhập
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/80 hover:bg-white/10">
      {icon} {label}
    </Link>
  );
}
