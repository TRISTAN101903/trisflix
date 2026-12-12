import { Link } from 'react-router-dom';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="tfg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4b58" />
          <stop offset="1" stopColor="#a30f1c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#tfg)" />
      <rect x="13" y="14" width="38" height="9" rx="2.5" fill="#fff" />
      <rect x="23" y="14" width="9" height="36" rx="2.5" fill="#fff" />
      <path d="M38 31 L38 49 L52 40 Z" fill="#fff" />
    </svg>
  );
}

export default function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" aria-label="TRISFLIX — trang chủ" className={`flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[19px] font-black leading-none tracking-[0.14em]">
        TRIS<span className="text-gradient-red">FLIX</span>
      </span>
    </Link>
  );
}
