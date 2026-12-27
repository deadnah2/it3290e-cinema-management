# API cho web

File này đủ để làm web mà không cần đọc code backend. Có đủ mọi API backend đang có (64 API), backend thêm API nào thì file cập nhật theo.

## 1. Quy ước chung

- **Địa chỉ gốc:** `http://localhost:3100/api` trên máy dev (đổi `HOST`, `PORT`, `API_PREFIX` trong `backend/.env`). Thử trực tiếp trên Swagger: `http://localhost:3100/docs`.
- **JSON dùng camelCase.** Tiền là số nguyên VND.
- **Ngày giờ trả về dạng ISO UTC**, ví dụ `2026-12-15T09:30:00.000Z`. Cột chỉ có ngày (như `dob`) cũng trả dạng `2003-05-12T00:00:00.000Z`, lấy 10 ký tự đầu là ngày.

**Mọi response có cùng một khung:**

```json
{ "message": "success", "code": 0, "params": null, "data": { } }
```

- Thành công: `code = 0`, kết quả nằm trong `data`.
- Lỗi: `data = null`, `message` là câu báo tiếng Việt, hiện thẳng cho người dùng được.

| HTTP | `code` | Nghĩa |
|---|---|---|
| 200, 201 | 0 | Thành công |
| 400 | 5 | Dữ liệu gửi lên sai |
| 401 | 2 | Chưa đăng nhập, sai tài khoản, token sai hoặc hết hạn |
| 403 | 3 | Đã đăng nhập nhưng không đủ quyền |
| 404 | 4 | Không tìm thấy |
| 409 | 6 | Trùng hoặc xung đột dữ liệu |
| 500 | 1 | Lỗi server |

Lỗi 400 do sai dữ liệu gộp lỗi của từng trường trong một câu, cách nhau dấu phẩy, mỗi lỗi dạng `<tên trường>: <lỗi>`:

```
fullName: fullName should not be empty,email: email must be an email,phone: phone phải gồm đúng 10 chữ số
```

## 2. Đăng nhập

- Đăng nhập trả về `data.accessToken`. Web lưu token lại, rồi gửi kèm header `Authorization: Bearer <token>` ở mọi API cần đăng nhập.
- Token hết hạn sau 2 giờ (server cấu hình được). Nhận 401 ở API cần đăng nhập thì đưa người dùng về trang đăng nhập.
- Token nhân viên ghi vai trò và rạp lúc đăng nhập. Nhân viên bị cho nghỉ việc, đổi vai trò hay chuyển rạp (mục 11) thì token đang dùng hết dùng được ngay: mọi API cần đăng nhập trả 401 "Nhân viên đã nghỉ việc" hoặc "Phiên đăng nhập đã cũ, hãy đăng nhập lại". Đăng nhập lại là có token đúng vai trò, rạp mới.
- **Đăng xuất: web tự xoá token.** Backend không có API đăng xuất.
- Khách và nhân viên đăng nhập bằng 2 API khác nhau.
- Phần giữa của token đọc được bằng base64 mà không cần gọi API: `{ "sub": 2, "role": "manager", "cinemaId": 1, "iat": ..., "exp": ... }`. `role` là `customer`, `staff`, `manager` hoặc `admin`; `exp` là lúc hết hạn (giây). Muốn lấy thông tin đầy đủ thì gọi `GET /auth/me`.

**Tài khoản có sẵn trong dữ liệu mẫu**, mật khẩu đều là `Cinema@123` (biến `SEED_PASSWORD` của seed):

| Vai trò | Tài khoản |
|---|---|
| Khách | `an.nguyen@gmail.com` hoặc SĐT `0912000001` |
| Admin | `admin@cinemax.vn` |
| Quản lý rạp Bách Khoa / Cầu Giấy | `manager.bk@cinemax.vn` / `manager.cg@cinemax.vn` |
| Nhân viên rạp Bách Khoa | `staff1.bk@cinemax.vn`, `staff2.bk@cinemax.vn` |

### `POST /auth/register`: khách đăng ký

Công khai. Đăng ký xong trả token luôn, không cần đăng nhập lại.

| Trường | Kiểu | Bắt buộc | Ràng buộc |
|---|---|---|---|
| `fullName` | string | Có | Tối đa 100 ký tự |
| `email` | string | Có | Đúng dạng email, tối đa 100 ký tự |
| `phone` | string | Có | Đúng 10 chữ số |
| `password` | string | Có | Ít nhất 6 ký tự |
| `dob` | string | Không | Ngày sinh `YYYY-MM-DD` |
| `gender` | string | Không | `male`, `female` hoặc `other` |

- **201:** `{ "accessToken": "eyJ..." }`
- **409:** "Email đã được dùng" hoặc "Số điện thoại đã được dùng"
- **400:** sai dữ liệu

### `POST /auth/login`: khách đăng nhập

Công khai. Body: `{ "emailOrPhone": "0912000001", "password": "Cinema@123" }`. Một ô nhập dùng được cho cả email lẫn SĐT.

- **200:** `{ "accessToken": "eyJ..." }`
- **401:** "Sai tài khoản hoặc mật khẩu"

### `POST /auth/staff-login`: nhân viên đăng nhập

Công khai. Body: `{ "email": "manager.bk@cinemax.vn", "password": "Cinema@123" }`.

- **200:** `{ "accessToken": "eyJ..." }`
- **401:** "Sai email hoặc mật khẩu" hoặc "Nhân viên đã nghỉ việc"
- **400:** email sai dạng

### `GET /auth/me`: người đang đăng nhập

Cần đăng nhập. Dữ liệu trả về khác nhau giữa khách và nhân viên.

Khách:
```json
{
  "role": "customer",
  "customerId": 1,
  "fullName": "Nguyễn Văn An",
  "email": "an.nguyen@gmail.com",
  "phone": "0912000001",
  "dob": "2003-05-12T00:00:00.000Z",
  "gender": "male",
  "loyaltyPoints": 135
}
```

Nhân viên (admin có `"cinema": null`):
```json
{
  "employeeId": 2,
  "fullName": "Quản lý CinemaX Bách Khoa",
  "email": "manager.bk@cinemax.vn",
  "phone": "0910000001",
  "role": "manager",
  "cinema": { "cinemaId": 1, "name": "CinemaX Bách Khoa" }
}
```

- **401:** "Chưa đăng nhập" (không gửi token) hoặc "Token sai hoặc đã hết hạn"

## 3. Danh mục

Công khai, không cần đăng nhập. `data` là một mảng. Thêm, sửa, xoá thể loại, loại vé, loại ghế, đồ ăn (admin) ở mục 11.

| API | Mỗi phần tử | Ghi chú |
|---|---|---|
| `GET /genres` | `{ "genreId": 1, "name": "Hành động" }` | |
| `GET /seat-types` | `{ "seatTypeId": 2, "name": "VIP", "surcharge": 5000, "isCouple": false }` | `surcharge` cộng thêm vào giá vé. Ghế đôi (`isCouple: true`) phải chọn theo cặp |
| `GET /ticket-types` | `{ "ticketTypeId": 2, "name": "HSSV", "discount": 15000, "description": "Xuất trình thẻ học sinh, sinh viên khi soát vé" }` | `discount` trừ vào giá vé. `description` có thể `null` |
| `GET /products` | `{ "productId": 1, "name": "Bắp rang bơ", "category": "food", "price": 45000 }` | Chỉ có món đang bán. `category` là `food`, `drink` hoặc `combo` |

## 4. Rạp

Công khai. Thêm, sửa, xoá rạp (admin), phòng và ghế (quản lý, admin) ở mục 11.

### `GET /cinemas`: danh sách rạp

`data` là mảng:
```json
{
  "cinemaId": 1,
  "name": "CinemaX Bách Khoa",
  "address": "1 Đại Cồ Việt, Hai Bà Trưng",
  "city": "Hà Nội",
  "hotline": "0243868001"
}
```

`hotline` có thể `null`.

### `GET /cinemas/:id`: một rạp, kèm các phòng

`data` là một rạp như một phần tử ở trên, thêm `rooms` là các phòng của rạp. Ví dụ thật `GET /cinemas/1`:
```json
{
  "cinemaId": 1,
  "name": "CinemaX Bách Khoa",
  "address": "1 Đại Cồ Việt, Hai Bà Trưng",
  "city": "Hà Nội",
  "hotline": "0243868001",
  "rooms": [
    { "roomId": 1, "name": "P1", "roomType": "2D" },
    { "roomId": 2, "name": "P2", "roomType": "3D" },
    { "roomId": 3, "name": "P3", "roomType": "IMAX" }
  ]
}
```

- `roomType` là định dạng cao nhất phòng chiếu được, theo thứ tự `2D` < `3D` < `IMAX`. Phòng 3D chiếu được 2D và 3D, phòng IMAX chiếu được cả ba
- Form thêm suất chiếu (mục 11) lấy phòng ở đây, rồi chỉ cho chọn `format` không vượt `roomType` của phòng đã chọn

- **404:** "Không tìm thấy dữ liệu"
- **400:** `id` không phải số

## 5. Phim

Công khai. Thêm, sửa, xoá phim (admin) ở mục 11.

### `GET /movies`: danh sách phim

Tham số trên URL, đều không bắt buộc, gửi nhiều cái thì phim phải thoả hết:

