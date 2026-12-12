export interface GenreDef {
  id: string;
  name: string;
  sort: number;
  /** Truy vấn Lucene gửi tới Internet Archive (rỗng = không tự lấy) */
  query: string;
}

export const GENRES: GenreDef[] = [
  { id: 'hanh-dong', name: 'Hành động & Phiêu lưu', sort: 1, query: 'collection:feature_films AND subject:(action OR adventure OR western)' },
  { id: 'kinh-di', name: 'Kinh dị', sort: 2, query: 'collection:feature_films AND subject:(horror)' },
  { id: 'vien-tuong', name: 'Khoa học viễn tưởng', sort: 3, query: 'collection:feature_films AND subject:("science fiction" OR "sci-fi" OR scifi)' },
  { id: 'hai', name: 'Hài', sort: 4, query: 'collection:feature_films AND subject:(comedy)' },
  { id: 'chinh-kich', name: 'Chính kịch', sort: 5, query: 'collection:feature_films AND subject:(drama)' },
  { id: 'lang-man', name: 'Lãng mạn', sort: 6, query: 'collection:feature_films AND subject:(romance)' },
  { id: 'hinh-su', name: 'Hình sự & Bí ẩn', sort: 7, query: '(collection:film_noir OR (collection:feature_films AND subject:(crime OR mystery OR "film noir")))' },
  { id: 'hoat-hinh', name: 'Hoạt hình', sort: 8, query: '(collection:animationandcartoons OR (collection:feature_films AND subject:(animation)))' },
  { id: 'gia-tuong', name: 'Giả tưởng', sort: 10, query: '' },
  { id: 'gia-dinh', name: 'Gia đình', sort: 11, query: '' },
  { id: 'chien-tranh', name: 'Chiến tranh', sort: 12, query: '' },
  { id: 'tai-lieu', name: 'Tài liệu & Lịch sử', sort: 13, query: '' },
  { id: 'phim-cam', name: 'Phim câm kinh điển', sort: 9, query: 'collection:silent_films' },
];

/** Mã thể loại TMDB -> thể loại của TRISFLIX */
export const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'hanh-dong', 12: 'hanh-dong', 37: 'hanh-dong',
  27: 'kinh-di', 878: 'vien-tuong', 35: 'hai', 18: 'chinh-kich', 10749: 'lang-man',
  80: 'hinh-su', 9648: 'hinh-su', 53: 'hinh-su',
  16: 'hoat-hinh', 14: 'gia-tuong', 10751: 'gia-dinh', 10752: 'chien-tranh', 99: 'tai-lieu', 36: 'tai-lieu',
};

export const ADULT_WORDS = /\b(adult|xxx|erotic|porn|nudist|sex)\b/i;
