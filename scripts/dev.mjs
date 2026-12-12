// Chạy backend (cổng 4000) và frontend (cổng 5173) cùng lúc khi phát triển.
import { spawn } from 'node:child_process';

const run = (name, args) => {
  const p = spawn('npm', args, { stdio: 'inherit', shell: true });
  p.on('exit', (code) => {
    console.log(`[${name}] dừng (mã ${code})`);
    process.exit(code ?? 0);
  });
  return p;
};
run('backend', ['run', 'dev', '--prefix', 'backend']);
run('frontend', ['run', 'dev', '--prefix', 'frontend']);