| Tham số | Ý nghĩa |
|---|---|
| `genreId` | Số. Phim có thể loại này (phim nhiều thể loại thì chỉ cần một cái khớp) |
| `status` | `now_showing`: đã khởi chiếu và còn suất chưa chiếu. `coming_soon`: chưa tới ngày khởi chiếu. Không gửi thì lấy mọi phim |
| `search` | Tìm trong tên phim, không phân biệt hoa thường. Phải gõ đúng dấu: `bầu trời` ra phim, `bau troi` thì không |

Phim khởi chiếu mới nhất đứng đầu. Phim đã khởi chiếu mà hết suất thì không có trong `now_showing` lẫn `coming_soon`, chỉ có khi không gửi `status`.

`data` là mảng, mỗi phần tử giống `GET /movies/:id` bên dưới, trừ `nextShowtime`.

Ví dụ: `GET /movies?genreId=5&status=now_showing` ra một phim, "Bóng Ma Nhà Số 7".

- **400:** `status` sai (`status must be one of the following values: now_showing, coming_soon`), `genreId` không phải số

### `GET /movies/:id`: một phim

```json
{
  "movieId": 1,
  "title": "Biệt Đội Bầu Trời",
  "description": "Phim hành động, phiêu lưu của đạo diễn James Carter",
  "durationMin": 128,
  "releaseDate": "2026-11-05T00:00:00.000Z",
  "ageRating": "T13",
  "language": "Tiếng Anh",
  "director": "James Carter",
  "posterUrl": null,
  "trailerUrl": null,
  "genres": [
    { "genreId": 1, "name": "Hành động" },
    { "genreId": 2, "name": "Phiêu lưu" }
  ],
  "nextShowtime": "2026-12-24T06:00:00.000Z"
}
```

- `releaseDate` là ngày, lấy 10 ký tự đầu: `2026-11-05`
- `nextShowtime`: giờ bắt đầu (UTC) của suất sắp chiếu gần nhất, `null` nếu chưa có suất. Web đổi sang giờ Việt Nam rồi mở lịch chiếu đúng ngày đó
- `ageRating`: `P`, `K`, `T13`, `T16`, `T18`
- `description`, `language`, `director`, `posterUrl`, `trailerUrl` có thể `null`
- `genres` sắp theo `genreId`, có thể rỗng
- Phim sắp chiếu hay đã hết suất vẫn xem chi tiết được
- **404:** "Không tìm thấy dữ liệu"
- **400:** `id` không phải số

## 6. Suất chiếu

Công khai.

### `GET /showtimes`: lịch chiếu trong một ngày, chia theo rạp

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `date` | có | Ngày chiếu theo giờ Việt Nam, dạng `YYYY-MM-DD` |
| `movieId` | không | Chỉ lấy suất của phim này |
| `cinemaId` | không | Chỉ lấy suất của rạp này |

Chỉ có suất chưa huỷ và **chưa bắt đầu**: gọi ngày hôm nay lúc 15:00 thì không còn suất 13:00. Suất thuộc ngày nó bắt đầu, nên suất 23:15 kết thúc lúc 02:00 hôm sau vẫn nằm ở ngày bắt đầu.

`data` là mảng rạp, sắp theo `cinemaId`. Rạp không có suất nào khớp thì không có trong mảng; không có suất nào thì `data` là `[]`. Mỗi rạp kèm `showtimes` sắp theo giờ bắt đầu.

Ví dụ `GET /showtimes?date=2026-12-17&movieId=1` (rút gọn):
```json
[
  {
    "cinemaId": 1,
    "name": "CinemaX Bách Khoa",
    "address": "1 Đại Cồ Việt, Hai Bà Trưng",
    "showtimes": [
      {
        "showtimeId": 426,
        "startTime": "2026-12-17T06:00:00.000Z",
        "endTime": "2026-12-17T08:23:00.000Z",
        "format": "IMAX",
        "languageVersion": "dubbed",
        "basePrice": 150000,
        "roomName": "P3",
        "movie": { "movieId": 1, "title": "Biệt Đội Bầu Trời", "ageRating": "T13", "posterUrl": null }
      },
      { "showtimeId": 423, "startTime": "2026-12-17T09:30:00.000Z", "...": "..." }
    ]
  },
  {
    "cinemaId": 2,
    "name": "CinemaX Cầu Giấy",
    "address": "241 Xuân Thủy, Cầu Giấy",
    "showtimes": [
      { "showtimeId": 430, "startTime": "2026-12-17T02:30:00.000Z", "...": "..." }
    ]
  }
]
```

- `startTime`, `endTime` là giờ UTC: `2026-12-17T06:00:00.000Z` là 13:00 giờ Việt Nam
- `format`: `2D`, `3D`, `IMAX`
- `languageVersion`: `subtitle` (phụ đề), `dubbed` (lồng tiếng)
- `basePrice`: giá gốc của suất, chưa cộng phụ thu loại ghế, chưa trừ giảm giá loại vé
- `movie.posterUrl` có thể `null`
- **400:** thiếu `date`, `date` sai dạng hoặc không có thật (`2026-02-30`), `movieId` hay `cinemaId` không phải số

## 7. Sơ đồ ghế

Công khai, không cần đăng nhập. Giữ ghế (luồng đặt vé) mới cần đăng nhập.

### `GET /showtimes/:id/seats`: mọi ghế của phòng chiếu suất này, kèm trạng thái

`data` là mảng ghế, sắp theo hàng rồi theo số ghế. Ví dụ suất 431 (phòng 8 hàng A–H, mỗi hàng 12 ghế):
```json
[
  { "seatId": 333, "seatRow": "A", "seatNumber": 1, "seatType": "Standard", "surcharge": 0, "isCouple": false, "status": "held" },
  { "seatId": 334, "seatRow": "A", "seatNumber": 2, "seatType": "Standard", "surcharge": 0, "isCouple": false, "status": "held" },
  { "seatId": 335, "seatRow": "A", "seatNumber": 3, "seatType": "Standard", "surcharge": 0, "isCouple": false, "status": "available" },
  { "seatId": 417, "seatRow": "H", "seatNumber": 1, "seatType": "Couple", "surcharge": 25000, "isCouple": true, "status": "available" }
]
```

| `status` | Ý nghĩa | Chọn được không |
|---|---|---|
| `available` | Ghế trống | Được |
| `held` | Có người đang giữ, chưa thanh toán, còn trong hạn giữ ghế (10 phút) | Không |
| `sold` | Đã bán | Không |
| `inactive` | Ghế hỏng, tạm ngưng bán | Không |

- Hết hạn giữ ghế mà chưa thanh toán thì ghế trở lại `available` ngay ở lần gọi sau
- Sơ đồ chỉ đúng tại lúc gọi; ghế đang trống vẫn có thể bị người khác giữ trước khi mình bấm giữ
- `surcharge`: phụ thu của loại ghế, cộng vào giá gốc của suất
- Ghế đôi (`isCouple: true`) phải chọn cả cặp: ghế số lẻ n đi cùng ghế n+1 cùng hàng (H1 với H2, H3 với H4)
- **404:** "Không tìm thấy dữ liệu" (không có suất này)
- **400:** `id` không phải số

## 8. Đặt vé

Luồng màn hình: sơ đồ ghế và bắp nước → `POST /bookings` (giữ ghế, bắt đầu đếm ngược) → màn thanh toán → trả tiền. Chọn nhầm ghế thì bấm huỷ (`POST /bookings/:id/cancel`) để chọn lại ngay. Hết hạn giữ ghế mà chưa trả tiền thì đơn tự huỷ, ghế trở lại trống.

### `POST /bookings`: giữ ghế, tạo đơn chờ thanh toán

Khách (`customer`) đặt online, hoặc nhân viên, quản lý rạp (`staff`, `manager`) bán ở quầy rạp mình. Token admin ra 403.

