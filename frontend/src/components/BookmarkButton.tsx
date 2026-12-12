import { motion } from 'framer-motion';
import { Check, Plus } from 'lucide-react';
import { useList } from '../context/ListContext';

interface Props {
  movieId: string;
  variant?: 'card' | 'round' | 'pill';
}

export default function BookmarkButton({ movieId, variant = 'round' }: Props) {
  const { has, toggle } = useList();
  const on = has(movieId);
  const label = on ? 'Bỏ khỏi danh sách của tôi' : 'Thêm vào danh sách của tôi';

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void toggle(movieId);
  };

  if (variant === 'pill') {
    return (
      <motion.button
        whileTap={{ scale: 0.95 }}
        onClick={onClick}
        aria-pressed={on}
        className="inline-flex items-center gap-2 rounded-md bg-white/15 px-5 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/25"
      >
        {on ? <Check size={18} /> : <Plus size={18} />}
        {on ? 'Đã lưu' : 'Danh sách'}
      </motion.button>
    );
  }

  const size = variant === 'card' ? 'h-8 w-8' : 'h-11 w-11';
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={`${size} flex items-center justify-center rounded-full border border-white/30 bg-black/60 text-white backdrop-blur transition hover:border-white hover:bg-black/80 ${
        on ? '!border-brand !bg-brand' : ''
      }`}
    >
      {on ? <Check size={variant === 'card' ? 16 : 20} /> : <Plus size={variant === 'card' ? 16 : 20} />}
    </motion.button>
  );
}
