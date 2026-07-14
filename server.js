const http = require('http');
const fs = require('fs');
const path = require('path');

loadEnv(path.join(__dirname, '.env'));
const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.YOUTUBE_API_KEY;
const PUBLIC = path.join(__dirname, 'public');
const cache = new Map();

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i);
    if (!match || match[2].startsWith('#')) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function youtube(endpoint, params) {
  if (!API_KEY || API_KEY.includes('여기에_')) throw Object.assign(new Error('서버에 YOUTUBE_API_KEY가 설정되지 않았습니다.'), { status: 503 });
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  Object.entries({ ...params, key: API_KEY }).forEach(([key, value]) => value != null && url.searchParams.set(key, value));
  const cacheKey = url.toString().replace(API_KEY, '[KEY]');
  const saved = cache.get(cacheKey);
  if (saved && Date.now() - saved.at < 5 * 60_000) return saved.data;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await response.json();
  if (!response.ok) {
    const message = data?.error?.message || 'YouTube API 요청에 실패했습니다.';
    throw Object.assign(new Error(message), { status: response.status, reason: data?.error?.errors?.[0]?.reason });
  }
  cache.set(cacheKey, { at: Date.now(), data });
  return data;
}

async function search(reqUrl, res) {
  const q = (reqUrl.searchParams.get('q') || '').trim().slice(0, 100);
  const type = reqUrl.searchParams.get('type') === 'channel' ? 'channel' : 'video';
  const pageToken = (reqUrl.searchParams.get('pageToken') || '').slice(0, 100);
  if (!q) return json(res, 400, { error: '검색어를 입력해 주세요.' });
  const searchData = await youtube('search', { part: 'snippet', q, type, maxResults: '12', regionCode: 'KR', relevanceLanguage: 'ko', safeSearch: 'moderate', pageToken });
  if (type === 'channel') {
    const ids = searchData.items.map(item => item.id.channelId).filter(Boolean).join(',');
    const details = ids ? await youtube('channels', { part: 'snippet,statistics,contentDetails', id: ids }) : { items: [] };
    return json(res, 200, { ...details, nextPageToken: searchData.nextPageToken || null, prevPageToken: searchData.prevPageToken || null });
  }
  const ids = searchData.items.map(item => item.id.videoId).filter(Boolean).join(',');
  const videos = ids ? await youtube('videos', { part: 'snippet,statistics,contentDetails', id: ids }) : { items: [] };
  return json(res, 200, { ...videos, nextPageToken: searchData.nextPageToken || null, prevPageToken: searchData.prevPageToken || null });
}

async function channel(reqUrl, res) {
  const id = (reqUrl.searchParams.get('id') || '').trim();
  if (!/^[\w-]{10,40}$/.test(id)) return json(res, 400, { error: '올바른 채널 ID가 필요합니다.' });
  const channelData = await youtube('channels', { part: 'snippet,statistics,contentDetails', id });
  const channelItem = channelData.items?.[0];
  if (!channelItem) return json(res, 404, { error: '채널을 찾을 수 없습니다.' });
  const uploads = channelItem.contentDetails?.relatedPlaylists?.uploads;
  const playlist = uploads ? await youtube('playlistItems', { part: 'snippet,contentDetails', playlistId: uploads, maxResults: '12' }) : { items: [] };
  const videoIds = playlist.items.map(item => item.contentDetails?.videoId).filter(Boolean).join(',');
  const videos = videoIds ? await youtube('videos', { part: 'snippet,statistics,contentDetails', id: videoIds }) : { items: [] };
  return json(res, 200, { channel: channelItem, videos: videos.items || [] });
}

function staticFile(reqUrl, res) {
  let pathname = decodeURIComponent(reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname);
  const file = path.normalize(path.join(PUBLIC, pathname));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return json(res, 404, { error: 'Not found' });
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (req.method === 'GET' && reqUrl.pathname === '/api/status') return json(res, 200, { configured: Boolean(API_KEY && !API_KEY.includes('여기에_')) });
    if (req.method === 'GET' && reqUrl.pathname === '/api/search') return await search(reqUrl, res);
    if (req.method === 'GET' && reqUrl.pathname === '/api/channel') return await channel(reqUrl, res);
    if (req.method !== 'GET') return json(res, 405, { error: '허용되지 않은 요청입니다.' });
    staticFile(reqUrl, res);
  } catch (error) {
    console.error(error.message);
    json(res, error.status || 500, { error: error.message, reason: error.reason || null });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`ytscan: http://localhost:${PORT}`));
