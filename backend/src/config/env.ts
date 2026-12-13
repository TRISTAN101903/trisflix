import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// backend/src/config -> gốc dự án
export const PROJECT_ROOT = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(PROJECT_ROOT, 'backend/.env') });

function resolveFromRoot(p: string | undefined, fallback: string): string {
  const target = p && p.trim() ? p.trim() : fallback;
  return path.isAbsolute(target) ? target : path.resolve(PROJECT_ROOT, target);
}

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || (isProd ? '' : 'trisflix-dev-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  sqliteDbPath: resolveFromRoot(process.env.SQLITE_DB_PATH, 'backend/data/trisflix.sqlite'),
  // Phim cũ từ Internet Archive: mặc định TẮT (bật lại: ARCHIVE_SYNC=true)
  archiveSync: process.env.ARCHIVE_SYNC === 'true',
  // Chỉ nhận phim YouTube sản xuất từ năm này trở đi (khi đoán được năm từ tiêu đề/mô tả)
  youtubeMinYear: Math.max(1950, Math.min(2030, Number(process.env.YOUTUBE_MIN_YEAR || 2005))),
  // API Read Access Token (v4) của TMDB: dùng qua Authorization: Bearer, chỉ ở backend. ĐẶT TRONG BIẾN MÔI TRƯỜNG, KHÔNG GHI VÀO CODE.
  tmdbReadToken: (process.env.TMDB_READ_ACCESS_TOKEN || '').trim(),
  // Khóa TMDB (miễn phí tại themoviedb.org). Có khóa thì thêm phim hot/poster/trailer từ TMDB.
  tmdbKey: (process.env.TMDB_API_KEY || '').trim(),
  // Khóa YouTube Data API (miễn phí) để lấy phim full từ các kênh phim miễn phí chính thức.
  youtubeKey: (process.env.YOUTUBE_API_KEY || '').trim(),
  // Danh sách kênh: "tênkênh:thểloại" ngăn bằng dấu phẩy. Tên = handle (không cần @) hoặc mã kênh UC...
  youtubeChannels:
    process.env.YOUTUBE_CHANNELS ||
    'FilmRiseMovies:hanh-dong,Popcornflix:chinh-kich,WatchMoviesNow:kinh-di,FREEMOVIESYT:chinh-kich,FreeMoviesByCONtv:chinh-kich,LionHeartFilmWorks:chinh-kich,Kho phim Việt:chinh-kich:phim-viet,Viện phim Việt Nam:chinh-kich:phim-viet',
  // Tìm phim full theo chủ đề trên YouTube (chỉ video bật giấy phép Creative Commons, cho nhúng, dài trên 60 phút).
  // Định dạng: "từ khóa:thểloại:hàng", ngăn bằng dấu phẩy.
  youtubeSearches:
    process.env.YOUTUBE_SEARCHES ||
    'full movie:chinh-kich,full movie action:hanh-dong,full movie horror:kinh-di,full movie comedy:hai,full movie science fiction:vien-tuong,full movie animation:hoat-hinh,full movie romance:lang-man,phim Việt Nam full:chinh-kich:phim-viet,phim hành động full:hanh-dong,phim hài full:hai,phim kinh dị full:kinh-di',
  // Lấy trailer phim hiện đại nổi tiếng từ Apple iTunes Store (không cần khóa). Tắt: ITUNES_SYNC=false
  itunesSync: process.env.ITUNES_SYNC !== 'false',
  archivePerGenre: Math.max(8, Math.min(120, Number(process.env.ARCHIVE_PER_GENRE || 40))),
};

if (!env.jwtSecret) {
  throw new Error('FATAL: thiếu JWT_SECRET trong môi trường production.');
}
