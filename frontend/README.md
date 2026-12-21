# Afterglow Cinema frontend

Requires Node.js 22.18 or newer. Install and start the Vite app from this directory.

```sh
npm ci
npm run dev
```

The development server sends `/api` requests to the NestJS server on port 3100. For another API origin, copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL`. For production, host the API under the configured base and serve `index.html` for frontend routes such as `/movies/1` and `/staff/check-in`.

## Admin and cinema manager

Run the backend from this same branch. The workspace uses its `/api/management` routes and PostgreSQL views. In development, set `API_PROXY_TARGET=http://localhost:3101` in `frontend/.env.local` when the branch API listens on port 3101. Keep `VITE_API_BASE_URL=/api` for the proxy.

1. In `backend/`, copy `.env.sample` to `.env` on the first run. Set `DATABASE_URL` to a dedicated PostgreSQL database, choose a private `JWT_SECRET_KEY`, set `PORT` and run `npm ci` and `npm run prisma:migrate-deploy`.
2. Only on a new disposable database, use `npm run prisma:seed` to populate accounts, rooms, screenings and bookings. **Seeding erases all application data.** Skip this step on subsequent runs.
3. Run `npm run start:dev` in `backend/` and `npm run dev` in `frontend/` in separate terminals.
4. Open `/staff/login`. The demo password comes from `SEED_PASSWORD`. Use `admin@cinemax.vn` for `/admin`, or `manager.bk@cinemax.vn` and `manager.cg@cinemax.vn` for `/manager`. Staff continue to use `/staff/sales`.

Admin manages films, genres, cinemas, manager accounts, concessions, vouchers, seat and ticket types across the chain. Create a cinema and assign a manager under **Managers** before configuring its rooms.

Managers can schedule, edit and cancel screenings, create rooms, edit seats and maintain staff accounts for their assigned cinema. A cancellation runs the database refund procedure. Use **Rooms & seats** to edit a seat or couple. To preserve sold tickets, room dimensions are fixed after creation and seats with active reservations cannot be edited.

Revenue is the paid ticket share after discounts from `v_ticket_revenue`. It excludes concessions. Occupancy is total tickets sold divided by total screenable capacity from `v_showtime_occupancy`. The report uses screening dates in Vietnam and excludes cancelled shows. Select a day in the chart to filter the film ranking.

## Customer booking

Open `/movies` to browse films or `/cinemas` to start with a venue. The customer pages default to Vietnamese. The VI/EN switch saves the choice on this device. Search accepts unaccented Vietnamese, and a film's return link preserves the search, genre and release status. Upcoming films open on their release day. Released films open on the next scheduled date in Vietnam.

The film detail page plays YouTube and direct video trailers when a supported `trailerUrl` is present. Other HTTP(S) links open separately. Films without a trailer offer a YouTube search.

Select seats and concessions before signing in. For a seeded customer, use `an.nguyen@gmail.com` with the configured `SEED_PASSWORD`. The map refreshes every 15 seconds while visible and on return to the tab. Payment is simulated. The confirmation opens the tickets and the receipt.

Open `/account/bookings` to filter tickets by status. A scanned ticket hides its QR code. Unused tickets expire 30 minutes after the scheduled start. The account page shows the points balance and its redemption value.

## Bán vé tại quầy và lấy vé tự động

Giao diện nhân viên và máy lấy vé dùng tiếng Việt. Đăng nhập tại `/staff/login` với tài khoản mẫu `staff1.bk@cinemax.vn` và mật khẩu đã đặt trong `SEED_PASSWORD`.

- Mở `/staff/sales` để tìm phim, phòng và suất chiếu tại rạp của nhân viên. Khi giữ ghế, hệ thống kiểm tra số điện thoại thành viên nếu đã nhập. Với khách vãng lai, để trống số điện thoại. Ô tiền khách đưa dùng để tính tiền thừa tại quầy.
- Mở `/staff/tickets` để lấy vé bằng mã đặt vé 8 ký tự. Khi in lại, xác minh chủ vé rồi dùng mã riêng 10 ký tự của vé. Khi API lấy vé thành công, máy chủ ghi nhận vé đã in. Nếu đóng hộp thoại in, có thể mở lại từ bản xem trước trong cùng phiên.
- Mở `/staff/check-in` để soát từng mã vé. Sau khi soát thành công, hãy đối chiếu phòng, ghế và điều kiện ưu đãi trước khi cho khách vào.
- Mở `/kiosk` trên trình duyệt riêng của máy lấy vé. Khách có thể nhập mã bằng bàn phím cảm ứng hoặc quét mã QR lấy vé trong chi tiết đơn ở mục **Vé của tôi**. Bấm **Lấy vé**, chọn **In vé** rồi **Hoàn tất**. Máy xóa phiên sau 90 giây không thao tác và cảnh báo trước 15 giây.

Camera cần quyền truy cập trên localhost hoặc HTTPS. Có thể nhập mã trực tiếp hoặc dùng máy quét hoạt động như bàn phím.

## Other routes and checks

Populate a development database and start the backend as documented in the [API guide](../docs/API.md). Use the seeded customer or employee accounts listed there. The app shows a retry action if the catalogue request fails.

- `/staff/login` opens employee sign-in. Check-in supports typed codes, keyboard scanners, and camera access on HTTPS or localhost.
- `/kiosk` opens public ticket pickup. After pickup, print or reopen the print dialog from the preview. Use the counter for replacement tickets.

Run `npm test` for API, date, customer and management checks, and `npm run build` for type checking and a production build. Run `npm run preview` to serve the build locally.

The auditorium hero is original generated artwork. Movie cards use `posterUrl` from the existing API and show title placeholders when a poster is unavailable.

## Demo data

Run `npm run prisma:seed` from `backend/` to create the demo accounts, bookings, and 30-film popular programme with real posters. The standard seed replaces the database's demo data, so use it on a disposable development database.

To include six Blender Studio shorts alongside the popular films, set `SEED_CATALOG=real` before running the standard seed.

```powershell
$env:SEED_CATALOG = 'real'
npm run prisma:seed
Remove-Item Env:SEED_CATALOG
```

To add or refresh the popular programme in an existing demo database while keeping its bookings, run `npm run prisma:seed:popular-catalog` from `backend/`. The dates shown in the app are local screening dates. See the [poster credits](public/posters/credits.html) for the sources.
