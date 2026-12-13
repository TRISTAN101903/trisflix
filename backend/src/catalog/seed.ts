import { run, transaction, one } from '../db/connection.js';
import { GENRES } from './genres.js';

const BUCKET = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';
const BLENDER_CREDIT = '© Blender Foundation — giấy phép Creative Commons BY 3.0';

interface Seed {
  id: string;
  title: string;
  year: number;
  overview: string;
  file: string;
  image: string;
  runtime: number;
  genres: string[];
  site: string;
}

const BLENDER: Seed[] = [
  {
    id: 'blender-big-buck-bunny',
    title: 'Big Buck Bunny',
    year: 2008,
    overview:
      'Chú thỏ khổng lồ hiền lành thức dậy giữa khu rừng yên bình, nhưng ba con gặm nhấm tinh nghịch liên tục chọc phá. Khi sự kiên nhẫn cạn dần, chú quyết định dạy cho chúng một bài học nhớ đời.',
    file: 'BigBuckBunny.mp4',
    image: 'BigBuckBunny.jpg',
    runtime: 10,
    genres: ['hoat-hinh', 'hai'],
    site: 'https://peach.blender.org/',
  },
  {
    id: 'blender-sintel',
    title: 'Sintel',
    year: 2010,
    overview:
      'Cô gái Sintel dấn thân vào hành trình đầy hiểm nguy để tìm lại chú rồng con mà cô từng cứu sống và nuôi dưỡng. Một câu chuyện về mất mát, lòng dũng cảm và tình bạn.',
    file: 'Sintel.mp4',
    image: 'Sintel.jpg',
    runtime: 15,
    genres: ['hoat-hinh', 'hanh-dong'],
    site: 'https://durian.blender.org/',
  },
  {
    id: 'blender-tears-of-steel',
    title: 'Tears of Steel',
    year: 2012,
    overview:
      'Tại Amsterdam tương lai, một nhóm chiến binh và nhà khoa học tìm cách cứu nhân loại khỏi cuộc nổi dậy của những cỗ máy bằng cách quay ngược thời gian về khoảnh khắc mọi chuyện bắt đầu.',
    file: 'TearsOfSteel.mp4',
    image: 'TearsOfSteel.jpg',
    runtime: 12,
    genres: ['vien-tuong', 'hanh-dong'],
    site: 'https://mango.blender.org/',
  },
  {
    id: 'blender-elephants-dream',
    title: "Elephants Dream",
    year: 2006,
    overview:
      'Hai người đàn ông kỳ lạ lạc bước trong một cỗ máy khổng lồ bí ẩn. Một người dẫn dắt, người kia nghi ngờ — và cả hai sắp khám phá sự thật về thế giới họ đang sống.',
    file: 'ElephantsDream.mp4',
    image: 'ElephantsDream.jpg',
    runtime: 11,
    genres: ['hoat-hinh', 'vien-tuong'],
    site: 'https://orange.blender.org/',
  },
];

export function seedGenres(): void {
  for (const g of GENRES) {
    run(
      `INSERT INTO genres (id, name, sort) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort = excluded.sort`,
      [g.id, g.name, g.sort],
    );
  }
}

/** Phim mở của Blender Foundation (CC BY): luôn có sẵn, đảm bảo web không bao giờ trống. */
export function seedBlender(): void {
  transaction(() => {
    for (const m of BLENDER) {
      const image = `${BUCKET}/images/${m.image}`;
      run(
        `INSERT INTO movies (id, title, year, overview, poster, backdrop, source, source_ref, video_url, video_mime, runtime_min, popularity, featured, credit)
         VALUES (?, ?, ?, ?, ?, ?, 'blender', ?, ?, 'video/mp4', ?, 500000, 1, ?)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, overview = excluded.overview, poster = excluded.poster,
           backdrop = excluded.backdrop, video_url = excluded.video_url, runtime_min = excluded.runtime_min, credit = excluded.credit`,
        [m.id, m.title, m.year, m.overview, image, image, m.site, `${BUCKET}/${m.file}`, m.runtime, BLENDER_CREDIT],
      );
      for (const g of m.genres) {
        run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [m.id, g]);
      }
    }
  });
}

/** Dọn phim cũ: bỏ phim Internet Archive (nếu đã tắt) và phim YouTube có năm sản xuất cũ hơn mốc. */
export function purgeOld(minYear: number, dropArchive: boolean): number {
  let n = 0;
  transaction(() => {
    if (dropArchive) n += Number(run("DELETE FROM movies WHERE source = 'archive'").changes || 0);
    n += Number(run("DELETE FROM movies WHERE source = 'youtube' AND year IS NOT NULL AND year < ?", [minYear]).changes || 0);
  });
  return n;
}

export function movieCount(): number {
  return one<{ c: number }>('SELECT COUNT(*) AS c FROM movies WHERE unplayable = 0')?.c ?? 0;
}