```json
{
  "showtimeId": 431,
  "seats": [
    { "seatId": 333, "ticketTypeId": 1 },
    { "seatId": 334, "ticketTypeId": 2 },
    { "seatId": 417, "ticketTypeId": 1 },
    { "seatId": 418, "ticketTypeId": 1 }
  ],
  "products": [
    { "productId": 1, "quantity": 2 }
  ]
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `showtimeId` | có | Suất chiếu |
| `seats` | có, ít nhất 1 | Mỗi ghế một loại vé (`GET /ticket-types`): người lớn, HSSV, trẻ em |
| `products` | không | Bắp nước, `quantity` từ 1 |
| `customerPhone` | không | Chỉ quầy gửi: SĐT thành viên, đơn gắn vào tài khoản khách để khách được cộng điểm và thấy đơn ở "Vé của tôi". Không gửi là khách vãng lai. Khách online gửi thì bị bỏ qua |

Ghế đôi: khách bấm một nửa thì web tự chọn luôn nửa kia (ghế số lẻ n đi cùng n+1 cùng hàng) và gửi cả 2 ghế.

`data` trả về (201, ví dụ thật, rút gọn):
```json
{
  "bookingId": 63,
  "bookingCode": "HSBR98YL",
  "status": "pending",
  "createdAt": "2026-12-16T06:59:54.893Z",
  "tickets": [
    { "seatId": 333, "ticketTypeId": 1, "price": 90000 },
    { "seatId": 334, "ticketTypeId": 2, "price": 75000 },
    { "seatId": 417, "ticketTypeId": 1, "price": 115000 }
  ],
  "bookingProducts": [
    { "productId": 1, "quantity": 2, "unitPrice": 45000 }
  ],
  "subtotal": 590000,
  "holdExpiresAt": "2026-12-16T07:09:54.893Z"
}
```

- `price` của vé = giá gốc của suất + phụ thu loại ghế − giảm theo loại vé
- `subtotal`: tạm tính, **chưa** trừ voucher và điểm. Số phải trả lấy ở màn thanh toán
- `holdExpiresAt`: hạn giữ ghế (10 phút từ lúc tạo), dùng cho đồng hồ đếm ngược
- **401:** chưa đăng nhập. **403:** admin, hoặc nhân viên bán suất của rạp khác ("Suất của rạp khác, nhân viên rạp này không bán được")
- **400:** SĐT không có thành viên ("Không có thành viên có SĐT 0999999999") hoặc không đủ 10 chữ số, `seats` rỗng, một ghế hoặc một món chọn hai lần, ghế không thuộc phòng của suất, ghế đôi thiếu nửa kia ("Ghế đôi H3 phải chọn cùng ghế H4"), loại vé không có, món không có hoặc đã ngừng bán, `quantity` dưới 1, suất đã bắt đầu hoặc đã huỷ (`SHOWTIME_CLOSED: ...`), ghế hỏng (`SEAT_INACTIVE: ...`)
- **404:** không có suất
- **409:** "Ghế vừa có người đặt, vui lòng chọn ghế khác": tải lại sơ đồ ghế cho khách chọn lại

### `GET /bookings/:id/quote`: báo giá trước khi thanh toán

Khách: chỉ đơn online của mình. Nhân viên, quản lý: chỉ đơn bán ở quầy của rạp mình (ai trong rạp thu tiền cũng được, không cần là người bán). API này chỉ tính, không lưu gì: web gọi lại mỗi lần khách đổi mã giảm giá hoặc số điểm, rồi hiện số tiền phải trả.

| Tham số (query) | Bắt buộc | Ý nghĩa |
|---|---|---|
| `voucherCode` | không | Mã giảm giá, ví dụ `GIAM10` |
| `points` | không, mặc định 0 | Số điểm muốn dùng, 1 điểm = 1.000đ. Số điểm đang có lấy ở `loyaltyPoints` của `GET /auth/me` |

Ví dụ thật: đơn có vé người lớn 105.000, vé HSSV 90.000, 1 bắp 45.000, áp `GIAM10` và dùng 30 điểm.

`GET /bookings/75/quote?voucherCode=GIAM10&points=30`, `data` trả về (200):
```json
{
  "ticketAmount": 195000,
  "productAmount": 45000,
  "voucherId": 1,
  "discountAmount": 24000,
  "pointsUsed": 30,
  "totalAmount": 186000,
  "pointsEarned": 9
}
```

- `ticketAmount`, `productAmount`: tổng tiền vé, tổng tiền bắp nước
- `voucherId`: mã giảm giá được áp, `null` nếu không dùng mã
- `discountAmount`: số tiền mã giảm giá trừ đi
- `totalAmount`: số tiền phải trả = `ticketAmount + productAmount − discountAmount − pointsUsed × 1000`
- `pointsEarned`: điểm được cộng sau khi thanh toán (5% `totalAmount`, mỗi 1.000đ một điểm, bỏ phần lẻ)
- **401:** chưa đăng nhập. **403:** admin
- **404:** không có đơn, hoặc đơn ngoài quyền: khách xem đơn người khác hay đơn quầy (kể cả đơn quầy gắn SĐT của mình), nhân viên xem đơn online hay đơn của rạp khác
- **400:** `points` không phải số nguyên, hoặc một trong các lỗi dưới. Hiện thẳng câu báo cho khách
  - `VOUCHER_INVALID`: không có mã, hoặc mã hết hạn hay chưa tới ngày dùng
  - `VOUCHER_MIN_ORDER`: đơn chưa đủ giá trị tối thiểu của mã ("Mã TRU50K chỉ dùng cho đơn từ 200.000đ")
  - `VOUCHER_USED_UP`: mã hết lượt dùng
  - `POINTS_INVALID`: số điểm âm
  - `POINTS_NOT_ALLOWED`: đơn bán ở quầy không được dùng điểm, vì ở quầy không xác minh được chủ tài khoản (vẫn được cộng điểm)
  - `POINTS_NOT_ENOUGH`: dùng nhiều hơn số điểm đang có ("Khách chỉ có 141 điểm")
  - `POINTS_EXCEED_TOTAL`: số điểm quy ra tiền vượt số tiền còn lại sau giảm giá ("Đơn này dùng tối đa 105 điểm")

### `POST /bookings/:id/pay`: thanh toán

Cùng quyền như báo giá, trong 10 phút giữ ghế. Thẻ và ví là giả lập: server coi như trả thành công ngay và tự sinh mã giao dịch. Tiền mặt ở quầy không có mã giao dịch.

```json
{ "method": "card", "voucherCode": "GIAM10", "points": 30 }
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `method` | có | Khách online: `card` hoặc `e_wallet`. Quầy: `cash` hoặc `card` |
| `voucherCode` | không | Như báo giá |
| `points` | không, mặc định 0 | Như báo giá |

Gửi đúng mã và số điểm khách vừa xem ở báo giá. Server tính lại bằng đúng công thức báo giá.

`data` trả về (200, ví dụ thật):
```json
{
  "bookingId": 82,
  "bookingCode": "VW5CE6UR",
  "status": "paid",
  "discountAmount": 24000,
  "pointsUsed": 30,
  "pointsEarned": 9,
  "totalAmount": 186000
}
```

- Điểm của khách đổi ngay: trừ `pointsUsed`, cộng `pointsEarned` (ví dụ trên: 141 → 120)
- Đơn 0đ (mã giảm giá hoặc điểm trả hết) vẫn thành `paid`
- Trả xong thì chuyển sang màn vé của tôi bằng `bookingCode`
- **401:** chưa đăng nhập. **403:** admin. **404:** như báo giá
- **400:** khách trả tiền mặt ("Thanh toán online chỉ dùng thẻ hoặc ví"), quầy trả bằng ví ("Tại quầy chỉ nhận tiền mặt hoặc thẻ"), hoặc lỗi mã giảm giá, điểm như báo giá. Khách ở lại màn thanh toán sửa rồi gửi lại
- **409:** đơn không trả được nữa, web rời màn thanh toán
  - `BOOKING_EXPIRED`: quá 10 phút giữ ghế, hoặc đơn đã bị huỷ, về sơ đồ ghế chọn lại
  - `BOOKING_NOT_PENDING`: đơn đã thanh toán rồi (ví dụ bấm hai lần), sang màn vé của tôi
  - `SHOWTIME_CANCELLED`: rạp đã huỷ suất, về danh sách suất chiếu

### `POST /bookings/:id/cancel`: huỷ đơn đang chờ thanh toán

Cùng quyền như báo giá. Dùng khi khách chọn nhầm hoặc thiếu ghế, hay khách ở quầy đổi ý: ghế trống lại ngay, không phải chờ hết 10 phút giữ ghế. Không có body.

`data` trả về (200, ví dụ thật):
```json
{ "bookingId": 96, "bookingCode": "YD8HRUJU", "status": "cancelled" }
```

- Vé của đơn bị xoá nên ghế về `available` ngay. Đơn còn lại với `status = cancelled`, không hiện ở `GET /me/bookings`
- Trả về 200 thì xoá đơn đang chờ lưu ở web và về sơ đồ ghế
- Chỉ huỷ được đơn `pending`. Đơn đã thanh toán không huỷ được (chỉ rạp huỷ suất mới hoàn tiền)
- Bấm thanh toán và huỷ cùng lúc thì chỉ một lệnh thành công, lệnh kia ra 409
- **401:** chưa đăng nhập. **403:** admin. **404:** như báo giá
- **409:** "Đơn không còn chờ thanh toán": đơn đã thanh toán hoặc đã huỷ ở nơi khác (tab khác, hết hạn giữ ghế). Web cũng xoá đơn đang chờ và về sơ đồ ghế, sơ đồ hiện đúng trạng thái ghế

## 9. Vé của tôi

Chỉ khách đã đăng nhập (`role = customer`). Token nhân viên ra 403.

### `GET /me/bookings`: danh sách đơn đã trả

Chỉ có đơn đã thanh toán, kể cả đơn đã trả rồi bị rạp huỷ suất (`cancelled`, đã hoàn tiền), và đơn mua ở quầy có đọc SĐT của khách. Không có đơn đang chờ thanh toán và đơn hết hạn chưa trả. Đơn mới tạo đứng đầu.

`data` trả về (200, ví dụ thật, rút gọn còn 2 đơn):
```json
[
  {
    "bookingCode": "BZK5PCT9",
    "status": "paid",
    "createdAt": "2026-12-15T01:04:00.000Z",
    "totalAmount": 370000,
    "startTime": "2026-12-15T13:00:00.000Z",
    "title": "Bóng Ma Nhà Số 7",
    "posterUrl": null,
    "cinemaName": "CinemaX Cầu Giấy",
    "roomName": "P2",
    "ticketCount": 4,
    "checkedInCount": 4
  },
  {
    "bookingCode": "RQZM369V",
    "status": "cancelled",
    "createdAt": "2026-12-07T20:45:00.000Z",
    "totalAmount": 170000,
    "startTime": "2026-12-10T13:00:00.000Z",
    "title": "Thám Tử Mèo Mun",
    "posterUrl": null,
    "cinemaName": "CinemaX Bách Khoa",
    "roomName": "P1",
    "ticketCount": 2,
    "checkedInCount": 0
  }
]
```

- `status`: `paid` là đã thanh toán, `cancelled` là rạp đã huỷ suất và đã hoàn tiền
- `startTime`: giờ chiếu. `ticketCount`: số ghế. `checkedInCount`: số vé đã vào cửa, bằng `ticketCount` là đã dùng hết vé

