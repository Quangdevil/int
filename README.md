# INT

Web local tra cứu dữ liệu trực tiếp từ API công khai của China Port, có lọc nhanh và cá nhân hoá thứ tự/ẩn hiện cột.

- Tải tối đa 3.000 dòng mỗi trang (server tự ghép song song các request 500 dòng của nguồn).
- Bảng dùng hiển thị ảo để cuộn hàng nghìn dòng mà không dựng toàn bộ DOM cùng lúc.
- Mobile chia sẻ `.xlsx` qua bảng native; desktop tải trực tiếp file `mvtmdg-YYYY-MM-DD.xlsx`, theo dữ liệu đang lọc và thứ tự/ẩn hiện cột hiện tại.

## Chạy

```bash
python3 server.py
```

Mở: http://127.0.0.1:8787

Không cần cài thư viện. Máy cần có Python 3 và Internet khi tra cứu dữ liệu mới.

## Cloudflare Worker

Worker được cấu hình với tên `int` và deploy tại `int.daquang.workers.dev`.

```bash
npm install
npm run deploy
```
