import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { errMsg } from '../api/client';
import Logo from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';
  const isLogin = mode === 'login';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={from} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (isLogin) await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const field =
    'w-full rounded-lg border border-white/15 bg-black/50 px-4 py-3.5 text-sm outline-none transition placeholder:text-white/35 focus:border-brand focus:bg-black/70';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-brand/25 blur-[140px]" />
        <div className="absolute -bottom-48 -right-32 h-[520px] w-[520px] rounded-full bg-brand-dark/40 blur-[150px]" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/70" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-ink-900/80 p-7 shadow-card backdrop-blur-xl md:p-9"
      >
        <Logo className="mb-6 justify-center" />
        <h1 className="text-2xl font-black tracking-tight">{isLogin ? 'Chào mừng trở lại' : 'Tạo tài khoản'}</h1>
        <p className="mt-1 text-sm text-white/55">
          {isLogin ? 'Đăng nhập để lưu danh sách và xem tiếp phim đang dở.' : 'Miễn phí, chỉ mất vài giây.'}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-3.5" noValidate>
          {!isLogin && (
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên hiển thị"
              autoComplete="name"
              aria-label="Tên hiển thị"
              className={field}
              required
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            autoComplete="email"
            aria-label="Email"
            className={field}
            required
          />
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isLogin ? 'Mật khẩu' : 'Mật khẩu (ít nhất 6 ký tự)'}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              aria-label="Mật khẩu"
              className={`${field} pr-12`}
              required
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
            >
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="rounded-lg border border-brand/40 bg-brand/10 px-3.5 py-2.5 text-sm text-brand-soft"
            >
              {error}
            </motion.p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-3.5 text-sm font-extrabold shadow-red transition hover:bg-brand-glow active:scale-[0.98] disabled:opacity-60"
          >
            {busy && <Loader2 size={18} className="animate-spin" />}
            {isLogin ? 'Đăng nhập' : 'Đăng ký'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-white/55">
          {isLogin ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}{' '}
          <Link to={isLogin ? '/register' : '/login'} state={location.state} className="font-bold text-white hover:text-brand-soft">
            {isLogin ? 'Đăng ký ngay' : 'Đăng nhập'}
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-white/35">
          <Link to="/" className="hover:text-white/70">
            ← Xem phim không cần đăng nhập
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
