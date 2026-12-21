# Dữ liệu lớn và hiệu năng

Phần Bước 5 của đồ án: sinh dữ liệu lớn, đo các câu truy vấn bằng `EXPLAIN ANALYZE`, thêm index, đo lại. Phân quyền trong CSDL ở [DB_DESIGN.md](DB_DESIGN.md) mục 9.

## 1. Dữ liệu lớn

Script [backend/sql/big-data.sql](../backend/sql/big-data.sql) thêm 2 năm lịch chiếu nằm trước dữ liệu mẫu. Chạy sau seed, chạy một lần:

```
cd backend
npm run prisma:seed
npm run db:big-data          # khoảng 40 giây
```

Muốn về dữ liệu nhỏ: `npm run prisma:migrate-reset` rồi `npm run prisma:seed`.

| Bảng | Số dòng |
|---|---|
| `customer` | 20.005 |
| `movie` | 30 |
| `showtime` | 19.552 (07/12/2024 đến 28/12/2026) |
| `booking` | 366.427 (333.116 đã trả, 33.311 giữ ghế rồi bỏ) |
| `ticket` | 629.387 |
| `booking_product` | 133.478 |
| `payment` | 333.119 |

Cả CSDL khoảng 320 MB. Số trên là lần chạy 21/12. Lịch được tính lùi từ ngày chạy nên mỗi ngày số dòng lệch đi một chút (lần chạy 22/12 có 626.378 vé đã trả).

**Cách sinh** (một transaction, `setseed` để chạy lại ra cùng số liệu):
- 20.000 khách, 24 phim cũ (cứ 31 ngày khởi chiếu một phim).
- Mỗi phòng 4 suất một ngày, phòng IMAX thêm suất 23:15. Mỗi suất chọn ngẫu nhiên một phim khởi chiếu trong 124 ngày trước đó. Giá gốc theo đúng cách của seed. 1% suất bị huỷ.
- Mỗi suất bán ngẫu nhiên 0–90% số ghế (trung bình 28,5%), cuối tuần và buổi tối đông hơn. Ghế xáo ngẫu nhiên rồi cắt thành nhóm 1–4 ghế, mỗi nhóm là một đơn.
- 70% đơn online, 30% bán ở quầy. Vé: 80% người lớn, 12% HSSV, 8% trẻ em. 40% đơn mua đồ ăn. 82% vé đã soát.
- Thêm một phần mười số đơn là đơn giữ ghế rồi bỏ (đã huỷ, không còn vé).
- Lịch và vé nằm trong quá khứ nên tắt đúng 2 trigger `trg_showtime_before_write`, `trg_ticket_before_insert` theo tên rồi bật lại ở cuối.

**Đã kiểm sau khi sinh:** tổng tiền mọi đơn bằng tiền vé + đồ ăn; mỗi đơn đã trả có đúng một thanh toán bằng tổng tiền; không suất nào trùng giờ trong cùng phòng; không suất nào chiếu trước ngày khởi chiếu; giá vé đúng công thức; điểm của khách bằng tổng điểm được cộng; 2 trigger đã bật lại. Mọi file thử trong `backend/sql/tests/` vẫn đúng trên dữ liệu lớn.

## 2. Cách đo

[backend/sql/perf/explain-queries.sql](../backend/sql/perf/explain-queries.sql) có 12 câu, đúng câu SQL mà backend gửi xuống, tham số viết thẳng:

| Câu | Là gì | Phạm vi |
|---|---|---|
| Q1 | `GET /reports/revenue` | Rạp 1, tháng 11/2026, theo ngày |
| Q2 | `GET /reports/revenue` | Cả hai rạp, cả năm 2025, theo tháng |
| Q3–Q8 | `top-products`, `occupancy`, `top-movies`, `revenue-by-ticket-type`, `no-show`, `peak-hours` | Rạp 1, tháng 11/2026 |
| Q9 | `top-customers` | Cả hai rạp, tháng 11/2026 |
| Q10 | `GET /showtimes` (lịch chiếu công khai) | Một ngày |
| Q11 | `GET /showtimes/:id/seats` (sơ đồ ghế) | Một suất |
| Q12 | Câu chọn đơn chờ quá hạn trong `sp_expire_pending_bookings` (job chạy mỗi phút) | |

Mỗi câu chạy `EXPLAIN (ANALYZE, BUFFERS)` 6 lần, bỏ lần đầu (cache còn lạnh), lấy trung vị của 5 lần sau. Máy đo: laptop Windows, PostgreSQL 18, cấu hình mặc định.

## 3. Kết quả trước và sau index

