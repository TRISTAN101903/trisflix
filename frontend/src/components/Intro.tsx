import { useEffect, useState, type CSSProperties } from 'react';
import { LogoMark } from './Logo';
import './Intro.css';

const LETTERS = 'TRISFLIX'.split('');
const KEY = 'trisflix-intro';

// Các đốm sáng bay lên: vị trí ngang, kích thước, độ lệch, thời gian, độ trễ
const DOTS = [
  [8, 3, -30, 2.6, 0.5], [17, 2, 24, 3.0, 0.9], [26, 4, -18, 2.8, 0.3], [35, 2, 30, 3.2, 1.2],
  [44, 3, -12, 2.5, 0.7], [53, 2, 20, 3.1, 0.2], [62, 4, -26, 2.7, 1.0], [71, 2, 16, 3.0, 0.6],
  [80, 3, -22, 2.9, 0.4], [88, 2, 28, 2.6, 1.1], [95, 3, -10, 3.1, 0.8], [3, 2, 14, 2.8, 1.3],
];

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Màn mở đầu điện ảnh: logo bật ra, chữ TRISFLIX trồi lên, ánh sáng quét ngang rồi phóng vào app.
 *  Hiện một lần mỗi lần mở app, chạm vào để bỏ qua. */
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
    const t = window.setTimeout(() => setShow(false), 3750);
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
      <div className="intro-bg" aria-hidden="true" />
      <div className="intro-beam b1" aria-hidden="true" />
      <div className="intro-beam b2" aria-hidden="true" />
      <div className="intro-dots" aria-hidden="true">
        {DOTS.map(([x, s, dx, t, d], i) => (
          <span key={i} className="intro-dot" style={{ '--x': `${x}%`, '--s': `${s}px`, '--dx': `${dx}px`, '--t': `${t}s`, '--d': `${d}s` } as CSSProperties} />
        ))}
      </div>
      <div className="intro-stage">
        <div className="intro-mark" aria-hidden="true">
          <span className="intro-ring" />
          <LogoMark size={72} />
        </div>
        <div style={{ position: 'relative', overflow: 'hidden', padding: '4px 26px' }}>
          <h1 className="intro-word" aria-label="TRISFLIX">
            {LETTERS.map((ch, i) => (
              <span key={i} aria-hidden="true" className={`intro-l${i >= 4 ? ' red' : ''}`}>
                <span className="intro-c" style={{ '--i': i } as CSSProperties}>
                  {ch}
                </span>
              </span>
            ))}
          </h1>
          <span className="intro-scan" aria-hidden="true" />
        </div>
        <div className="intro-line" aria-hidden="true" />
        <p className="intro-tag">Phim hay mỗi ngày</p>
      </div>
    </div>
  );
}