### `GET /me/bookings/:bookingCode`: chi tiết một đơn

Màn vé có QR. Sau khi thanh toán, web mở màn này bằng `bookingCode` mà `POST /bookings/:id/pay` trả về.

`data` trả về (200, ví dụ thật):
```json
{
  "bookingCode": "CFT4KK94",
  "status": "paid",
  "createdAt": "2026-12-08T03:44:00.000Z",
  "discountAmount": 50000,
  "pointsUsed": 0,
  "pointsEarned": 8,
  "totalAmount": 165000,
  "voucher": { "code": "TRU50K" },
  "showtime": {
    "status": "scheduled",
    "startTime": "2026-12-10T09:30:00.000Z",
    "endTime": "2026-12-10T11:23:00.000Z",
    "movie": { "title": "Bóng Ma Nhà Số 7", "posterUrl": null, "ageRating": "T18" },
    "room": {
      "name": "P1",
      "cinema": { "name": "CinemaX Bách Khoa", "address": "1 Đại Cồ Việt, Hai Bà Trưng" }
    }
  },
  "tickets": [
    {
      "ticketCode": "9MFZ6Q5G95",
      "price": 100000,
      "checkedInAt": "2026-12-10T09:27:00.000Z",
      "seat": { "seatRow": "H", "seatNumber": 11 },
      "ticketType": { "name": "HSSV" }
    },
    {
      "ticketCode": "4UFFNZMVD2",
      "price": 115000,
      "checkedInAt": "2026-12-10T09:19:00.000Z",
      "seat": { "seatRow": "H", "seatNumber": 12 },
      "ticketType": { "name": "Người lớn" }
    }
  ],
  "bookingProducts": [],
  "payments": [
    {
      "amount": 165000,
      "method": "e_wallet",
      "status": "success",
      "paidAt": "2026-12-08T03:46:00.000Z",
      "refundedAt": null
    }
  ]
}
```

- **Mỗi vé một QR, vẽ từ `ticketCode`.** Nhân viên quét mã này khi soát vé
- `checkedInAt` khác `null`: vé đã vào cửa, hiện "Đã sử dụng"
- `showtime.status`: `cancelled` là rạp đã huỷ suất
- **Đơn `pending`** (khách mở lại đơn đang chờ thanh toán) có thêm `holdExpiresAt`: hết giờ này mà chưa trả thì ghế bị nhả, giống `holdExpiresAt` của `POST /bookings`. Đơn khác không có trường này
- `voucher`: `null` nếu không dùng mã giảm giá. `bookingProducts`: `[]` nếu không mua bắp nước
- `payments`: đơn 0đ (mã giảm giá hoặc điểm trả hết) không có giao dịch nên là `[]`. Đơn bị huỷ suất có `status: "refunded"` và `refundedAt`
- **Đơn `cancelled`:** `pointsUsed`, `pointsEarned` giữ con số lúc thanh toán, nhưng lúc huỷ suất hệ thống đã trả lại điểm đã dùng và thu lại điểm đã cộng. Đừng hiện "được cộng N điểm" cho đơn này
- **404:** không có đơn, hoặc đơn của người khác

## 10. Tại rạp

### `POST /kiosk/pickup`: máy tự động in vé

Công khai, máy không cần đăng nhập. Khách nhập mã đặt vé, đơn phải đã thanh toán. Máy chỉ in những vé chưa in. In rồi mà mất vé thì khách ra quầy.

```json
{ "bookingCode": "VQF48XK7" }
```

`data` trả về (200, ví dụ thật):
```json
{
  "bookingCode": "VQF48XK7",
  "title": "Bóng Ma Nhà Số 7",
  "ageRating": "T18",
  "cinemaName": "CinemaX Bách Khoa",
  "roomName": "P1",
  "startTime": "2026-12-22T06:00:00.000Z",
  "tickets": [
    { "ticketCode": "ZCVLNJFCWT", "seatRow": "B", "seatNumber": 1, "ticketType": "Người lớn", "price": 90000 },
    { "ticketCode": "LECS9SEBUK", "seatRow": "B", "seatNumber": 2, "ticketType": "Người lớn", "price": 90000 }
  ]
}
```

- Mỗi phần tử của `tickets` in thành một tờ vé, mã QR vẽ từ `ticketCode` (giống QR trong "Vé của tôi")
- **400:** mã rỗng, hoặc đơn chưa thanh toán hay đã huỷ ("Đơn đang ở trạng thái pending, không lấy vé được")
- **404:** không có mã đặt vé
- **409:** "Vé của đơn này đã in hết, mất vé thì ra quầy để in lại"

### `POST /counter/pickup`: nhân viên in vé ở quầy

`staff`, `manager`. Body và `data` giống máy tự động.

- **401:** chưa đăng nhập. **403:** không phải nhân viên, hoặc đơn của rạp khác ("Đơn của rạp khác, nhân viên rạp này không in được")
- **400, 404, 409:** như máy tự động

### `POST /tickets/:ticketCode/reprint`: in lại một vé bị mất

`staff`, `manager`. Nhân viên xác minh người đứng trước quầy là chủ vé (hỏi SĐT, xem vé trên điện thoại) rồi mới bấm. `data` giống trên, `tickets` có đúng 1 vé.

- Vé in lại giữ nguyên `ticketCode`. Mỗi mã chỉ vào cửa được một lần, nên vé cũ và vé mới không cùng vào được
- **403:** vé của rạp khác ("Vé của rạp khác, nhân viên rạp này không in được")
- **400:** đơn chưa thanh toán hoặc đã huỷ
- **404:** không có mã vé
- **409:** "Vé đã vào cửa, không in lại được"

### `POST /check-in`: soát vé ở cửa phòng chiếu

`staff`, `manager`. Nhân viên quét QR trên vé giấy hoặc trên điện thoại của khách, được `ticketCode`. Mở cửa từ 30 phút trước đến 30 phút sau giờ chiếu.

```json
{ "ticketCode": "D2VN6JVV5A" }
```

`data` trả về (200, ví dụ thật), để nhân viên đối chiếu:
```json
{
  "title": "Biệt Đội Bầu Trời",
  "roomName": "P1",
  "seatLabel": "C2",
  "ticketType": "HSSV",
  "startTime": "2026-12-21T02:30:00.000Z"
}
```

- `ticketType` là HSSV hoặc trẻ em thì nhân viên kiểm thẻ hoặc tuổi
- **401:** chưa đăng nhập. **403:** không phải nhân viên, hoặc vé của rạp khác (`WRONG_CINEMA: Vé của rạp khác, nhân viên rạp này không soát được`)
- **404:** `TICKET_NOT_FOUND: Không có vé KHONGCO123`
- **409:** `ALREADY_CHECKED_IN: Vé đã soát lúc 09:14 21/12`. Hai nhân viên quét cùng một vé cùng lúc thì một người nhận 409
- **400:** mã rỗng, `TOO_EARLY: Mở cửa soát vé từ 12:30 22/12`, `TOO_LATE: Đã đóng cửa soát vé lúc 10:00 10/12`, `NOT_PAID: Đơn của vé đang ở trạng thái pending`, `EMPLOYEE_INACTIVE` (tài khoản nhân viên đã bị khoá)

## 11. Quản lý

Đồ ăn, mã giảm giá, phim, rạp, thể loại, loại vé, loại ghế: chỉ `admin`. Suất chiếu, phòng, ghế, nhân viên: `manager` (chỉ rạp mình) và `admin` (mọi rạp). Token khác ra 403. Lỗi vi phạm ràng buộc của bảng trả 400 kèm câu tiếng Việt (ví dụ "Ngày kết thúc phải sau ngày bắt đầu").

### Đồ ăn

| API | Việc |
|---|---|
| `GET /manage/products` | Mọi món, **kể cả đã ngừng bán**. Màn quản lý dùng API này, không dùng `GET /products` của khách (chỉ có món đang bán) |
| `POST /products` | Thêm món |
| `PATCH /products/:id` | Sửa món, gửi trường nào sửa trường đó |

Cả 3 API trả món theo cùng một dạng (`GET` trả mảng), ví dụ thật:
```json
{ "productId": 2, "name": "Bắp phô mai", "category": "food", "price": 55000, "isActive": true }
```

Body `POST`:
```json
{ "name": "Bắp caramel", "category": "food", "price": 50000 }
```

Body `PATCH`, ví dụ:
```json
{ "price": 55000 }
{ "isActive": false }
{ "isActive": true }
```

- `category`: `food`, `drink` hoặc `combo`. `price` từ 1
- Không xoá món. Ngừng bán bằng `{ "isActive": false }`: món biến khỏi `GET /products` của khách nhưng vẫn có trong `GET /manage/products`. Bán lại bằng `{ "isActive": true }`
- Đổi giá chỉ áp cho đơn sau, đơn cũ giữ giá lúc mua
- **400:** sai dạng. **404:** không có món

### Mã giảm giá: `GET /vouchers`, `POST /vouchers`, `PATCH /vouchers/:id`, `DELETE /vouchers/:id`

`GET /vouchers`, mỗi phần tử (ví dụ thật):
```json
{
  "voucherId": 2,
  "code": "TRU50K",
  "description": "Giảm 50.000đ cho đơn từ 200.000đ",
  "discountType": "fixed",
  "discountValue": 50000,
  "minOrderAmount": 200000,
  "startDate": "2026-11-20T17:00:00.000Z",
  "endDate": "2027-01-20T16:59:00.000Z",
  "usageLimit": 50,
  "usedCount": 5
}
```

