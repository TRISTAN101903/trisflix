import { useEffect, useState } from 'react';
import './Intro.css';

const LETTERS = 'TRISFLIX'.split('');
const KEY = 'trisflix-intro';

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Màn mở đầu: chữ TRISFLIX lướt vào. Hiện một lần mỗi lần mở app, chạm vào để bỏ qua. */
export default function Intro() {
  const [show, setShow] = useState(() => !alreadySeen());
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* bỏ qua */
    }
    const t = window.setTimeout(() => setShow(false), 3100);
    return () => window.clearTimeout(t);
  }, [show]);

  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => setShow(false), 260);
    return () => window.clearTimeout(t);
  }, [closing]);

  if (!show) return null;
  return (
    <div className={`intro${closing ? ' closing' : ''}`} role="presentation" onClick={() => setClosing(true)}>
      <div className="intro-glow" aria-hidden="true" />
      <h1 className="intro-word" aria-label="TRISFLIX">
        {LETTERS.map((ch, i) => (
          <span key={i} aria-hidden="true" className={`intro-letter${i >= 4 ? ' red' : ''}`} style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ))}
      </h1>
      <div className="intro-line" aria-hidden="true" />
      <p className="intro-tag">Phim hay mỗi ngày</p>
    </div>
  );
}
