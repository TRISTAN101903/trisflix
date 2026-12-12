import { Router } from 'express';
import { z } from 'zod';
import { one, run } from '../db/connection.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { createId, hashPassword, signToken, verifyPassword } from '../utils/auth.js';

const router = Router();

// Giới hạn đơn giản: 20 lần / 10 phút / IP cho đăng nhập & đăng ký
const hits = new Map<string, { n: number; reset: number }>();
function limiter(req: AuthedRequest, res: import('express').Response, next: import('express').NextFunction) {
  const ip = req.ip || 'x';
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) hits.set(ip, { n: 1, reset: now + 10 * 60 * 1000 });
  else if (++h.n > 20) {
    res.status(429).json({ error: 'Bạn thử quá nhiều lần, hãy đợi vài phút rồi thử lại.' });
    return;
  }
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}, 5 * 60 * 1000).unref();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Tên cần ít nhất 2 ký tự.').max(40),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.').max(120),
  password: z.string().min(6, 'Mật khẩu cần ít nhất 6 ký tự.').max(100),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ.'),
  password: z.string().min(1, 'Hãy nhập mật khẩu.').max(100),
});

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
}

function session(u: { id: string; email: string; name: string }) {
  return {
    token: signToken({ sub: u.id, name: u.name, email: u.email }),
    user: { id: u.id, email: u.email, name: u.name },
  };
}

router.post('/register', limiter, (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    return;
  }
  const { name, email, password } = parsed.data;
  if (one('SELECT id FROM users WHERE email = ?', [email])) {
    res.status(409).json({ error: 'Email này đã được đăng ký.' });
    return;
  }
  const id = createId();
  run('INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?)', [id, email, name, hashPassword(password)]);
  res.status(201).json(session({ id, email, name }));
});

router.post('/login', limiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    return;
  }
  const u = one<UserRow>('SELECT id, email, name, password_hash FROM users WHERE email = ?', [parsed.data.email]);
  if (!u || !verifyPassword(parsed.data.password, u.password_hash)) {
    res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
    return;
  }
  res.json(session(u));
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const u = one<UserRow>('SELECT id, email, name, password_hash FROM users WHERE id = ?', [req.user!.sub]);
  if (!u) {
    res.status(401).json({ error: 'Tài khoản không còn tồn tại, hãy đăng ký lại.' });
    return;
  }
  res.json({ user: { id: u.id, email: u.email, name: u.name } });
});

export default router;
