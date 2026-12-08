# Party Game 24

Website trò chơi tương tác cho tiệc công ty. Frontend HTML/CSS/JS, backend Node.js + Express, database Supabase PostgreSQL và ảnh Supabase Storage.

## Tính năng

- 24 ô bí mật; câu hỏi và đáp án độc lập dạng văn bản hoặc ảnh.
- Admin đăng nhập bằng một tài khoản cấu hình qua Environment Variables.
- Player xem bằng link `/play/:id`, không cần tài khoản.
- Tùy chỉnh từ 2 đến 8 đội cho từng trò chơi, điểm số, lịch sử cộng/trừ và hoàn tác.
- Nhiều bộ trò chơi, nhân bản, ván mới, xóa.
- Export/import JSON có nhúng ảnh Base64.
- Lưu dữ liệu trên Supabase, không phụ thuộc filesystem của Render.
- Polling 2,5 giây cho đồng bộ màn hình.

## Yêu cầu

- Node.js 20+
- Tài khoản Supabase
- Tài khoản GitHub
- Tài khoản Render

## Chạy local

```bash
npm install
cp .env.example .env
# Điền các biến môi trường trong .env
npm start
```

Mở `http://localhost:3000/admin`. Người chơi mở `/play/<game-id>`.

## Supabase setup

1. Tạo project tại https://supabase.com.
2. Vào SQL Editor, chạy toàn bộ `supabase/schema.sql`.
3. Vào Storage, tạo bucket tên `party-game-images`.
4. Đặt bucket thành **Public** để trình duyệt tải ảnh bằng URL công khai. Không bật quyền upload công khai; chỉ server dùng service role để upload.
5. Project Settings → API: lấy Project URL và `service_role` key. Chỉ đưa key này vào biến môi trường Render/local `.env`, tuyệt đối không đưa vào frontend/GitHub.

### Ghi chú bảo mật database

RLS được bật và không có policy public. Backend Express là lớp truy cập duy nhất, dùng service role key. Tất cả endpoint sửa đổi đều yêu cầu JWT trong cookie HttpOnly.

## Deploy Render

1. Đưa repository lên GitHub.
2. Render → New → Web Service → kết nối repository.
3. Runtime Node; Build Command `npm install`; Start Command `npm start`.
4. Thêm Environment Variables:

| Key | Giá trị |
|---|---|
| `NODE_ENV` | `production` |
| `APP_URL` | URL Render của bạn |
| `ADMIN_USERNAME` | tên đăng nhập quản trị |
| `ADMIN_PASSWORD` | mật khẩu dài, riêng biệt |
| `JWT_SECRET` | chuỗi ngẫu nhiên tối thiểu 32 ký tự |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
| `SUPABASE_BUCKET` | `party-game-images` |
| `POLL_INTERVAL_MS` | `2500` |
| `MAX_IMAGE_MB` | `8` |

5. Deploy. Mở `/admin`, đăng nhập, tạo trò chơi, nhập câu hỏi.
6. Copy link người chơi và gửi cho mọi người.

Tạo JWT secret trên máy cá nhân bằng:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Sao lưu / khôi phục

Trong trang quản trị của từng trò chơi, chọn **Xuất JSON**. File chứa dữ liệu trò chơi và ảnh dưới dạng Base64. Khi khôi phục, mở trò chơi đích, chọn **Nhập JSON** và xác nhận ghi đè. Ảnh được upload lại vào bucket.

## Giới hạn và lưu ý vận hành

