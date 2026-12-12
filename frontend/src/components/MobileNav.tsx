import { Home, ListVideo, Search, User } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function MobileNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (pathname.startsWith('/watch/')) return null;
  const items = [
    { to: '/', label: 'Trang chủ', icon: Home, end: true },
    { to: '/browse', label: 'Tìm phim', icon: Search, end: false },
    { to: '/my-list', label: 'Danh sách', icon: ListVideo, end: false },
    { to: user ? '/history' : '/login', label: user ? 'Của tôi' : 'Đăng nhập', icon: User, end: false },
  ];
  return (
    <nav
      aria-label="Điều hướng"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/95 backdrop-blur-md lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={label}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition ${
                  isActive ? 'text-brand-soft' : 'text-white/55'
                }`
              }
            >
              <Icon size={21} />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
