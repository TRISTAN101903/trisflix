import { env } from '../config/env.js';
import { run, transaction } from '../db/connection.js';

/** Phim hiện đại nổi tiếng (thứ tự = độ nổi bật). Lấy poster, mô tả và trailer từ Apple iTunes Store, không cần khóa. */
export const FAMOUS: string[] = [
  'Avengers: Endgame', 'Spider-Man: No Way Home', 'Top Gun: Maverick', 'Avatar: The Way of Water', 'Oppenheimer',
  'Barbie', 'Dune: Part Two', 'Inside Out 2', 'Deadpool & Wolverine', 'Joker', 'Parasite', 'Inception', 'Interstellar',
  'The Dark Knight', 'Avengers: Infinity War', 'John Wick: Chapter 4', 'Mission: Impossible - Dead Reckoning Part One',
  'Black Panther', 'Guardians of the Galaxy Vol. 3', 'Everything Everywhere All at Once', 'Dune', 'The Batman',
  'Furious 7', 'Fast X', 'Mad Max: Fury Road', 'Wonka', 'Wicked', 'Gladiator II', 'Moana', 'Coco', 'Encanto',
  'Frozen II', 'Zootopia', 'Toy Story 4', 'The Super Mario Bros. Movie', 'Spider-Man: Across the Spider-Verse',
  'Spider-Man: Into the Spider-Verse', 'Kung Fu Panda 4', 'Despicable Me 4', 'Thor: Ragnarok', 'Black Panther: Wakanda Forever',
  'Doctor Strange in the Multiverse of Madness', 'Jurassic World', 'Jurassic World Dominion', 'Godzilla x Kong: The New Empire',
  'Ready Player One', 'Bohemian Rhapsody', 'La La Land', 'The Greatest Showman', 'A Quiet Place', 'Get Out', 'The Conjuring',
  'Smile', 'Knives Out', 'Glass Onion', 'Sinners', 'Superman', 'A Minecraft Movie', 'Wicked: For Good', 'Zootopia 2',
];

const GENRE_MAP: Record<string, string> = {
  'action & adventure': 'hanh-dong', action: 'hanh-dong', adventure: 'hanh-dong', comedy: 'hai', drama: 'chinh-kich',
  horror: 'kinh-di', thriller: 'hinh-su', 'sci-fi & fantasy': 'vien-tuong', 'science fiction': 'vien-tuong',
  romance: 'lang-man', 'kids & family': 'gia-dinh', animation: 'hoat-hinh', anime: 'hoat-hinh', documentary: 'tai-lieu',
  classics: 'chinh-kich', fantasy: 'gia-tuong', musicals: 'chinh-kich', music: 'chinh-kich',
};

interface ItunesItem {
  trackId?: number;
  trackName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  longDescription?: string;
  shortDescription?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  trackTimeMillis?: number;
}

export function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

let syncing = false;

async function lookup(title: string): Promise<ItunesItem | null> {
  const p = new URLSearchParams({ term: title, media: 'movie', entity: 'movie', country: 'us', limit: '5' });
  const res = await fetch(`https://itunes.apple.com/search?${p.toString()}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
  const data = (await res.json()) as { results?: ItunesItem[] };
  const want = norm(title);
  const ok = (data.results || []).filter((r) => r.trackId && r.trackName && r.previewUrl);
  return ok.find((r) => norm(r.trackName!) === want) ?? ok.find((r) => norm(r.trackName!).startsWith(want) && norm(r.trackName!).length <= want.length + 6) ?? null;
}

function save(it: ItunesItem, idx: number): void {
  const id = `itunes-${it.trackId}`;
  const y = Number.parseInt((it.releaseDate || '').slice(0, 4), 10);
  const poster = (it.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/600x900bb.') || null;
  const mins = it.trackTimeMillis ? Math.round(it.trackTimeMillis / 60000) : null;
  const overview = (it.longDescription || it.shortDescription || '').replace(/\s+/g, ' ').trim().slice(0, 700);
  transaction(() => {
    run(
      `INSERT INTO movies (id, title, year, overview, poster, backdrop, source, source_ref, video_url, video_mime, runtime_min, popularity, credit)
       VALUES (?, ?, ?, ?, ?, NULL, 'itunes', ?, ?, 'video/mp4', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, overview = excluded.overview, poster = excluded.poster,
         video_url = excluded.video_url, popularity = excluded.popularity`,
      [
        id,
        it.trackName!,
        Number.isFinite(y) ? y : null,
        overview,
        poster,
        String(it.trackId),
        it.previewUrl!,
        mins,
        300000 - idx * 1000,
        'Thông tin và trailer: Apple iTunes Store. Đây không phải bản phim đầy đủ.',
      ],
    );
    const genre = GENRE_MAP[(it.primaryGenreName || '').toLowerCase()] || 'chinh-kich';
    run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [id, genre]);
    run('INSERT OR REPLACE INTO movie_lists (movie_id, list_id, rank) VALUES (?, ?, ?)', [id, 'itunes-hot', idx]);
  });
}

/** Mỗi lần gọi cách nhau ~3 giây vì Apple giới hạn khoảng 20 lượt/phút. */
export async function syncItunes(): Promise<{ added: number; errors: number }> {
  if (!env.itunesSync || syncing) return { added: 0, errors: 0 };
  syncing = true;
  let added = 0;
  let errors = 0;
  try {
    for (let i = 0; i < FAMOUS.length; i++) {
      try {
        const it = await lookup(FAMOUS[i]);
        if (it) {
          save(it, i);
          added += 1;
        }
      } catch (err) {
        errors += 1;
        console.warn(`[TRISFLIX] iTunes bỏ qua "${FAMOUS[i]}":`, (err as Error).message);
        if (errors >= 5) break;
      }
      await new Promise((r) => setTimeout(r, 3200));
    }
  } finally {
    syncing = false;
  }
  return { added, errors };
}
