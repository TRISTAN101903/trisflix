import { useState } from 'react';

interface Props {
  src: string | null;
  title: string;
  className?: string;
  eager?: boolean;
}

/** Ảnh poster, nếu lỗi thì hiện khung gradient có chữ cái đầu của phim. */
export default function Poster({ src, title, className = '', eager }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-ink-600 via-ink-700 to-brand-dark/50 text-4xl font-black text-white/40 ${className}`}
        aria-label={title}
      >
        {title.trim().charAt(0).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={title}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`bg-ink-700 object-cover ${className}`}
    />
  );
}
