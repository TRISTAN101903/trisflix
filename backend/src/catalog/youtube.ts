import { env } from '../config/env.js';
import { run, transaction } from '../db/connection.js';

const API = 'https://www.googleapis.com/youtube/v3';
const MIN_SECONDS = 60 * 60; // chỉ lấy video dài từ 60 phút (phim thật, không phải clip/trailer)

export function youtubeEnabled(): boolean {
  return !!env.youtubeKey;
}

async function yt(path: string, params: Record<string, string>): Promise<unknown> {
  const p = new URLSearchParams({ ...params, key: env.youtubeKey });
  const res = await fetch(`${API}${path}?${p.toString()}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`YouTube HTTP ${res.status}`);
  return res.json();
}

export function parseIsoDuration(d: string | undefined): number {
  const m = (d || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
}

export function cleanTitle(t: string): string {
  return t
    .replace(/[\(\[]\s*(full|complete)?\s*(movie|film)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\|\-–—:]\s*(full|complete)\s*(length\s*)?(movie|film).*$/i, '')
    .replace(/\s*(full|complete)\s*(length\s*)?(movie|film)\s*(in\s*)?(hd|english)?\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || t.trim();
}

/** "tên:thểloại:hàng" — hàng (tuỳ chọn) là hàng riêng trên trang chủ, ví dụ phim-viet */
export function parseChannels(spec: string): { name: string; genre: string; list?: string }[] {
  return spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [name, genre, list] = s.split(':');
      return { name: name.trim().replace(/^@/, ''), genre: (genre || 'chinh-kich').trim(), list: list?.trim() || undefined };
    });
}

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

async function resolveChannelId(name: string): Promise<string | null> {
  if (/^UC[\w-]{22}$/.test(name)) return name;
  const byHandle = (await yt('/channels', { part: 'id', forHandle: `@${name}` })) as { items?: { id: string }[] };
  if (byHandle.items?.[0]?.id) return byHandle.items[0].id;
  // Tìm theo tên: chỉ nhận kênh có tên trùng khớp (tránh nhầm sang kênh giả mạo cùng chủ đề)
  const found = (await yt('/search', { part: 'snippet', type: 'channel', q: name, maxResults: '5' })) as {
    items?: { id?: { channelId?: string }; snippet?: { channelTitle?: string; title?: string } }[];
  };
  const want = norm(name);
  const hit = (found.items || []).find((i) => norm(i.snippet?.channelTitle || i.snippet?.title || '') === want);
  return hit?.id?.channelId ?? null;
}

interface VideoItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url: string } | undefined>;
  };
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string };
  statistics?: { viewCount?: string };
}

export async function syncYoutube(): Promise<{ added: number; errors: number }> {
  if (!youtubeEnabled()) return { added: 0, errors: 0 };
  let added = 0;
  let errors = 0;
  for (const ch of parseChannels(env.youtubeChannels)) {
    try {
      const channelId = await resolveChannelId(ch.name);
      if (!channelId) {
        console.warn(`[TRISFLIX] YouTube: không tìm thấy kênh ${ch.name}`);
        continue;
      }
      const uploads = `UU${channelId.slice(2)}`;
      let pageToken = '';
      for (let page = 0; page < 3; page++) {
        const params: Record<string, string> = { part: 'contentDetails', playlistId: uploads, maxResults: '50' };
        if (pageToken) params.pageToken = pageToken;
        const list = (await yt('/playlistItems', params)) as {
          items?: { contentDetails?: { videoId?: string } }[];
          nextPageToken?: string;
        };
        const ids = (list.items || []).map((i) => i.contentDetails?.videoId).filter((x): x is string => !!x);
        if (ids.length) {
          const vids = (await yt('/videos', { part: 'snippet,contentDetails,status,statistics', id: ids.join(',') })) as {
            items?: VideoItem[];
          };
          transaction(() => {
            for (const v of vids.items || []) {
              if (insertVideo(v, ch.genre, ch.list, false)) added += 1;
            }
          });
        }
        if (!list.nextPageToken) break;
        pageToken = list.nextPageToken;
      }
    } catch (err) {
      errors += 1;
      console.warn(`[TRISFLIX] YouTube bỏ qua kênh ${ch.name}:`, (err as Error).message);
    }
  }
  const s = await syncSearches();
  return { added: added + s.added, errors: errors + s.errors };
}

/** Tìm theo chủ đề: chỉ video Creative Commons, cho nhúng, dài, bật chế độ an toàn. */
async function syncSearches(): Promise<{ added: number; errors: number }> {
  let added = 0;
  let errors = 0;
  for (const s of parseChannels(env.youtubeSearches)) {
    try {
      const params: Record<string, string> = {
        part: 'snippet',
        type: 'video',
        videoLicense: 'creativeCommon',
        videoEmbeddable: 'true',
        videoDuration: 'long',
        safeSearch: 'strict',
        q: s.name,
        maxResults: '50',
      };
      if (/phim|việt/i.test(s.name)) {
        params.relevanceLanguage = 'vi';
        params.regionCode = 'VN';
      }
      const found = (await yt('/search', params)) as { items?: { id?: { videoId?: string } }[] };
      const ids = (found.items || []).map((i) => i.id?.videoId).filter((x): x is string => !!x);
      if (!ids.length) continue;
      const vids = (await yt('/videos', { part: 'snippet,contentDetails,status,statistics', id: ids.join(',') })) as {
        items?: VideoItem[];
      };
      transaction(() => {
        for (const v of vids.items || []) if (insertVideo(v, s.genre, s.list, true)) added += 1;
      });
    } catch (err) {
      errors += 1;
      console.warn(`[TRISFLIX] YouTube bỏ qua tìm kiếm "${s.name}":`, (err as Error).message);
    }
  }
  return { added, errors };
}

/** Đoán năm sản xuất từ tiêu đề (ưu tiên "(2019)"), rồi tới mô tả. Không đoán được thì trả về null. */
export function guessYear(title: string, desc: string): number | null {
  const paren = title.match(/[\(\[]\s*(19\d{2}|20[0-2]\d)\s*[\)\]]/);
  if (paren) return Number(paren[1]);
  const tail = title.match(/(?:^|\s)(19\d{2}|20[0-2]\d)\s*$/);
  if (tail) return Number(tail[1]);
  const d1 = desc.match(/(?:©|\(c\)|copyright|release[ds]?(?: date| in| on)?|year|năm)\W{0,3}(?:[A-Za-z]{3,9}\.? \d{1,2},? )?(19\d{2}|20[0-2]\d)/i);
  if (d1) return Number(d1[1]);
  const d2 = desc.match(/\((19\d{2}|20[0-2]\d)\)/);
  return d2 ? Number(d2[1]) : null;
}

const GENRE_WORDS: [string, RegExp][] = [
  ['kinh-di', /\b(horror|zombie|ghost|haunt\w*|demon\w*|slasher|terror|possess\w*|kinh dị)\b/i],
  ['hoat-hinh', /\b(animated|animation|cartoon|hoạt hình)\b/i],
  ['vien-tuong', /\b(sci-?fi|science fiction|alien\w*|spaceship|robot\w*|futuristic|viễn tưởng)\b/i],
  ['hai', /\b(comedy|comedic|funny|rom-?com|hài)\b/i],
  ['lang-man', /\b(romance|romantic|love story|tình yêu|lãng mạn)\b/i],
  ['hinh-su', /\b(crime|detective|thriller|murder|mystery|serial killer|heist|mafia)\b/i],
  ['chien-tranh', /\b(world war|soldiers?|battlefield|chiến tranh)\b/i],
  ['tai-lieu', /\b(documentary|tài liệu)\b/i],
  ['gia-tuong', /\b(fantasy|wizard|dragon\w*|sorcer\w*)\b/i],
  ['gia-dinh', /\b(family|kids|children)\b/i],
  ['hanh-dong', /\b(action|martial arts|assassin|hành động|mercenar\w*|fight\w*)\b/i],
];

/** Đoán thể loại từ tiêu đề + đầu mô tả; không khớp thì dùng thể loại của kênh. */
export function guessGenre(title: string, desc: string, fallback: string): string {
  const text = `${title} ${desc.slice(0, 300)}`;
  for (const [g, re] of GENRE_WORDS) if (re.test(text)) return g;
  return fallback;
}

function insertVideo(v: VideoItem, genre: string, list?: string, strictYear = false): boolean {
  if (!v.id || !/^[A-Za-z0-9_-]{6,20}$/.test(v.id)) return false;
  if (!v.status?.embeddable || v.status.privacyStatus !== 'public') return false;
  if (v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') return false;
  if (parseIsoDuration(v.contentDetails?.duration) < MIN_SECONDS) return false;
  const rawTitle = v.snippet?.title || '';
  const rawDesc = (v.snippet?.description || '').replace(/\s+/g, ' ').trim();
  const year = guessYear(rawTitle, rawDesc);
  if (year !== null && year < env.youtubeMinYear) return false; // phim cũ: bỏ
  if (year === null && strictYear) return false; // tìm kiếm chung: không rõ năm thì bỏ
  const title = cleanTitle(rawTitle).replace(/\s*[\(\[]\s*(?:19|20)\d{2}\s*[\)\]]/g, '').trim();
  if (!title) return false;
  const th = v.snippet?.thumbnails || {};
  const img = (th.maxres || th.standard || th.high || th.medium)?.url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
  const mins = Math.round(parseIsoDuration(v.contentDetails?.duration) / 60);
  const overview = (v.snippet?.description || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const id = `yt-${v.id}`;
  run(
    `INSERT INTO movies (id, title, year, overview, poster, backdrop, source, source_ref, runtime_min, popularity, credit)
     VALUES (?, ?, ?, ?, ?, ?, 'youtube', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, year = excluded.year, popularity = excluded.popularity, poster = excluded.poster, backdrop = excluded.backdrop`,
    [
      id,
      title,
      year,
      overview,
      img,
      img,
      v.id,
      mins,
      Math.round(Number(v.statistics?.viewCount || 0) / 10),
      `Kênh YouTube “${v.snippet?.channelTitle || ''}” — phát bằng trình phát nhúng chính thức của YouTube`,
    ],
  );
  run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [id, list ? genre : guessGenre(title, rawDesc, genre)]);
  if (list) run('INSERT OR REPLACE INTO movie_lists (movie_id, list_id, rank) VALUES (?, ?, 0)', [id, list]);
  return true;
}
