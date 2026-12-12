import { all, one, run, transaction } from '../db/connection.js';
import { env } from '../config/env.js';
import { ADULT_WORDS, GENRES } from './genres.js';

const UA = 'TRISFLIX/1.0 (demo streaming; public-domain films from Internet Archive)';
const ARCHIVE_CREDIT = 'Kho phim công khai Internet Archive — phim thuộc phạm vi công cộng / giấy phép mở theo trang nguồn';

let syncing = false;
export function isSyncing(): boolean {
  return syncing;
}

async function getJson(url: string, timeoutMs = 25000): Promise<unknown> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

type Maybe<T> = T | T[] | undefined | null;
function first(v: Maybe<string | number>): string {
  if (Array.isArray(v)) return v.length ? String(v[0]) : '';
  return v == null ? '' : String(v);
}
function list(v: Maybe<string>): string[] {
  if (Array.isArray(v)) return v.map(String);
  return v ? [String(v)] : [];
}

function stripHtml(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function clip(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

interface SearchDoc {
  identifier?: string;
  title?: Maybe<string>;
  year?: Maybe<string | number>;
  downloads?: number;
  subject?: Maybe<string>;
  description?: Maybe<string>;
}

async function searchArchive(q: string, rows: number): Promise<SearchDoc[]> {
  const p = new URLSearchParams();
  p.set('q', `(${q}) AND mediatype:movies AND NOT subject:(adult OR xxx OR erotic)`);
  for (const f of ['identifier', 'title', 'year', 'downloads', 'subject', 'description']) p.append('fl[]', f);
  p.append('sort[]', 'downloads desc');
  p.set('rows', String(rows));
  p.set('page', '1');
  p.set('output', 'json');
  const data = (await getJson(`https://archive.org/advancedsearch.php?${p.toString()}`)) as {
    response?: { docs?: SearchDoc[] };
  };
  return data.response?.docs ?? [];
}

function upsertDoc(doc: SearchDoc, genreId: string): boolean {
  const ident = doc.identifier;
  if (!ident || !/^[A-Za-z0-9._-]+$/.test(ident)) return false;
  const title = stripHtml(first(doc.title));
  if (!title) return false;
  const subjects = list(doc.subject).join(' ');
  if (ADULT_WORDS.test(subjects) || ADULT_WORDS.test(title)) return false;
  const yearNum = Number.parseInt(first(doc.year), 10);
  const year = Number.isFinite(yearNum) && yearNum > 1880 && yearNum < 2100 ? yearNum : null;
  const overview = clip(stripHtml(list(doc.description).join(' ')), 700);
  const id = `ia-${ident}`;
  const poster = `https://archive.org/services/img/${encodeURIComponent(ident)}`;
  run(
    `INSERT INTO movies (id, title, year, overview, poster, backdrop, source, source_ref, popularity, credit)
     VALUES (?, ?, ?, ?, ?, NULL, 'archive', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, year = excluded.year,
       overview = CASE WHEN excluded.overview <> '' THEN excluded.overview ELSE movies.overview END,
       popularity = excluded.popularity`,
    [id, title, year, overview, poster, ident, Math.round(Number(doc.downloads) || 0), ARCHIVE_CREDIT],
  );
  run('INSERT OR IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)', [id, genreId]);
  return true;
}

export async function syncArchive(): Promise<{ added: number; errors: number }> {
  if (syncing) return { added: 0, errors: 0 };
  syncing = true;
  let added = 0;
  let errors = 0;
  try {
    for (const g of GENRES) {
      if (!g.query) continue;
      try {
        const docs = await searchArchive(g.query, env.archivePerGenre);
        transaction(() => {
          for (const d of docs) if (upsertDoc(d, g.id)) added += 1;
        });
      } catch (err) {
        errors += 1;
        console.warn(`[TRISFLIX] Bỏ qua thể loại ${g.id}:`, (err as Error).message);
      }
    }
  } finally {
    syncing = false;
  }
  return { added, errors };
}

/* ---------- Tìm file video phát được của một phim ---------- */

interface ArchiveFile {
  name: string;
  format?: string;
  size?: string;
  source?: string;
  length?: string;
}

function rankFile(f: ArchiveFile): number {
  const name = f.name.toLowerCase();
  if (/(trailer|sample|preview|_thumb)/.test(name)) return 99;
  const fm = (f.format || '').toLowerCase();
  let r = 99;
  if (name.endsWith('.mp4') || name.endsWith('.m4v')) {
    if (fm === 'h.264' || fm === 'h.264 hd') r = 0;
    else if (fm === 'mpeg4') r = 1;
    else if (fm.includes('mpeg4')) r = 2;
    else r = 3;
  } else if (name.endsWith('.webm')) r = 5;
  else if (name.endsWith('.ogv')) r = 6;
  return r;
}

function mimeOf(name: string): string {
  const n = name.toLowerCase();
  if (n.endsWith('.webm')) return 'video/webm';
  if (n.endsWith('.ogv')) return 'video/ogg';
  return 'video/mp4';
}

function pickFile(files: ArchiveFile[]): ArchiveFile | null {
  let best: ArchiveFile | null = null;
  let bestRank = 98;
  for (const f of files) {
    if (!f?.name) continue;
    const r = rankFile(f);
    if (r > bestRank) continue;
    if (best && r === bestRank) {
      const a = f.source === 'derivative' ? 1 : 0;
      const b = best.source === 'derivative' ? 1 : 0;
      if (a < b) continue;
      if (a === b && Number(f.size || 0) <= Number(best.size || 0)) continue;
    }
    best = f;
    bestRank = r;
  }
  return best;
}

function parseRuntimeMin(v: unknown, lengthSec?: string): number | null {
  const s = first(v as Maybe<string>).trim();
  const hms = s.match(/^(\d+):(\d{2}):(\d{2})/);
  if (hms) return Math.round(Number(hms[1]) * 60 + Number(hms[2]) + Number(hms[3]) / 60);
  const ms = s.match(/^(\d{1,3}):(\d{2})$/);
  if (ms) return Math.round(Number(ms[1]) + Number(ms[2]) / 60);
  const mins = s.match(/(\d{1,3})\s*min/i);
  if (mins) return Number(mins[1]);
  const len = Number(lengthSec);
  if (Number.isFinite(len) && len > 60) return Math.round(len / 60);
  return null;
}

export interface Playable {
  url: string;
  mime: string;
}

/** Trả về link phát. null = phim này không có file xem trực tiếp. Ném lỗi nếu không kết nối được kho phim. */
export async function resolvePlayable(movieId: string): Promise<Playable | null> {
  const m = one<{
    source: string;
    source_ref: string;
    video_url: string | null;
    video_mime: string | null;
    unplayable: number;
    runtime_min: number | null;
  }>('SELECT source, source_ref, video_url, video_mime, unplayable, runtime_min FROM movies WHERE id = ?', [movieId]);
  if (!m || m.unplayable) return null;
  if (m.video_url) return { url: m.video_url, mime: m.video_mime || 'video/mp4' };
  if (m.source !== 'archive') return null;

  const data = (await getJson(`https://archive.org/metadata/${encodeURIComponent(m.source_ref)}`)) as {
    files?: ArchiveFile[];
    metadata?: { runtime?: Maybe<string> };
  };
  const file = pickFile(data.files ?? []);
  if (!file) {
    run('UPDATE movies SET unplayable = 1 WHERE id = ?', [movieId]);
    return null;
  }
  const path = file.name.split('/').map(encodeURIComponent).join('/');
  const url = `https://archive.org/download/${encodeURIComponent(m.source_ref)}/${path}`;
  const mime = mimeOf(file.name);
  const runtime = m.runtime_min ?? parseRuntimeMin(data.metadata?.runtime, file.length);
  run('UPDATE movies SET video_url = ?, video_mime = ?, runtime_min = COALESCE(runtime_min, ?) WHERE id = ?', [
    url,
    mime,
    runtime,
    movieId,
  ]);
  return { url, mime };
}

export function listArchiveCount(): number {
  return all<{ c: number }>("SELECT COUNT(*) AS c FROM movies WHERE source = 'archive'")[0]?.c ?? 0;
}