- Render Free có thể đưa web service vào trạng thái ngủ sau thời gian không có traffic; lượt truy cập đầu tiên sau khi ngủ có thể mất khoảng một phút để khởi động. Đây không phải lựa chọn lý tưởng cho sự kiện cần truy cập tức thì. Hãy mở link và kiểm tra trước giờ chơi; nếu cần luôn sẵn sàng, cân nhắc gói trả phí.
- Render filesystem của free web service là tạm thời. Ứng dụng không dùng filesystem để lưu dữ liệu lâu dài.
- Supabase Free có hạn mức dung lượng database, Storage, băng thông và số lượng project; hạn mức có thể thay đổi theo thời điểm. Kiểm tra trang Pricing/Usage hiện hành của Supabase trước khi triển khai.
- Supabase có thể tạm dừng project Free khi không hoạt động trong thời gian dài theo chính sách gói miễn phí. Một project bị pause sẽ khiến website tạm thời không truy cập được dữ liệu cho tới khi resume.
- Ảnh được lưu ở bucket public để người chơi tải nhanh. Nội dung câu hỏi/đáp án vẫn được API kiểm soát; URL ảnh không phải cơ chế bảo mật. Không tải lên ảnh nhạy cảm.
- Polling 2,5 giây giúp các màn hình đồng bộ nhưng tiêu thụ request nhiều hơn Realtime. Với sự kiện lớn, cân nhắc tăng chu kỳ hoặc dùng Supabase Realtime.
- Endpoint cập nhật điểm dùng thao tác đọc-sửa-ghi JSONB ở tầng ứng dụng. Phù hợp sự kiện quy mô nhỏ/vừa; nếu nhiều MC cùng thao tác đồng thời, nên chuyển phần điểm sang RPC transaction hoặc bảng ledger có khóa.
- Bản sao dùng lại URL ảnh của trò chơi gốc để tránh nhân đôi dung lượng. Vì vậy không tự xóa ảnh storage khi xóa trò chơi. Điều này tránh làm hỏng ảnh trong các bản sao nhưng có thể để lại file ảnh mồ côi.
- Không có hệ thống đăng ký người chơi; link chơi là công khai. Bất kỳ ai có link đều có thể xem nội dung đã được MC mở.

## Kiến trúc triển khai

- `public/index.html`, `public/admin.html`, `public/play.html` là ba bề mặt giao diện; CSS dùng chung trong `public/style.css`.
- `public/app.js` quản lý phiên quản trị, biên tập 24 câu, cấu hình 2–8 đội, upload ảnh và bảng điểm.
- `public/play.js` là giao diện sân khấu công khai; người chơi chọn ô, tự mở đáp án và chọn đội được cộng điểm.
- `server.js` là API duy nhất truy cập Supabase; service-role key chỉ nằm ở server. Player action được giới hạn tần suất, nhưng hiện trạng thái trò chơi vẫn lưu chung trong một JSONB và cập nhật theo kiểu đọc-sửa-ghi.
- `supabase/schema.sql` giữ RLS bật và không cấp quyền truy cập trực tiếp cho trình duyệt.

## API chính

- `POST /api/auth/login` — admin login
- `GET /api/games` — list games (admin)
- `POST /api/games` — create (admin)
- `GET /api/games/:id/admin` — full game data (admin)
- `PUT /api/games/:id` — save game (admin)
- `POST /api/games/:id/image` — upload image (admin)
- `POST /api/games/:id/score` — score adjustment (admin)
- `POST /api/games/:id/undo-score` — undo latest score (admin)
- `POST /api/games/:id/duplicate` — duplicate (admin)
- `POST /api/games/:id/new-round` — new round (admin)
- `GET /api/games/:id/export` — export JSON (admin)
- `POST /api/games/:id/import` — import JSON (admin)
- `GET /api/games/:id/public` — public filtered game state

## Kiểm tra trước sự kiện

1. Mở `/api/health`.
2. Đăng nhập admin.
3. Tạo trò chơi và lưu thử 1 ô văn bản + 1 ô ảnh.
4. Mở link `/play/:id` trên điện thoại hoặc cửa sổ ẩn danh.
5. Chuyển trạng thái ô và xác nhận player cập nhật trong vài giây.
6. Cộng điểm, tải lại trang, xác nhận điểm còn.
7. Xuất JSON, tạo bản sao, thử import trên trò chơi thử nghiệm.

## Việc cần làm trước khi mở rộng quy mô

1. Chuyển các thao tác chọn ô, mở đáp án và cộng điểm sang PostgreSQL RPC/transaction để loại bỏ nguy cơ ghi đè khi nhiều người bấm cùng lúc.
2. Cân nhắc Supabase Realtime hoặc SSE thay cho polling khi số lượng màn hình lớn.
3. Bổ sung test tích hợp cho các luồng tạo game, chỉnh đội, tính điểm, hoàn tác và khôi phục backup.

## Giới hạn kiểm thử của gói source

`npm run check` kiểm tra cú pháp JavaScript của backend, trang quản trị và trang người chơi. Việc xác nhận database, đăng nhập, upload Storage và deploy thực tế cần project Supabase/Render cùng credentials của chủ sở hữu; không thể xác nhận các dịch vụ đó chỉ từ source code.