| Câu | Trước (ms) | Sau (ms) | Khối đọc trước | Khối đọc sau |
|---|---|---|---|---|
| Q1 revenue, 1 rạp, 1 tháng | 83,7 | 79,3 | 121.789 | 121.622 |
| Q2 revenue, 2 rạp, 1 năm | 1.217,7 | 1.208,0 | 2.031.433 | 2.031.433 |
| Q3 top-products | 37,7 | 36,3 | 22.318 | 22.318 |
| Q4 occupancy | 39,1 | 38,1 | 125.023 | 125.023 |
| Q5 top-movies | 70,6 | 71,8 | 121.770 | 121.770 |
| Q6 revenue-by-ticket-type | 69,4 | 70,3 | 121.766 | 121.704 |
| Q7 no-show | 69,0 | 73,5 | 302.476 | 302.476 |
| Q8 peak-hours | 42,3 | 42,1 | 26.720 | 26.720 |
| Q9 top-customers | 41,2 | 39,0 | 5.150 | 5.150 |
| Q10 lịch chiếu công khai | 0,38 | 0,32 | 29 | 29 |
| Q11 sơ đồ ghế | 0,49 | 0,47 | 114 | 114 |
| **Q12 job dọn đơn** | **20,69** | **0,04** | **4.169** | **1** |

Chênh lệch vài ms ở các câu khác là sai số giữa các lần đo, không phải do index. Bảng này đo ngày 21/12, lúc view `v_ticket_revenue` còn dùng subquery (mục 6).

Đo cả lệnh `CALL sp_expire_pending_bookings(NULL)` thật, có 5 đơn chờ quá hạn (trong transaction rồi `ROLLBACK`): **trước 14–21 ms mỗi lần, sau 0,1–0,6 ms mỗi lần.** Job chạy mỗi phút nên đây là chỗ đáng tối ưu nhất.

## 4. Index đã thêm

Migration `20261221141029_add_pending_booking_index`:

```sql
DROP INDEX "booking_created_at_idx";
CREATE INDEX "booking_pending_created_at_idx" ON "booking" ("created_at") WHERE status = 'pending';
```

**Vì sao:** job tìm `status = 'pending' AND created_at < now() - 10 phút`.
- Index thường trên `created_at` không giúp được: gần như mọi đơn (366 nghìn) đều tạo trước mốc đó, nên planner quét cả bảng (Seq Scan, đọc 4.169 khối). Ép dùng index thường còn chậm hơn (37 ms).
- Index một phần chỉ chứa đơn `pending`, lúc nào cũng chỉ vài đơn, nên tìm gần như tức thì (đọc 1 khối). Index nhỏ nên ghi đơn mới cũng rẻ hơn.
- Index thường `booking(created_at)` không còn câu nào dùng ("Vé của tôi" lọc theo `customer_id` rồi mới sắp xếp), nên bỏ.

Index một phần viết bằng SQL tay trong migration vì `schema.prisma` không biểu diễn được `WHERE`. Prisma 6 không đòi xoá nó ở các lần `migrate dev` sau.

## 5. Đã thử nhưng không thêm

**`showtime(start_time)`:** báo cáo nào cũng lọc theo giờ chiếu nên nghĩ là cần. Thêm thử thì planner có dùng, nhưng thời gian không đổi (Q1 83,7 → 79,8 ms, Q2 1.218 → 1.189 ms). Bảng `showtime` chỉ 19 nghìn dòng và đã có index `(room_id, start_time)` dùng được. Chỗ tốn thời gian là các bảng lớn phía sau, nên không thêm.

**Các báo cáo 1 rạp, 1 tháng (Q1, Q3, Q5–Q9) đều quét cả bảng `booking`** (Parallel Seq Scan) thay vì đi qua index `booking(showtime_id)` có sẵn. Lý do là chi phí đọc ngẫu nhiên: PostgreSQL mặc định `random_page_cost = 4` (tính cho ổ HDD). Thử `SET random_page_cost = 1.1` (hợp với SSD) thì planner chọn index:

| Câu | Mặc định (ms) | `random_page_cost = 1.1` (ms) |
|---|---|---|
| Q1 revenue | 83,7 | 61,9 |
| Q3 top-products | 37,7 | 11,5 |
| Q9 top-customers | 41,2 | 21,3 |
| Q2 revenue cả năm | 1.217,7 | 1.367,9 (chậm hơn, vì đọc gần nửa bảng thì quét cả bảng vẫn rẻ hơn) |

Đây là cấu hình của server, tuỳ máy chạy nên không đặt trong migration.

## 6. Bỏ subquery trong `v_ticket_revenue`

Sau khi có index, Q2 (doanh thu cả năm) vẫn mất 1,2 giây. `EXPLAIN` cho thấy 2 subquery của view chạy lại **cho từng vé**: mỗi vé lại đi cộng giá các vé và tiền đồ ăn của cả đơn chứa nó. Cả năm 2025 có 315.014 vé, nên mỗi subquery chạy 315.014 lần và đọc 2 triệu khối.

