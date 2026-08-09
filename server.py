#!/usr/bin/env python3
import json
import mimetypes
import os
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

PORT = int(os.environ.get('PORT', '8787'))
REMOTE = 'https://scintl.chinaport.gov.cn/aprwebserver'
ALLOWED = {'pageSize','pageNum','mode','countryCode','provinceCode','overseasOfficialRegNo','chinaRegNo','prodTypeCode','prodCategoryCode','prodName','regState','corpNameEn','corpNameMo','corpTypeCode'}
FUZZY = {'overseasOfficialRegNo','chinaRegNo','prodName','corpNameEn','corpNameMo'}

def remote_json(url, method='GET', payload=None):
    body = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
    headers = {'Accept': 'application/json', 'User-Agent': 'ChinaPortLocal/1.0'}
    if body is not None: headers['Content-Type'] = 'application/json'
    request = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(request, timeout=50) as response:
        return json.loads(response.read().decode('utf-8'))

class Handler(SimpleHTTPRequestHandler):
    def send_json(self, status, value):
        body = json.dumps(value, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print('[local]', fmt % args)

    def do_POST(self):
        if self.path != '/api/search': return self.send_json(404, {'message': 'Không tìm thấy API'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if length > 1_000_000: raise ValueError('Yêu cầu quá lớn')
            incoming = json.loads(self.rfile.read(length) or b'{}')
            requested_size = min(max(int(incoming.get('pageSize') or 50), 1), 3000)
            logical_page = max(int(incoming.get('pageNum') or 1), 1)
            remote_size = min(requested_size, 500)
            first_remote_page = ((logical_page - 1) * requested_size // remote_size) + 1
            payload = {'pageSize': remote_size, 'pageNum': first_remote_page}
            for key, value in incoming.items():
                clean = str(value).strip() if value is not None else ''
                if key not in ALLOWED or key in ('pageSize', 'pageNum') or not clean: continue
                payload[key] = f'%{clean}%' if key in FUZZY and not clean.startswith('%') else clean
            endpoint = 'listGangAoTai' if payload.get('countryCode') in ('158','344','446') else 'list'
            url = f'{REMOTE}/publicity/{endpoint}'
            result = remote_json(url, 'POST', payload)
            rows = list(result.get('data', {}).get('rows', []))
            total = int(result.get('data', {}).get('total', len(rows)))
            pages_needed = (requested_size + remote_size - 1) // remote_size
            remaining_pages = [first_remote_page + offset for offset in range(1, pages_needed)
                               if (first_remote_page + offset - 1) * remote_size < total]
            def fetch_page(page_number):
                return page_number, remote_json(url, 'POST', dict(payload, pageNum=page_number))
            with ThreadPoolExecutor(max_workers=3) as pool:
                fetched = sorted(pool.map(fetch_page, remaining_pages), key=lambda item: item[0])
            for _, next_result in fetched:
                rows.extend(next_result.get('data', {}).get('rows', []))
            result['data'] = {'rows': rows[:requested_size], 'total': total}
            self.send_json(200, result)
        except Exception as error:
            self.send_json(502, {'message': f'Không thể lấy dữ liệu China Port: {error}'})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        try:
            if parsed.path == '/api/countries':
                return self.send_json(200, remote_json(f'{REMOTE}/common/countryList'))
            if parsed.path == '/api/params':
                params = urllib.parse.parse_qs(parsed.query)
                level = params.get('level', ['type'])[0]
                if level not in ('type','category','corp'): level = 'type'
                code = params.get('code', [''])[0]
                url = f'{REMOTE}/common/prodParamList?level={urllib.parse.quote(level)}&code={urllib.parse.quote(code)}'
                return self.send_json(200, remote_json(url))
        except Exception as error:
            return self.send_json(502, {'message': f'Không thể lấy dữ liệu China Port: {error}'})
        if parsed.path == '/': self.path = '/index.html'
        return super().do_GET()

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f'China Port Local: http://127.0.0.1:{PORT}')
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
