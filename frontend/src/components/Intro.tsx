import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';

const LETTERS = 'TRISFLIX'.split('');
const KEY = 'trisflix-intro';

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Màn mở đầu: chữ TRISFLIX lướt vào. Chỉ hiện một lần mỗi lần mở app, chạm vào để bỏ qua. */
export default function Intro() {
  const [show, setShow] = useState(() => !alreadySeen());

  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* bỏ qua */
    }
    const t = window.setTimeout(() => setShow(false), 3000);
    return () => window.clearTimeout(t);
  }, [show]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="intro"
          role="presentation"
          onClick={() => setShow(false)}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-ink-950"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.06 }}
          transition={{ duration: 0.6, ease: 'easeInOut' }}
        >
          <motion.div
            aria-hidden="true"
            className="absolute h-[60vmin] w-[60vmin] rounded-full bg-brand/30 blur-[90px]"
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1.2 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
          />
          <h1 className="relative flex" aria-label="TRISFLIX">
            {LETTERS.map((ch, i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className={`text-[13vw] font-black leading-none sm:text-7xl ${i >= 4 ? 'text-gradient-red' : 'text-white'}`}
                style={{ letterSpacing: '0.06em' }}
                initial={{ opacity: 0, x: -70, filter: 'blur(14px)' }}
                animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                transition={{ delay: 0.2 + i * 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                {ch}
              </motion.span>
            ))}
          </h1>
          <motion.div
            aria-hidden="true"
            className="relative mt-5 h-[3px] w-[56vw] max-w-[340px] origin-left rounded-full bg-gradient-to-r from-brand-dark via-brand to-brand-glow"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ delay: 1.1, duration: 0.7, ease: 'easeOut' }}
          />
          <motion.p
            className="relative mt-4 text-xs font-semibold uppercase tracking-[0.35em] text-white/60"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.5, duration: 0.6 }}
          >
            Phim hay mỗi ngày
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
