# Đổi trang quản lý của `frontend-1` sang API của `main`

Trang quản lý ở nhánh `frontend-1` đang gọi module `management` (`/management/...`). `main` đã có API làm cùng việc, chi tiết ở [API.md](API.md) mục 11, 12. Đổi web theo bảng dưới rồi bỏ module `management` là merge được. Trang khách, nhân viên, máy lấy vé không cần đổi.

## Sửa chung

- Thêm `'PATCH'` vào `RequestOptions.method` trong `api.ts`. Thêm mới dùng `POST /x`, sửa dùng `PATCH /x/:id`, body không gửi `id`.
- `format`, `roomType` là `2D`, `3D`, `IMAX`, không có `F2D`. Bỏ bảng `formats` trong `models.ts`.
- Không có `_count`. Cứ gọi `DELETE`, thứ đã dùng thì nhận 409 kèm câu tiếng Việt, hiện thẳng câu đó.

## Đối chiếu

| Đang gọi | Đổi thành | Lưu ý |
|---|---|---|
| `GET /management/catalog` | `GET /movies`, `/cinemas`, `/genres`, `/manage/products`, `/vouchers`, `/ticket-types`, `/seat-types` | Phim có `genres` thay `movieGenres`; voucher có `usedCount` |
| `POST /management/catalog/{movies,products,vouchers,cinemas,genres}` | `POST /movies`, `/products`... và `PATCH /.../:id` | Mã voucher: chữ in hoa và số, 3 đến 20 ký tự |
| `POST /management/catalog/{ticketTypes,seatTypes}` | `POST`, `PATCH` `/ticket-types`, `/seat-types` | |
| `DELETE /management/catalog/:collection/:id` | `DELETE /movies/:id`, `/cinemas/:id`, `/genres/:id`, `/ticket-types/:id`, `/seat-types/:id`, `/vouchers/:id` | Đồ ăn không xoá: `PATCH /products/:id { "isActive": false }` |
| `GET /management/venue` | `GET /manage/rooms` (phòng kèm ghế), `GET /employees`, `GET /seat-types`, `GET /movies` | |
| `GET /management/showtimes?date=` | `GET /manage/showtimes?from=&to=` (cùng ngày) | Mảng phẳng: `title`, `roomName`, `ticketCount` thay `movie.title`, `room.name`, `_count` |
| `POST /management/showtimes` | `POST /showtimes`, `PATCH /showtimes/:id` | |
| `POST /management/showtimes/:id/cancel` | `POST /showtimes/:id/cancel` | Trả cả suất kèm `cancelledCount` |
| `POST /management/rooms` | `POST /rooms`, `PATCH /rooms/:id` | Tạo cần `rows`, `columns`, `seatTypeId`; sửa chỉ đổi `name`, `roomType` |
| `POST /management/seats/:id` | `PATCH /seats/:id` | Trả mảng ghế đã sửa (ghế đôi là cả cặp) |
| `POST /management/staff` | `POST /employees`, `PATCH /employees/:id` | Tạo bắt buộc `password`. Cho nghỉ việc, đặt lại mật khẩu bằng `PATCH` |
| `GET /management/managers` | `GET /employees` (admin) | Lọc `role === 'manager'` ở web |
| `POST /management/cinemas/:id/manager` | `POST /employees` với `role: "manager"`, `cinemaId`; `PATCH /employees/:id` để đề bạt, chuyển rạp | Người bị đổi vai trò, rạp phải đăng nhập lại |
| `GET /management/report` | 3 báo cáo, xem dưới | |

## Trang tổng quan

Gọi 3 báo cáo cùng `from`, `to` (và `cinemaId` nếu admin chọn rạp):

- `GET /reports/revenue?groupBy=day`: biểu đồ theo ngày, `ticketRevenue` (tiền vé, đúng `revenue` cũ) và `ticketCount`.
- `GET /reports/occupancy`: ô tổng. Số suất là số dòng; cộng `seatCount`, `soldCount`, `checkedInCount` ra số ghế, đã bán, đã vào.
- `GET /reports/top-movies`: xếp hạng phim. Chọn một ngày thì gọi lại với `from` = `to`.