Tổng gốc của đơn đã nằm sẵn trên dòng `booking`. `fn_quote_booking` tính `total_amount = tổng gốc − discount_amount − points_used × 1000` và `sp_pay_booking` ghi đúng 3 số đó vào đơn, nên cộng ngược lại là ra tổng gốc. Sửa thẳng migration `20261207073101_add_ticket_revenue_view`, chỉ đổi mẫu số:

```sql
-- trước
t.price * b.total_amount::numeric / NULLIF(
  (SELECT sum(t2.price) FROM ticket t2 WHERE t2.booking_id = b.booking_id)
  + (SELECT COALESCE(sum(bp.quantity * bp.unit_price), 0) FROM booking_product bp WHERE bp.booking_id = b.booking_id),
  0
)
-- sau
t.price * b.total_amount::numeric / NULLIF(b.total_amount + b.discount_amount + b.points_used * 1000, 0)
```

Ví dụ đơn D4LSNMGN của seed: 2 vé 150.000 + 155.000, đồ ăn 225.000, voucher giảm 50.000, khách trả 480.000. Cách trước cộng lại 305.000 + 225.000 = 530.000 cho từng vé. Cách sau lấy 480.000 + 50.000 + 0 = 530.000 từ dòng đơn. Doanh thu vé ra 135.849,06 và 140.377,36 ở cả hai cách.

**Đã kiểm:** so với công thức cũ trên dữ liệu lớn thì lệch 0 ở cả 626.378 vé. File thử `v_ticket_revenue.sql` có đơn dùng cả voucher lẫn điểm, 5/5 đúng. Mọi file thử khác vẫn đúng.

Đo trên cùng một bộ dữ liệu lớn (22/12), chỉ khác công thức của view:

| Câu | View cũ (ms) | View mới (ms) | Khối đọc |
|---|---|---|---|
| Q1 revenue, 1 rạp, 1 tháng | 81,3 | 55,1 | 118.448 → 33.730 |
| Q2 revenue, 2 rạp, 1 năm | 1.185,9 | 708,2 | 2.032.357 → 11.696 |
| Q5 top-movies | 69,4 | 42,1 | 120.397 → 33.747 |
| Q6 revenue-by-ticket-type | 71,2 | 43,8 | 120.275 → 33.760 |
| Q8 peak-hours | 40,8 | 42,1 | 26.342 → 26.342 |

Q8 không đổi vì câu này chỉ đếm vé, không dùng cột `revenue`, nên planner bỏ hẳn 2 subquery ngay từ trước.

## 7. Tốc độ API trên dữ liệu lớn

Gọi thật qua HTTP (gồm cả thời gian của NestJS):

| API | Thời gian |
|---|---|
| `GET /showtimes?date=` | 13 ms |
| `GET /me/bookings` | 4 ms |
| `POST /bookings`, `POST /bookings/:id/pay` | 32 ms, 29 ms |
| Báo cáo 1 rạp, 1 tháng | 35–157 ms |
| `GET /reports/revenue` cả hai rạp, 1 năm / 2 năm | 0,7 giây / 1,6 giây (trước khi sửa view ở mục 6: 1,2 giây / 2,6 giây) |

Doanh thu mỗi tháng của hai rạp khoảng 3,7–4,1 tỉ đồng, vượt giới hạn của `int` (2,1 tỉ). Vì vậy các báo cáo ép tổng tiền `::bigint` chứ không `::int`.

## 8. Các nút quét chính trong kế hoạch thực thi

Trích từ `EXPLAIN (ANALYZE, BUFFERS)` của các lần đo trên. "×n" là số lần nút đó chạy (`loops`).

| Câu | Trường hợp | Nút quét chính | ms | Khối đọc |
|---|---|---|---|---|
| Q12 job dọn đơn | Index thường `created_at` (planner tự chọn) | `Seq Scan on booking` ×1 | 20,69 | 4.169 |
| Q12 job dọn đơn | Index thường `created_at` (ép `enable_seqscan = off`) | `Bitmap Index Scan using booking_created_at_idx` ×1 | 37,63 | 5.549 |
| Q12 job dọn đơn | Index một phần | `Index Scan using booking_pending_created_at_idx` ×1 | 0,04 | 1 |
| Q2 revenue 1 năm | View cũ, có subquery | `Seq Scan on ticket`, `booking`; `Index Scan on ticket using ticket_booking_id_idx` ×315.014; `Index Scan on booking_product using booking_product_pkey` ×315.014 | 1.185,9 | 2.032.357 |
| Q2 revenue 1 năm | View mới (mục 6) | `Seq Scan on ticket`, `booking`, `showtime`, `room`, mỗi bảng một lần | 708,2 | 11.696 |
| Q3 top-products | `random_page_cost = 4` (mặc định) | `Seq Scan on booking` | 37,7 | 22.318 |
| Q3 top-products | `random_page_cost = 1.1` | `Index Scan on booking using booking_showtime_id_idx` ×390 | 11,5 | 27.092 |
