# TRISFLIX

Web xem phim phong cách streaming (dark mode đỏ/đen).

- **Frontend**: React 18 + Vite + Tailwind + Framer Motion, cài được như app (PWA).
- **Backend**: Express + SQLite (`node:sqlite`), đăng nhập JWT.
- **Phim xem trọn (nhãn Full)**: nguồn công khai — Internet Archive (public domain / giấy phép mở) và phim mở Blender (CC BY).
- **Phim hot (nhãn Trailer)**: thông tin, poster, điểm, trailer từ TMDB (cần `TMDB_API_KEY`, miễn phí). TMDB không cung cấp phim đầy đủ.

## Chạy thử trên máy

```bash
npm run install:all
npm run dev        # web ở http://localhost:5173
```

## Deploy Render

New + → Blueprint → chọn repo (dùng `render.yaml`).

## Biến môi trường (tuỳ chọn)

| Biến | Ý nghĩa |
|------|---------|
| `JWT_SECRET` | khóa đăng nhập (Render tự sinh) |
| `TMDB_READ_ACCESS_TOKEN` | **API Read Access Token (v4) của TMDB**, ưu tiên dùng (gửi qua `Authorization: Bearer`, chỉ ở backend). Chỉ đặt trong Render → Environment hoặc file `.env` (đã bị git bỏ qua), không ghi vào code |
| `TMDB_API_KEY` | khóa TMDB (API Key v3 hoặc API Read Access Token) |
| `ARCHIVE_SYNC=true` | bật lại phim cũ từ Internet Archive (mặc định TẮT) |
| `YOUTUBE_MIN_YEAR` | chỉ nhận phim YouTube sản xuất từ năm này (mặc định 2005) |
| `ARCHIVE_PER_GENRE` | số phim mỗi thể loại (mặc định 40) |
| `SQLITE_DB_PATH` | đường dẫn file database |

Lưu ý: gói Render miễn phí xóa database khi khởi động lại → tài khoản/danh sách có thể mất; phim tự lấy lại.

## Đóng gói APK

Xem bản PWA đã deploy → https://www.pwabuilder.com → nhập link → Package for stores → Android.
