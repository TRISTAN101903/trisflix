import { Download } from 'lucide-react';
import { useInstall } from '../hooks/useInstall';
import Logo from './Logo';

export default function Footer() {
  const { available, install } = useInstall();
  return (
    <footer className="mt-16 border-t border-white/10 px-4 pb-28 pt-10 text-sm text-white/45 md:px-12 lg:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo />
        {available && (
          <button
            onClick={() => void install()}
            className="inline-flex items-center gap-2 rounded-md border border-white/20 px-4 py-2 text-xs font-bold text-white/80 transition hover:border-brand hover:text-white"
          >
            <Download size={15} /> Cài TRISFLIX về điện thoại
          </button>
        )}
      </div>
      <p className="mt-5 max-w-3xl leading-relaxed">
        Phim “Full” đến từ các kho phim công khai: Internet Archive (phạm vi công cộng / giấy phép mở) và phim mở của
        Blender Foundation (CC BY), cùng phim full từ các kênh YouTube phim miễn phí (phát bằng trình phát nhúng của YouTube). Phim “Trailer” hiển thị thông tin và trailer từ TMDB và Apple iTunes Store. Sản phẩm này dùng TMDB API
        nhưng không được TMDB xác nhận hay chứng nhận.
      </p>
      <p className="mt-3">© {new Date().getFullYear()} TRISFLIX</p>
    </footer>
  );
}
