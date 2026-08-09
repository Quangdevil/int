const REMOTE = 'https://scintl.chinaport.gov.cn/aprwebserver';
const ALLOWED = new Set(['mode','countryCode','provinceCode','overseasOfficialRegNo','chinaRegNo','prodTypeCode','prodCategoryCode','prodName','regState','corpNameEn','corpNameMo','corpTypeCode']);
const FUZZY = new Set(['overseasOfficialRegNo','chinaRegNo','prodName','corpNameEn','corpNameMo']);
const WEB_ORIGINS = new Set(['https://vhqled.com', 'https://www.vhqled.com']);

const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
function withCors(response, request) {
  const origin = request.headers.get('origin');
  if (!WEB_ORIGINS.has(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', origin);
  headers.set('access-control-allow-methods', 'GET, POST, OPTIONS');
  headers.set('access-control-allow-headers', 'Content-Type');
  headers.set('vary', 'Origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function chinaPort(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { accept: 'application/json', 'user-agent': 'INT/1.0', ...(options.headers || {}) } });
  if (!response.ok) throw new Error(`China Port HTTP ${response.status}`);
  return response.json();
}

async function search(request) {
  const incoming = await request.json();
  const requestedSize = Math.min(Math.max(Number(incoming.pageSize) || 50, 1), 3000);
  const logicalPage = Math.max(Number(incoming.pageNum) || 1, 1);
  const remoteSize = Math.min(requestedSize, 500);
  const firstRemotePage = Math.floor((logicalPage - 1) * requestedSize / remoteSize) + 1;
  const payload = { pageSize: remoteSize, pageNum: firstRemotePage };
  for (const [key, value] of Object.entries(incoming)) {
    const clean = value == null ? '' : String(value).trim();
    if (!ALLOWED.has(key) || !clean) continue;
    payload[key] = FUZZY.has(key) && !clean.startsWith('%') ? `%${clean}%` : clean;
  }
  const endpoint = ['158','344','446'].includes(payload.countryCode) ? 'listGangAoTai' : 'list';
  const url = `${REMOTE}/publicity/${endpoint}`;
  const post = pageNum => chinaPort(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, pageNum }) });
  const first = await post(firstRemotePage);
  const rows = [...(first.data?.rows || [])];
  const total = Number(first.data?.total || rows.length);
  const pagesNeeded = Math.ceil(requestedSize / remoteSize);
  const pageNumbers = Array.from({ length: Math.max(0, pagesNeeded - 1) }, (_, i) => firstRemotePage + i + 1).filter(page => (page - 1) * remoteSize < total);
  const rest = await Promise.all(pageNumbers.map(post));
  rest.forEach(result => rows.push(...(result.data?.rows || [])));
  return json({ ...first, data: { rows: rows.slice(0, requestedSize), total } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) return withCors(new Response(null, { status: 204 }), request);
      if (url.pathname === '/api/search' && request.method === 'POST') return withCors(await search(request), request);
      if (url.pathname === '/api/countries') return withCors(json(await chinaPort(`${REMOTE}/common/countryList`)), request);
      if (url.pathname === '/api/params') {
        const level = ['type','category','corp'].includes(url.searchParams.get('level')) ? url.searchParams.get('level') : 'type';
        const code = url.searchParams.get('code') || '';
        return withCors(json(await chinaPort(`${REMOTE}/common/prodParamList?level=${encodeURIComponent(level)}&code=${encodeURIComponent(code)}`)), request);
      }
      if (url.pathname.startsWith('/api/')) return withCors(json({ message: 'Không tìm thấy API' }, 404), request);
      return env.ASSETS.fetch(request);
    } catch (error) {
      return withCors(json({ message: `Không thể lấy dữ liệu China Port: ${error.message}` }, 502), request);
    }
  }
};
