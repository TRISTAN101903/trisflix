// Kiểm tra TMDB thật. Cách chạy (token chỉ nhập trong máy bạn, không hiện ra màn hình, không gửi cho ai):
//   read -rs TMDB_READ_ACCESS_TOKEN && export TMDB_READ_ACCESS_TOKEN
//   node scripts/check-tmdb.mjs                      (thử gọi thẳng TMDB bằng token)
//   node scripts/check-tmdb.mjs https://tên-web.onrender.com   (thử thêm các API /api/tmdb trên web của bạn)
const token = (process.env.TMDB_READ_ACCESS_TOKEN || '').trim();
const v3 = (process.env.TMDB_API_KEY || '').trim();
const site = (process.argv[2] || '').replace(/\/+$/, '');
let fails = 0;

function mark(ok, name, info = '') {
  if (!ok) fails += 1;
  console.log(`${ok ? 'OK  ' : 'LOI '} ${name}${info ? ' - ' + info : ''}`);
}

async function direct(path, params = {}) {
  const p = new URLSearchParams({ language: 'vi-VN', ...params });
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  else p.set('api_key', v3);
  const res = await fetch(`https://api.themoviedb.org/3${path}?${p}`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function viaSite(path) {
  const res = await fetch(`${site}/api/tmdb${path}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${body.error || ''}`.trim());
  return body;
}

async function step(name, fn) {
  try {
    mark(true, name, await fn());
  } catch (e) {
    mark(false, name, e.message);
  }
}

if (!token && !v3) {
  console.log('Chưa có token. Chạy: read -rs TMDB_READ_ACCESS_TOKEN && export TMDB_READ_ACCESS_TOKEN');
  if (!site) process.exit(1);
}

let movieId = 603;
if (token || v3) {
  console.log(`== Gọi thẳng TMDB (${token ? 'Bearer token' : 'API key v3'}) ==`);
  await step('Xác thực', async () => {
    const r = await direct('/configuration');
    if (!r.images) throw new Error('phản hồi lạ');
    return 'token hợp lệ';
  });
  for (const [name, path, extra] of [
    ['Tìm kiếm "avengers"', '/search/movie', { query: 'avengers' }],
    ['Trending', '/trending/movie/week', {}],
    ['Popular', '/movie/popular', {}],
    ['Now Playing', '/movie/now_playing', { region: 'VN' }],
    ['Upcoming', '/movie/upcoming', { region: 'US' }],
  ]) {
    await step(name, async () => {
      const r = await direct(path, extra);
      if (!Array.isArray(r.results) || !r.results.length) throw new Error('danh sách rỗng');
      if (path === '/trending/movie/week') movieId = r.results[0].id;
      return `${r.results.length} phim, ví dụ: ${r.results[0].title}`;
    });
  }
  await step('Chi tiết + Credits + Videos', async () => {
    const r = await direct(`/movie/${movieId}`, { append_to_response: 'videos,credits', include_video_language: 'vi,en,null' });
    const cast = r.credits?.cast?.length || 0;
    const vids = r.videos?.results?.length || 0;
    const dir = (r.credits?.crew || []).find((c) => c.job === 'Director');
    return `${r.title}; ${cast} diễn viên, ${vids} video, đạo diễn: ${dir ? dir.name : 'không rõ'}`;
  });
}

if (site) {
  console.log(`\n== Gọi qua web của bạn (${site}) ==`);
  await step('Sức khỏe web', async () => {
    const res = await fetch(`${site}/api/health`);
    const b = await res.json();
    if (!b.tmdb) throw new Error('web chưa nhận token TMDB (thêm TMDB_READ_ACCESS_TOKEN trong Render rồi deploy lại)');
    return `${b.movies} phim trong kho`;
  });
  let sid = movieId;
  for (const [name, path] of [
    ['/api/tmdb/search', '/search?q=avengers'],
    ['/api/tmdb/trending', '/trending'],
    ['/api/tmdb/popular', '/popular'],
    ['/api/tmdb/now-playing', '/now-playing'],
    ['/api/tmdb/upcoming', '/upcoming'],
  ]) {
    await step(name, async () => {
      const r = await viaSite(path);
      if (!r.items?.length) throw new Error('danh sách rỗng');
      if (path === '/trending') sid = Number(String(r.items[0].id).replace('tmdb-', ''));
      return `${r.items.length} phim`;
    });
  }
  await step('/api/tmdb/movie/:id', async () => {
    const r = await viaSite(`/movie/${sid}`);
    return `${r.movie.title}; ${r.movie.credits?.cast?.length || 0} diễn viên, ${r.movie.videos?.length || 0} video`;
  });
}

console.log(fails ? `\nCó ${fails} mục LỖI.` : '\nTất cả đều OK.');
process.exit(fails ? 1 : 0);