- `usedCount`: số đơn đã thanh toán dùng mã này. `usageLimit: null` là không giới hạn

Body `POST` (`PATCH` gửi trường nào sửa trường đó):
```json
{
  "code": "TET2027",
  "description": "Giảm 20% dịp Tết",
  "discountType": "percent",
  "discountValue": 20,
  "minOrderAmount": 0,
  "startDate": "2026-12-20T00:00:00+07:00",
  "endDate": "2027-02-05T00:00:00+07:00",
  "usageLimit": 500
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `code` | có | Chữ in hoa và số, 3 đến 20 ký tự. Khách gõ đúng mã này ở màn thanh toán |
| `discountType` | có | `percent`: giảm theo phần trăm. `fixed`: giảm một số tiền |
| `discountValue` | có | Từ 1. `percent` thì tối đa 100 |
| `minOrderAmount` | không, mặc định 0 | Đơn tối thiểu để dùng mã |
| `startDate`, `endDate` | có | Ngày giờ có múi giờ. `endDate` phải sau `startDate` |
| `usageLimit` | không | Số lượt tối đa, bỏ trống là không giới hạn |

- Sửa mã không đổi đơn cũ: đơn đã lưu số tiền giảm lúc thanh toán
- **`DELETE`:** chỉ xoá được mã chưa đơn nào dùng, `data` là `null`. Mã đã dùng thì 409 "Mã đã dùng ở 1 đơn, không xoá được. Muốn dừng mã thì sửa ngày kết thúc": đơn cũ cần mã để xem lại chi tiết. Dừng mã bằng `PATCH { "endDate": <bây giờ> }`
- **400:** sai dạng, "Giảm theo phần trăm tối đa 100", "Ngày kết thúc phải sau ngày bắt đầu" (kể cả khi chỉ sửa một trong hai ngày)
- **404:** không có mã. **409:** "Trùng dữ liệu: code", mã đã dùng mà xoá

### Phim: `POST /movies`, `PATCH /movies/:id`, `DELETE /movies/:id`

Body `POST`:
```json
{
  "title": "Mùa Đông Ở Sa Pa",
  "description": "Chuyện tình trên núi",
  "durationMin": 110,
  "releaseDate": "2027-01-10",
  "ageRating": "T13",
  "language": "Tiếng Việt",
  "director": "Nguyễn Văn A",
  "posterUrl": "https://example.com/poster.jpg",
  "trailerUrl": "https://example.com/trailer.mp4",
  "genreIds": [4, 6]
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `title` | có | Tối đa 200 ký tự |
| `durationMin` | có | Thời lượng, phút, từ 1 |
| `releaseDate` | có | Ngày khởi chiếu, dạng `YYYY-MM-DD` |
| `ageRating` | có | `P`, `K`, `T13`, `T16`, `T18` |
| `genreIds` | có, ít nhất 1, không trùng | Thể loại, lấy từ `GET /genres` |
| `description`, `language`, `director`, `posterUrl`, `trailerUrl` | không | `language` tối đa 30, `director` tối đa 100, hai đường dẫn tối đa 500 ký tự |

`POST` và `PATCH` trả phim theo đúng dạng của `GET /movies/:id` (ví dụ thật):
```json
{
  "movieId": 7,
  "title": "Mùa Đông Ở Sa Pa",
  "description": "Chuyện tình trên núi",
  "durationMin": 110,
  "releaseDate": "2027-01-10T00:00:00.000Z",
  "ageRating": "T13",
  "language": null,
  "director": null,
  "posterUrl": null,
  "trailerUrl": null,
  "genres": [
    { "genreId": 4, "name": "Hài" },
    { "genreId": 6, "name": "Tình cảm" }
  ],
  "nextShowtime": null
}
```

**`PATCH`:** gửi trường nào sửa trường đó. Gửi `genreIds` thì **thay toàn bộ** thể loại bằng danh sách mới. Phim đã có suất chiếu thì:
- Đổi `durationMin`: giờ kết thúc của mọi suất (trừ suất đã huỷ) được tính lại. Dài hơn mà đè lên suất sau trong cùng phòng thì 409 `SHOWTIME_OVERLAP: Phòng P3 đã có suất từ 23:15 07/12 đến 02:00 08/12` (suất bị đè, có thể là suất đã chiếu), phim giữ nguyên
- Đổi `releaseDate`: có suất chiếu trước ngày mới thì 400 `BEFORE_RELEASE: Phim khởi chiếu ngày 10/12/2026`. Dời sớm hơn, hoặc dời trễ mà vẫn trước suất sớm nhất thì được
- Gửi lại đúng thời lượng, ngày cũ (form sửa gửi cả form) thì không kiểm gì thêm

**`DELETE`:** chỉ xoá được phim chưa có suất chiếu, `data` là `null`.

- **400:** sai dạng, "Có thể loại không tồn tại", `BEFORE_RELEASE`
- **404:** không có phim
- **409:** `SHOWTIME_OVERLAP`, "Phim đã có suất chiếu, không xoá được"

### Suất chiếu: `GET /manage/showtimes`, `POST /showtimes`, `PATCH /showtimes/:id`, `POST /showtimes/:id/cancel`

`manager` chỉ thấy và chỉ sửa suất của rạp mình. `admin` làm được mọi rạp.

**Một suất** (cả 4 API trả cùng dạng này, `GET` trả mảng), ví dụ thật:
```json
{
  "showtimeId": 573,
  "startTime": "2026-12-26T15:00:00.000Z",
  "endTime": "2026-12-26T17:07:00.000Z",
  "format": "2D",
  "languageVersion": "subtitle",
  "basePrice": 90000,
  "status": "scheduled",
  "movieId": 2,
  "title": "Mùa Hè Ở Hội An",
  "roomId": 1,
  "roomName": "P1",
  "cinemaId": 1,
  "cinemaName": "CinemaX Bách Khoa",
  "ticketCount": 0
}
```

- `startTime`, `endTime` là giờ UTC: ví dụ trên là 22:00 ngày 26/12 đến 00:07 ngày 27/12 giờ Việt Nam
- `endTime` do DB tự tính: giờ bắt đầu + thời lượng phim + 15 phút dọn phòng. Web không gửi `endTime`
- `format`: `2D`, `3D`, `IMAX`. `languageVersion`: `subtitle`, `dubbed`
- `status`: `scheduled` (đang mở bán), `cancelled` (đã huỷ)
- `ticketCount`: số vé đã giữ hoặc đã bán. Lớn hơn 0 thì không đổi được phòng, giờ, phim, định dạng (vẫn đổi được giá và ngôn ngữ). Web nên khoá các ô đó

#### `GET /manage/showtimes`: danh sách suất trong một khoảng ngày

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `from` | có | Từ ngày, giờ Việt Nam, `YYYY-MM-DD` |
| `to` | có | Đến hết ngày này, `YYYY-MM-DD`. Xem một ngày thì `from` = `to` |
| `cinemaId` | không | Chỉ `admin` dùng để lọc rạp. `manager` gửi cũng bị bỏ qua, luôn ra rạp mình |
| `status` | không | `scheduled` hoặc `cancelled`. Bỏ trống là cả hai |

Khác `GET /showtimes` của khách: có cả suất đã chiếu, suất đã huỷ, và trả mảng phẳng (không chia theo rạp). Sắp theo giờ bắt đầu, cùng giờ thì theo phòng.

Ví dụ `GET /manage/showtimes?from=2026-12-26&to=2026-12-26` với token quản lý Bách Khoa: 13 suất của rạp Bách Khoa. Cùng câu đó với token admin: 27 suất của cả hai rạp.

- **400:** thiếu `from` hoặc `to`, sai dạng, `status` sai

#### `POST /showtimes`: thêm suất

```json
{
  "movieId": 2,
  "roomId": 1,
  "startTime": "2026-12-26T22:00:00+07:00",
  "format": "2D",
  "languageVersion": "subtitle",
  "basePrice": 90000
}
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `movieId` | có | Phim, lấy từ `GET /movies` |
| `roomId` | có | Phòng, lấy từ `rooms` của `GET /cinemas/:id`. `manager` chỉ chọn được phòng rạp mình (`cinemaId` trong token) |
| `startTime` | có | Ngày giờ có múi giờ, phải sau thời điểm hiện tại |
| `format` | có | `2D`, `3D`, `IMAX`. Phòng chiếu được định dạng thấp hơn loại phòng: phòng IMAX chiếu được cả 3, phòng 3D chiếu được 2D và 3D, phòng 2D chỉ chiếu 2D |
| `languageVersion` | có | `subtitle` hoặc `dubbed` |
| `basePrice` | có | Giá gốc của suất, từ 1 |

Trả 201 với suất vừa tạo theo dạng ở trên.

#### `PATCH /showtimes/:id`: sửa suất

Gửi trường nào sửa trường đó, cùng các trường như `POST`. Giờ kết thúc được tính lại theo giờ bắt đầu, phim mới. Ví dụ đổi suất 573 ở trên:
```json
{ "startTime": "2026-12-26T22:15:00+07:00", "basePrice": 95000 }
```
trả `startTime` `2026-12-26T15:15:00.000Z`, `endTime` `2026-12-26T17:22:00.000Z`, `basePrice` 95000.

- Đổi giá chỉ áp cho vé giữ sau đó, vé đã giữ hoặc đã bán giữ giá cũ
- Suất đã có vé (`ticketCount` > 0) mà đổi `roomId`, `startTime`, `movieId` hoặc `format` thì 409 `SHOWTIME_HAS_TICKETS`

#### `POST /showtimes/:id/cancel`: huỷ suất

Không có body. Một lần gọi làm hết:
- Suất chuyển `cancelled`, biến khỏi `GET /showtimes` của khách
- Đơn đã thanh toán: đơn thành `cancelled`, tiền thành `refunded`, khách được trả lại điểm đã dùng và bị trừ điểm đã cộng
- Đơn đang chờ thanh toán: huỷ luôn, ghế được nhả

Trả suất theo dạng ở trên, thêm `cancelledCount` là số đơn bị huỷ theo. Ví dụ thật, huỷ suất 372 có 2 đơn đã trả, 7 vé:
```json
{
  "showtimeId": 372,
  "startTime": "2026-12-21T13:00:00.000Z",
  "endTime": "2026-12-21T15:45:00.000Z",
  "format": "2D",
  "languageVersion": "dubbed",
  "basePrice": 100000,
  "status": "cancelled",
  "movieId": 5,
  "title": "Cuộc Chiến Sao Hỏa",
  "roomId": 2,
  "roomName": "P2",
  "cinemaId": 1,
  "cinemaName": "CinemaX Bách Khoa",
  "ticketCount": 7,
  "cancelledCount": 2
}
```

`ticketCount` vẫn đếm vé cũ để biết suất từng bán bao nhiêu vé. Suất đang chiếu dở vẫn huỷ được, suất đã kết thúc thì không.

#### Lỗi của 3 API thêm, sửa, huỷ

| HTTP | Câu báo (ví dụ thật) | Khi nào |
|---|---|---|
| 400 | `Giờ bắt đầu phải sau thời điểm hiện tại` | `startTime` đã qua |
| 400 | `FORMAT_NOT_SUPPORTED: Phòng P1 chỉ chiếu được tới 2D` | Định dạng cao hơn loại phòng |
| 400 | `BEFORE_RELEASE: Phim khởi chiếu ngày 10/12/2026` | Chiếu trước ngày khởi chiếu |
| 400 | `ROOM_NOT_FOUND: Không có phòng 999`, `MOVIE_NOT_FOUND: Không có phim 999` | Phòng, phim không có |
| 400 | Lỗi từng trường như mục 1 | Body sai dạng, ví dụ `format` không phải `2D`, `3D`, `IMAX` |
| 403 | `Phòng của rạp khác, quản lý rạp này không xếp suất được` | `manager` chọn phòng rạp khác |
| 403 | `Suất của rạp khác, quản lý rạp này không sửa được` | `manager` sửa suất rạp khác |
| 403 | `WRONG_CINEMA: Suất của rạp khác, nhân viên rạp này không huỷ được` | `manager` huỷ suất rạp khác |
| 404 | `Không tìm thấy dữ liệu` (sửa), `SHOWTIME_NOT_FOUND: Không có suất 9999` (huỷ) | Không có suất |
| 409 | `SHOWTIME_OVERLAP: Phòng P1 đã có suất từ 22:00 26/12 đến 00:07 27/12` | Trùng giờ với suất khác cùng phòng (tính cả 15 phút dọn phòng) |
| 409 | `SHOWTIME_HAS_TICKETS: Suất đã bán vé, không đổi được phòng, giờ, phim, định dạng` | Sửa suất đã có vé |
| 409 | `ALREADY_CANCELLED: Suất này đã huỷ trước đó` | Huỷ lần hai |
| 409 | `SHOWTIME_ENDED: Suất đã kết thúc lúc 02:00 21/12` | Huỷ suất đã chiếu xong |

### Rạp: `POST /cinemas`, `PATCH /cinemas/:id`, `DELETE /cinemas/:id`

Chỉ `admin`. Danh sách và chi tiết dùng `GET /cinemas`, `GET /cinemas/:id` (mục 4).

Body `POST` (`PATCH` gửi trường nào sửa trường đó):
```json
{ "name": "CinemaX Hà Đông", "address": "10 Trần Phú, Hà Đông", "city": "Hà Nội", "hotline": "0243868003" }
```

- `hotline` không bắt buộc, 8 đến 15 chữ số. `name` tối đa 100, `address` 255, `city` 50 ký tự
- Trả rạp giống một phần tử của `GET /cinemas`, ví dụ thật `{ "cinemaId": 3, "name": "CinemaX Hà Đông", ... }`
- Rạp mới chưa có gì: thêm phòng bằng `POST /rooms` (gửi `cinemaId`), tạo quản lý bằng `POST /employees` (`role: "manager"`, gửi `cinemaId`)
- **`DELETE`:** chỉ xoá được rạp chưa có phòng và nhân viên, `data` là `null`. Còn thì 409 "Rạp còn 3 phòng và 3 nhân viên, không xoá được"
- **400:** sai dạng ("hotline phải gồm 8 đến 15 chữ số"). **404:** không có rạp

### Thể loại, loại vé, loại ghế

Chỉ `admin`. Danh sách dùng `GET /genres`, `GET /ticket-types`, `GET /seat-types` (mục 3). `POST`, `PATCH` trả bản ghi giống một phần tử của danh sách đó; `DELETE` trả `data` là `null`. `PATCH` gửi trường nào sửa trường đó.

| API | Body `POST` | Luật |
|---|---|---|
| `POST /genres`, `PATCH /genres/:id`, `DELETE /genres/:id` | `{ "name": "Âm nhạc" }` | Tên tối đa 30, không trùng (409 "Trùng dữ liệu: name"). Xoá thể loại đang gắn phim: 409 "Thể loại đang gắn với 12 phim, không xoá được" |
| `POST /ticket-types`, `PATCH /ticket-types/:id`, `DELETE /ticket-types/:id` | `{ "name": "Người cao tuổi", "discount": 20000, "description": "Xuất trình CCCD khi soát vé" }` | `discount` từ 0, trừ vào giá vé; `description` không bắt buộc. Đổi `discount` chỉ áp cho vé bán sau, vé cũ giữ giá lúc mua. Xoá loại đã bán vé: 409 "Loại vé đã có 118 vé bán ra, không xoá được" |
| `POST /seat-types`, `PATCH /seat-types/:id`, `DELETE /seat-types/:id` | `{ "name": "Sweetbox", "surcharge": 30000, "isCouple": true }` | `surcharge` từ 0, cộng vào giá vé. Đổi `surcharge` chỉ áp cho vé bán sau. Loại đã có ghế dùng thì không đổi `isCouple` (409 "Loại ghế đang dùng cho 360 ghế, không đổi được giữa ghế đơn và ghế đôi") và không xoá được (409) |

- **400:** sai dạng. **404:** không có bản ghi

### Phòng và ghế: `GET /manage/rooms`, `POST /rooms`, `PATCH /rooms/:id`, `PATCH /seats/:id`

`manager` chỉ thấy và sửa phòng rạp mình, `admin` mọi rạp.

**Một phòng** (`GET` trả mảng, `POST` và `PATCH /rooms/:id` trả một phòng), ví dụ thật, rút gọn ghế:
```json
{
  "roomId": 7,
  "cinemaId": 1,
  "name": "P4",
  "roomType": "3D",
  "seats": [
    { "seatId": 665, "seatRow": "A", "seatNumber": 1, "seatTypeId": 1, "isActive": true },
    { "seatId": 666, "seatRow": "A", "seatNumber": 2, "seatTypeId": 1, "isActive": true }
  ]
}
```

- `roomType`: định dạng cao nhất phòng chiếu được, `2D` < `3D` < `IMAX`, cùng giá trị với `format` của suất
- `seats` sắp theo hàng rồi số ghế. `seatTypeId` tra tên, phụ thu, ghế đôi ở `GET /seat-types`. `isActive: false` là ghế hỏng, không bán
- **Ghế đôi là một cặp**: ghế số lẻ n và ghế n + 1 cùng hàng (A1 với A2, A3 với A4)

#### `GET /manage/rooms`: phòng kèm sơ đồ ghế

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `cinemaId` | không | Chỉ `admin` dùng để lọc rạp, không gửi là mọi rạp. `manager` gửi cũng bị bỏ qua |

Khác `GET /cinemas/:id`: có sơ đồ ghế, kể cả ghế hỏng. Khác `GET /showtimes/:id/seats`: là sơ đồ của phòng, không có trạng thái đã bán theo suất.

#### `POST /rooms`: tạo phòng, tự sinh ghế

```json
{ "name": "P4", "roomType": "3D", "rows": 3, "columns": 5, "seatTypeId": 1 }
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `cinemaId` | `admin` bắt buộc | `manager` không gửi, luôn tạo ở rạp mình |
| `name` | có | Tối đa 20 ký tự, không trùng tên phòng khác cùng rạp |
| `roomType` | có | `2D`, `3D`, `IMAX` |
| `rows` | có | 1 đến 26 hàng, đặt tên A, B, C... |
| `columns` | có | 1 đến 50 ghế mỗi hàng, đánh số từ 1 |
| `seatTypeId` | có | Một loại ghế **đơn** cho mọi ghế. Ghế VIP, ghế đôi đổi sau bằng `PATCH /seats/:id` |

Ví dụ trên sinh 15 ghế A1 đến C5. Phòng mới xếp suất được ngay bằng `POST /showtimes`.

- **400:** sai dạng, "seatTypeId phải là một loại ghế đơn có sẵn", "Admin phải gửi cinemaId"
- **404:** không có rạp (admin gửi `cinemaId` sai). **409:** "Rạp đã có phòng P4"

#### `PATCH /rooms/:id`: đổi tên, loại phòng

```json
{ "name": "P4 VIP" }
{ "roomType": "IMAX" }
```

- Nâng loại phòng luôn được. Hạ loại mà phòng còn suất sắp chiếu định dạng cao hơn thì 409 "Phòng còn 32 suất sắp chiếu định dạng cao hơn 2D, không hạ loại phòng được"
- Không đổi số hàng, số cột. Sửa từng ghế bằng `PATCH /seats/:id`
- **403:** phòng rạp khác. **404:** không có phòng. **409:** tên trùng

#### `PATCH /seats/:id`: đổi loại ghế, đánh dấu ghế hỏng

```json
{ "seatTypeId": 3 }
{ "isActive": false }
{ "seatTypeId": 1, "isActive": true }
```

`data` là mảng các ghế đã sửa, cùng dạng phần tử của `seats` ở trên: một ghế, hoặc hai ghế nếu là ghế đôi.

- **Ghế đang là ghế đôi, hoặc đổi sang ghế đôi: sửa cả cặp**, kể cả khi đánh dấu hỏng. Ví dụ sửa A1 thì A1 và A2 cùng đổi. Ghế không có ghế cặp (A5 ở hàng chỉ có 5 ghế) thì 400 "Ghế A5 không có ghế cặp A6, không làm ghế đôi được"
- Ghế còn vé (đang giữ hoặc đã bán) của suất chưa chiếu xong thì 409 "Ghế còn 1 vé của suất chưa chiếu xong, sửa sau khi các suất đó kết thúc"
- **400:** "Không có loại ghế 99". **403:** ghế rạp khác. **404:** không có ghế

### Nhân viên: `GET /employees`, `POST /employees`, `PATCH /employees/:id`

`manager` lo tài khoản nhân viên (`staff`) rạp mình. `admin` lo cả quản lý và nhân viên mọi rạp. Không API nào đọc hay sửa tài khoản `admin`.

**Một tài khoản** (cả 3 API trả dạng này, `GET` trả mảng), ví dụ thật:
```json
{
  "employeeId": 8,
  "cinemaId": 1,
  "fullName": "Trần Văn Bình",
  "email": "staff3.bk@cinemax.vn",
  "phone": "0910000009",
  "role": "staff",
  "hiredDate": "2026-12-22T00:00:00.000Z",
  "isActive": true
}
```

- Không bao giờ trả mật khẩu. `hiredDate` là ngày vào làm, lấy 10 ký tự đầu. `phone` có thể `null`
- `isActive: false` là đã nghỉ việc

#### `GET /employees`

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `cinemaId` | không | Chỉ `admin` dùng để lọc rạp. `manager` luôn ra nhân viên rạp mình |

Sắp theo rạp, rồi vai trò (`manager` trước `staff`), rồi mã.

#### `POST /employees`: tạo tài khoản

```json
{ "fullName": "Trần Văn Bình", "email": "staff3.bk@cinemax.vn", "phone": "0910000009", "password": "Moi@1234" }
```

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `fullName` | có | Tối đa 100 ký tự |
| `email` | có | Dùng để đăng nhập ở `POST /auth/staff-login`, không trùng |
| `phone` | không | Đúng 10 chữ số |
| `password` | có | Từ 6 ký tự |
| `hiredDate` | không | `YYYY-MM-DD`, không gửi là hôm nay |
| `role` | không | `manager` hoặc `staff`, mặc định `staff`. Chỉ `admin` tạo được `manager` |
| `cinemaId` | `admin` bắt buộc | `manager` không gửi, luôn tạo ở rạp mình |

- **400:** sai dạng, "Admin phải gửi cinemaId". **403:** quản lý gửi `role: "manager"`, "Quản lý chỉ tạo được tài khoản nhân viên"
- **404:** không có rạp. **409:** "Trùng dữ liệu: email"

#### `PATCH /employees/:id`: sửa, cho nghỉ việc, đặt lại mật khẩu, chuyển rạp, đổi vai trò

```json
{ "isActive": false }
{ "isActive": true }
{ "password": "Doi@5678" }
{ "fullName": "Trần Văn Bình", "phone": "0910000010" }
{ "cinemaId": 2 }
{ "role": "manager" }
```

- Gửi trường nào sửa trường đó: `fullName`, `email`, `phone`, `password`, `hiredDate`, `isActive`, `role`, `cinemaId`
- **Chuyển rạp (`cinemaId`), đổi vai trò (`role`: `manager` hoặc `staff`): chỉ `admin`.** Quản lý gửi giá trị khác hiện tại thì 403 "Chỉ admin đổi được vai trò, rạp của nhân viên"; gửi lại đúng vai trò, rạp đang có (form gửi cả form) thì không sao. Người bị đổi phải đăng nhập lại: token cũ ra 401 "Phiên đăng nhập đã cũ, hãy đăng nhập lại"
- Đơn, vé người đó làm trước khi chuyển vẫn tính cho rạp cũ: rạp của một đơn suy từ suất chiếu, không từ nhân viên
- **`isActive: false` (cho nghỉ việc):** không đăng nhập được nữa, và token người đó đang dùng cũng bị 401 "Nhân viên đã nghỉ việc" ngay từ lần gọi sau. Không có API xoá: vé đã bán, đã in, đã soát vẫn ghi nhân viên nào làm
- **400:** sai dạng, `role: "admin"`. **403:** "Quản lý chỉ sửa được nhân viên rạp mình", "Chỉ admin đổi được vai trò, rạp của nhân viên", admin sửa tài khoản admin. **404:** không có tài khoản, không có rạp. **409:** email trùng

## 12. Báo cáo

`manager` và `admin` (riêng `top-customers` chỉ `admin`), token khác ra 403. Chỉ đọc, không sửa dữ liệu.

**Tham số chung của mọi báo cáo:**

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `from` | có | Từ ngày, giờ Việt Nam, `YYYY-MM-DD` |
| `to` | có | Đến hết ngày này, `YYYY-MM-DD`. Xem một ngày thì `from` = `to` |
| `cinemaId` | không | Chỉ `admin` dùng. Bỏ trống là cộng chung mọi rạp. `manager` gửi cũng bị bỏ qua, luôn ra rạp mình |

**Quy ước chung:**
- Chỉ tính đơn đã thanh toán. Đơn chờ, đơn hết hạn, đơn bị huỷ (kể cả đơn đã hoàn tiền vì rạp huỷ suất) không tính
- Ngày là **ngày chiếu**, không phải ngày đặt: khách đặt hôm 05/12 cho suất 08/12 thì tính vào 08/12
- Tiền là số nguyên VND

### `GET /reports/revenue`: doanh thu theo ngày hoặc tháng

Thêm tham số `groupBy` (bắt buộc): `day` hoặc `month`.

`data` là mảng, **mỗi ngày (hoặc tháng) trong khoảng một dòng, kể cả ngày không bán được gì** (mọi số bằng 0), sắp theo thời gian. Vẽ biểu đồ dùng thẳng được, không phải tự điền ngày trống.

Ví dụ thật `GET /reports/revenue?from=2026-12-06&to=2026-12-08&groupBy=day`, token quản lý Bách Khoa:
```json
[
  { "period": "2026-12-06", "bookingCount": 0, "ticketCount": 0, "ticketRevenue": 0, "productRevenue": 0, "totalRevenue": 0 },
  { "period": "2026-12-07", "bookingCount": 1, "ticketCount": 4, "ticketRevenue": 330000, "productRevenue": 170000, "totalRevenue": 500000 },
  { "period": "2026-12-08", "bookingCount": 5, "ticketCount": 14, "ticketRevenue": 1290000, "productRevenue": 455000, "totalRevenue": 1745000 }
]
```

| Trường | Ý nghĩa |
|---|---|
| `period` | `YYYY-MM-DD` khi `groupBy=day`, `YYYY-MM` khi `groupBy=month` |
| `bookingCount` | Số đơn đã thanh toán |
| `ticketCount` | Số vé của các đơn đó |
| `ticketRevenue` | Tiền thực thu từ vé |
| `productRevenue` | Tiền thực thu từ đồ ăn |
| `totalRevenue` | Tổng khách đã trả = `ticketRevenue` + `productRevenue` |

- Tiền vé, tiền đồ ăn đều **đã trừ** mã giảm giá và điểm. Mã, điểm giảm trên cả đơn nên được chia cho vé và đồ ăn theo tỉ lệ giá gốc. Ví dụ đơn vé 110.000 + đồ ăn 140.000, giảm 50.000, khách trả 200.000 (80%): vé 88.000, đồ ăn 112.000
- `groupBy=month`: tháng đầu và tháng cuối chỉ tính những ngày nằm trong `from`, `to`. Ví dụ `from=2026-12-15&to=2027-02-10` ra 3 dòng `2026-12` (chỉ từ 15/12), `2027-01`, `2027-02` (chỉ tới 10/02)
- `from` sau `to` thì `data` là `[]`
- **400:** thiếu `from`, `to` hoặc `groupBy`, sai dạng, `groupBy` không phải `day`, `month`

### `GET /reports/top-products`: đồ ăn bán chạy

Chỉ có tham số chung. `data` là mảng món đã bán được trong khoảng, sắp theo số lượng giảm dần (bằng nhau thì theo tiền). Món không bán được lượt nào thì không có trong mảng.

Ví dụ thật `GET /reports/top-products?from=2026-12-01&to=2026-12-31`, token quản lý Bách Khoa (rút gọn):
```json
[
  { "productId": 4, "name": "Nước suối", "category": "drink", "quantity": 17, "amount": 340000 },
  { "productId": 3, "name": "Coca-Cola", "category": "drink", "quantity": 8, "amount": 240000 },
  { "productId": 5, "name": "Combo 1 bắp 1 nước", "category": "combo", "quantity": 7, "amount": 455000 }
]
```

- `quantity`: tổng số phần đã bán
- `amount`: tiền theo giá lúc bán, **chưa trừ** mã giảm giá và điểm. Vì vậy tổng `amount` có thể lớn hơn `productRevenue` của `/reports/revenue` cùng khoảng
- **400:** thiếu `from`, `to`, sai dạng

### `GET /reports/occupancy`: tỉ lệ lấp ghế từng suất

Chỉ có tham số chung. `data` là mảng **mọi suất chưa huỷ** có giờ bắt đầu trong khoảng, kể cả suất chưa bán được vé nào và suất chưa chiếu, sắp theo giờ bắt đầu rồi theo phòng.

Ví dụ thật `GET /reports/occupancy?from=2026-12-08&to=2026-12-08`, token quản lý Bách Khoa (13 suất, rút gọn):
```json
[
  {
    "showtimeId": 27,
    "startTime": "2026-12-08T02:30:00.000Z",
    "movieId": 3,
    "title": "Bóng Ma Nhà Số 7",
    "cinemaId": 1,
    "cinemaName": "CinemaX Bách Khoa",
    "roomName": "P1",
    "seatCount": 96,
    "soldCount": 6,
    "checkedInCount": 4,
    "occupancyRate": 6.3
  },
  { "showtimeId": 35, "roomName": "P3", "seatCount": 140, "soldCount": 0, "checkedInCount": 0, "occupancyRate": 0, "...": "..." }
]
```

| Trường | Ý nghĩa |
|---|---|
| `seatCount` | Số ghế của phòng, tính cả ghế đang hỏng |
| `soldCount` | Số vé đã thanh toán |
| `checkedInCount` | Số vé đã soát vào cửa |
| `occupancyRate` | `soldCount / seatCount × 100`, phần trăm, làm tròn 1 chữ số |

- **400:** thiếu `from`, `to`, sai dạng

### `GET /reports/top-movies`: phim doanh thu cao nhất

Thêm tham số `limit` (không bắt buộc, từ 1): số phim lấy. Bỏ trống là lấy mọi phim có bán vé.

`data` là mảng phim **có bán vé** trong khoảng, sắp theo doanh thu giảm dần (bằng nhau thì theo số vé). Phim không bán được vé nào thì không có trong mảng.

Ví dụ thật `GET /reports/top-movies?from=2026-12-01&to=2026-12-31&limit=3`, token quản lý Bách Khoa:
```json
[
  { "movieId": 5, "title": "Cuộc Chiến Sao Hỏa", "ticketCount": 24, "revenue": 3040000 },
  { "movieId": 1, "title": "Biệt Đội Bầu Trời", "ticketCount": 21, "revenue": 2730000 },
  { "movieId": 4, "title": "Thám Tử Mèo Mun", "ticketCount": 12, "revenue": 1065000 }
]
```

- `revenue`: tiền thực thu từ vé của phim, đã trừ giảm giá (cách chia như `ticketRevenue` của `/reports/revenue`)
- **400:** thiếu `from`, `to`, sai dạng, `limit` nhỏ hơn 1 hoặc không phải số

### `GET /reports/revenue-by-ticket-type`: tiền vé theo loại vé và định dạng

Chỉ có tham số chung. `data` là mảng, **mỗi cặp (loại vé, định dạng) có bán vé một dòng**, sắp theo loại vé rồi định dạng. Muốn xem riêng theo loại vé hoặc riêng theo định dạng thì cộng các dòng lại.

Ví dụ thật `GET /reports/revenue-by-ticket-type?from=2026-12-01&to=2026-12-31`, token quản lý Cầu Giấy:
```json
[
  { "ticketTypeId": 1, "ticketTypeName": "Người lớn", "format": "2D", "ticketCount": 35, "revenue": 3453885 },
  { "ticketTypeId": 1, "ticketTypeName": "Người lớn", "format": "3D", "ticketCount": 7, "revenue": 805000 },
  { "ticketTypeId": 1, "ticketTypeName": "Người lớn", "format": "IMAX", "ticketCount": 20, "revenue": 3163881 },
  { "ticketTypeId": 2, "ticketTypeName": "HSSV", "format": "2D", "ticketCount": 4, "revenue": 348554 },
  { "ticketTypeId": 2, "ticketTypeName": "HSSV", "format": "IMAX", "ticketCount": 3, "revenue": 426119 },
  { "ticketTypeId": 3, "ticketTypeName": "Trẻ em", "format": "2D", "ticketCount": 4, "revenue": 350000 },
  { "ticketTypeId": 3, "ticketTypeName": "Trẻ em", "format": "IMAX", "ticketCount": 2, "revenue": 285000 }
]
```

- `revenue`: tiền thực thu, đã trừ giảm giá. Cặp nào không có vé (ví dụ trên: HSSV 3D) thì không có dòng
- Cộng mọi dòng ra đúng `ticketRevenue`, `ticketCount` của `/reports/revenue` cùng khoảng (ví dụ trên: 8.832.439, 75 vé). Mỗi dòng làm tròn riêng nên đôi khi tổng lệch 1–2 đồng
- **400:** thiếu `from`, `to`, sai dạng

### `GET /reports/no-show`: tỉ lệ mua vé mà không đến, theo phim

Chỉ có tham số chung. Chỉ tính **suất đã đóng cửa soát vé** (30 phút sau giờ chiếu): suất chưa tới giờ thì khách chưa thể vào nên không tính. `data` là mảng phim có bán vé ở các suất đó, sắp theo tỉ lệ không đến giảm dần.

Ví dụ thật `GET /reports/no-show?from=2026-12-01&to=2026-12-31`, token quản lý Bách Khoa, gọi lúc 19:35 ngày 21/12 (rút gọn):
```json
[
  { "movieId": 5, "title": "Cuộc Chiến Sao Hỏa", "ticketCount": 18, "noShowCount": 9, "noShowRate": 50 },
  { "movieId": 1, "title": "Biệt Đội Bầu Trời", "ticketCount": 14, "noShowCount": 4, "noShowRate": 28.6 },
  { "movieId": 4, "title": "Thám Tử Mèo Mun", "ticketCount": 8, "noShowCount": 0, "noShowRate": 0 }
]
```

| Trường | Ý nghĩa |
|---|---|
| `ticketCount` | Số vé đã thanh toán của các suất đã đóng cửa soát vé |
| `noShowCount` | Số vé trong đó chưa được soát vào cửa |
| `noShowRate` | `noShowCount / ticketCount × 100`, phần trăm, làm tròn 1 chữ số |

- **400:** thiếu `from`, `to`, sai dạng

### `GET /reports/peak-hours`: số vé theo thứ trong tuần và giờ chiếu

Chỉ có tham số chung. `data` là mảng, **mỗi ô (thứ, giờ) có vé một dòng**, sắp theo thứ rồi theo giờ. Ô không có vé thì không có dòng, web tự hiện 0. Các tuần khác nhau dồn chung vào cùng ô: mọi suất thứ Ba 9 giờ trong khoảng cộng vào một dòng.

Ví dụ thật `GET /reports/peak-hours?from=2026-12-08&to=2026-12-08` (thứ Ba), token quản lý Bách Khoa:
```json
[
  { "dayOfWeek": 2, "hour": 9, "ticketCount": 8 },
  { "dayOfWeek": 2, "hour": 13, "ticketCount": 4 },
  { "dayOfWeek": 2, "hour": 23, "ticketCount": 2 }
]
```

- `dayOfWeek`: 1 = thứ Hai, 2 = thứ Ba, …, 7 = Chủ nhật (theo giờ Việt Nam)
- `hour`: 0–23, giờ bắt đầu suất bỏ phút: suất 09:30 tính vào `9`
- `ticketCount`: số vé đã thanh toán. Cộng mọi dòng ra đúng `ticketCount` của `/reports/revenue` cùng khoảng
- **400:** thiếu `from`, `to`, sai dạng

### `GET /reports/top-customers`: khách chi tiêu cao hơn mức trung bình

**Chỉ `admin`**, `manager` ra 403 (báo cáo có tên, số điện thoại khách). Chỉ có tham số chung, `cinemaId` lọc theo rạp của suất.

Tính tổng tiền đã trả của từng khách trong khoảng, lấy trung bình trên những khách có mua, trả những khách **cao hơn** trung bình, sắp theo tổng tiền giảm dần. Đơn bán ở quầy không nhập số điện thoại khách thì không tính.

Ví dụ thật `GET /reports/top-customers?from=2026-12-01&to=2026-12-31`:
```json
[
  { "customerId": 3, "fullName": "Lê Minh Châu", "phone": "0912000003", "bookingCount": 13, "totalSpent": 4512000, "averageSpent": 3353400 },
  { "customerId": 2, "fullName": "Trần Thị Bình", "phone": "0912000002", "bookingCount": 11, "totalSpent": 4085000, "averageSpent": 3353400 },
  { "customerId": 4, "fullName": "Phạm Quốc Dũng", "phone": "0912000004", "bookingCount": 9, "totalSpent": 3735000, "averageSpent": 3353400 }
]
```

- `bookingCount`: số đơn đã thanh toán của khách. `totalSpent`: tổng khách đã trả (vé + đồ ăn, đã trừ giảm giá)
- `averageSpent`: mức trung bình, dòng nào cũng như nhau, để hiện "trung bình …"
- **400:** thiếu `from`, `to`, sai dạng. **403:** không phải `admin`
