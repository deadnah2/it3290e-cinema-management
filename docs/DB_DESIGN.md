# Cinema Management System: Thiết kế CSDL

Hệ quản trị: **PostgreSQL**. Sơ đồ đầy đủ (bảng, cột, khóa, CHECK) nằm trong [schema.dbml](schema.dbml).

Sơ đồ dạng hình: [schema.png](schema.png), bản vector [schema.svg](schema.svg).

## 1. Phạm vi

- Quản lý một **chuỗi nhiều rạp**. Mỗi rạp có nhiều phòng, mỗi phòng có sơ đồ ghế cố định.
- Có 4 vai trò:
  - **Khách hàng**: đặt vé và đồ ăn online, tích điểm, dùng điểm và voucher.
  - **Nhân viên (staff)**: bán vé và đồ ăn tại quầy, in vé, soát vé ở cửa phòng chiếu. Khách là thành viên thì đọc số điện thoại để được tích điểm (đơn tại quầy không dùng điểm). Khách vãng lai thì không cần tài khoản.
  - **Quản lý rạp (manager)**: quản lý phòng, suất chiếu, nhân viên và xem báo cáo của rạp mình.
  - **Quản trị chuỗi (admin)**: quản lý những thứ dùng chung cả chuỗi (phim, thể loại, voucher, đồ ăn, loại vé, loại ghế, danh sách rạp). Không thuộc rạp nào.
- Luồng chính: chọn phim → chọn suất → chọn ghế và loại vé → thêm đồ ăn → nhập voucher, dùng điểm (nếu có) → thanh toán → lấy vé hoặc dùng QR → soát vé → vào phòng.
- Không làm:
  - Phần nhân sự (ca làm, lương).
  - Bán đồ ăn lẻ không kèm vé.
  - Khách tự huỷ đơn đã thanh toán. Đơn đã thanh toán chỉ bị huỷ khi rạp huỷ suất chiếu.

## 2. Các bảng (17 bảng, chia 5 nhóm)

| Nhóm | Bảng | Ghi chú |
|---|---|---|
| Phim, suất chiếu | `genre`, `movie_genre`, `movie`, `showtime` | Phim và thể loại là quan hệ nhiều-nhiều. Suất chiếu có định dạng (2D/3D/IMAX), bản phụ đề hay lồng tiếng, giá gốc, trạng thái (đang mở, đã huỷ) |
| Rạp | `cinema`, `room`, `seat_type`, `seat` | Ghế thuộc phòng. Loại ghế quyết định phụ thu và có phải ghế đôi không |
| Người dùng | `employee`, `customer` | Nhân viên có `role` = admin, manager hoặc staff. Admin không thuộc rạp, người khác thuộc đúng một rạp |
| Giao dịch | `voucher`, `booking`, `ticket_type`, `ticket`, `payment` | Một booking là một đơn, gồm nhiều vé và nhiều món |
| Đồ ăn | `product`, `booking_product` | Món ăn và số lượng trong từng đơn |

**Quan hệ chính:**
- cinema 1 – N room 1 – N seat
- movie 1 – N showtime N – 1 room
- booking N – 1 showtime
- booking 1 – N ticket. Mỗi ticket ứng với một ghế và một loại vé
- booking 1 – N payment. Cho phép thanh toán lỗi rồi làm lại, nhưng chỉ một lần thành công
- booking N – N product, qua bảng `booking_product`
- booking N – 1 voucher. Tối đa một voucher mỗi đơn
- ticket N – 1 employee, hai lần: người in vé và người soát vé

**Kiểu enum** (11 kiểu): `age_rating`, `screen_format`, `language_version`, `showtime_status`, `gender`, `employee_role`, `discount_type`, `booking_status`, `payment_method`, `payment_status`, `product_category`.

**Thời gian:** mọi mốc thời gian là `timestamptz`. Ứng dụng kết nối ở phiên UTC. Báo cáo và logic theo giờ Việt Nam (khung giờ vào cửa, ngày khởi chiếu, báo cáo theo ngày, tháng, khung giờ) dùng `AT TIME ZONE 'Asia/Ho_Chi_Minh'`.

## 3. Giá vé, voucher, điểm

```
ticket.price = showtime.base_price + seat_type.surcharge - ticket_type.discount   (không dưới 0)
```

- **`showtime.base_price`**: giá người lớn, ghế thường của suất đó. Quản lý đặt giá này theo ngày trong tuần, khung giờ và định dạng.
- **`seat_type.surcharge`**: phụ thu ghế, ví dụ VIP +5.000đ, Couple +25.000đ.
- **`ticket_type.discount`**: giảm theo đối tượng, ví dụ HSSV, trẻ em. Nhân viên kiểm tra thẻ khi soát vé.
- Giá được tính khi đặt rồi **chốt vào `ticket.price`**, nên quản lý đổi giá sau này không làm sai doanh thu cũ.

Khi thanh toán:
```
total_amount = tiền vé + tiền đồ ăn - discount_amount (voucher) - points_used * 1000
points_earned = floor(total_amount * 5 / 100 / 1000)
```
- Trừ voucher trước, trừ điểm sau. Tiền trừ bằng điểm không được vượt số tiền còn lại sau voucher.
- Voucher: còn hạn, đơn đủ giá trị tối thiểu, chưa hết lượt. Lượt dùng chỉ đếm các đơn đã thanh toán.
- Đơn tại quầy chỉ tích điểm, không dùng điểm (ở quầy không xác minh được chủ tài khoản).
- Đơn có tổng bằng 0 (voucher 100% hoặc đủ điểm) chuyển thẳng sang đã thanh toán, không cần dòng payment.

## 4. Lấy vé và soát vé

Mỗi đơn có `booking_code`, dùng để lấy vé. Mỗi vé có `ticket_code`, dùng để vào cửa. Cả hai là chuỗi ngẫu nhiên, không dùng ID tăng dần, để người khác không đoán được.

| Tình huống | Cách lưu |
|---|---|
| Đặt online, đến rạp lấy vé ở **máy tự động** (nhập hoặc quét `booking_code`) | In các vé của đơn: `printed_at` = thời điểm in, `printed_by` = NULL |
| Đặt online, lấy vé ở **quầy** | Như trên, nhưng `printed_by` = nhân viên quầy |
| **Mua tại quầy** | Bán xong in luôn: `printed_by` = nhân viên bán |
| Đặt online, **không in**, đưa QR trên điện thoại ở cửa | Không có gì thay đổi ở bước in |
| **Soát vé ở cửa phòng chiếu** | Quét `ticket_code` (trên vé giấy hoặc QR điện tử): ghi `checked_in_at` và `checked_in_by` |

- **Vé giấy và QR điện tử dùng chung `ticket_code`.** In vé rồi thì QR trên điện thoại vẫn dùng được, phòng khi khách làm mất vé giấy. Quy tắc "mỗi vé chỉ vào cửa một lần" đã chặn việc một vé dùng hai lần.
- **Khung giờ vào cửa:** từ 30 phút trước giờ chiếu đến 30 phút sau giờ chiếu. Quá giờ thì tính là bỏ suất.
- Suất đã bị rạp huỷ thì không soát vé được.

## 5. Quy tắc nghiệp vụ và cách đảm bảo

| Quy tắc | Cách làm |
|---|---|
| Một ghế chỉ bán **một lần** trong một suất | `UNIQUE(showtime_id, seat_id)` trên `ticket` |
| Vé phải cùng suất với đơn của nó | Khóa ngoại kép `ticket(booking_id, showtime_id)` → `booking(booking_id, showtime_id)` |
| Ghế được bán phải thuộc phòng của suất và không bị hỏng. Suất chưa huỷ và chưa bắt đầu | `trg_ticket_before_insert` |
| Ghế đôi phải mua cả cặp (ghế có `is_couple`, số lẻ n đi cặp với n+1) | Kiểm tra khi tạo đơn |
| Hai suất cùng phòng không chồng giờ (có 15 phút dọn phòng). Tự tính `end_time`. Hai người cùng thêm suất vào một phòng thì người sau phải chờ | `trg_showtime_before_write` (khóa dòng phòng trước khi kiểm tra) |
| Suất chiếu không trước ngày khởi chiếu của phim (theo giờ Việt Nam) | `trg_showtime_before_write` |
| Định dạng suất không vượt khả năng phòng (2D < 3D < IMAX) | `trg_showtime_before_write` |
| Suất đã bán vé thì không đổi phòng, giờ, phim, định dạng | `trg_showtime_before_write` |
| Thêm suất hoặc dời giờ thì giờ bắt đầu phải sau thời điểm hiện tại | Kiểm tra khi thêm, sửa suất |
| Sửa thời lượng hoặc ngày khởi chiếu của phim đã có suất: giờ kết thúc các suất được tính lại; đè suất sau trong cùng phòng, hoặc có suất chiếu trước ngày khởi chiếu mới, thì không cho sửa | `trg_movie_after_update` (cho từng suất của phim chạy lại `trg_showtime_before_write`) |
| Phim đã có suất thì không xoá | Kiểm tra khi xoá phim, khoá ngoại `showtime.movie_id` |
| Thể loại, loại vé, loại ghế, rạp, voucher đã được dùng thì không xoá, chỉ xoá thứ tạo nhầm. Thứ đã dùng muốn bỏ thì ẩn đi: đồ ăn ngừng bán (`is_active`), voucher sửa `end_date`, nhân viên cho nghỉ việc | Kiểm tra khi xoá, khoá ngoại `RESTRICT` (không `CASCADE`, để giữ lịch sử bán hàng) |
| Loại ghế đã có ghế dùng thì không đổi giữa ghế đơn và ghế đôi. Đổi loại ghế, đánh dấu ghế hỏng: ghế đôi sửa cả cặp; ghế còn vé của suất chưa chiếu xong thì chưa sửa | Kiểm tra khi sửa loại ghế, sửa ghế |
| Không hạ loại phòng khi phòng còn suất sắp chiếu định dạng cao hơn | Kiểm tra khi sửa phòng |
| Admin không thuộc rạp nào, manager và staff thuộc đúng một rạp | `employee_admin_cinema_chk` |
| Nhân viên chỉ bán, in, soát vé ở rạp mình. Nhân viên đã nghỉ không đăng nhập được; nghỉ việc, đổi vai trò, chuyển rạp thì token đang dùng hết dùng | Kiểm tra khi bán và in, `fn_check_in`, kiểm tra `is_active` khi đăng nhập, guard so `is_active`, `role`, `cinema_id` với token ở mỗi request |
| Đơn online phải có khách, đơn tại quầy phải có nhân viên | `booking_owner_chk` |
| Chỉ đơn có khách mới được dùng hoặc tích điểm. Đơn tại quầy không dùng điểm | `booking_points_need_customer_chk`, `booking_earn_need_customer_chk`, `booking_counter_no_points_chk` |
| Có tiền giảm thì phải có voucher | `booking_discount_need_voucher_chk` |
| Voucher còn hạn, đơn đủ giá trị tối thiểu, chưa hết lượt (chỉ đếm đơn đã thanh toán) | `fn_quote_booking`, `sp_pay_booking` (khóa dòng voucher khi thanh toán) |
| Điểm dùng không vượt số dư và không vượt số tiền còn lại sau voucher. Số dư không bao giờ âm | `sp_pay_booking` (khóa dòng khách hàng), `CHECK (loyalty_points >= 0)` |
| Tích điểm 5% số tiền thật trả, gồm cả vé và đồ ăn | `sp_pay_booking` |
| Đơn tổng 0đ chuyển `paid` không cần payment | `sp_pay_booking` |
| Mỗi đơn chỉ một lần thanh toán thành công | `sp_pay_booking` khóa dòng booking, cộng `UNIQUE(booking_id) WHERE status = 'success'` trên `payment` (SQL viết tay) |
| Giữ ghế 10 phút. Quá hạn thì không thanh toán được, đơn tự huỷ, ghế được trả | `fn_booking_hold_minutes`, `sp_pay_booking`, `sp_expire_pending_bookings` (job chạy mỗi phút) |
| Rạp huỷ suất (cho phép đến lúc suất kết thúc): đơn đã thanh toán chuyển `cancelled`, payment chuyển `refunded` kèm `refunded_at`, hoàn điểm đã dùng, thu lại điểm đã cộng (không để số dư dưới 0). Đơn đang chờ chuyển `cancelled` và xoá vé. Vé của đơn đã thanh toán được giữ làm lịch sử | `sp_cancel_showtime` (khóa mọi đơn của suất trước khi xử lý) |
| Payment `refunded` khi và chỉ khi có `refunded_at`. Payment `success` hoặc `refunded` phải có `paid_at` | `payment_refunded_pair_chk`, `payment_paid_at_chk` |
| Chỉ in vé và soát vé cho đơn đã thanh toán. Mỗi vé chỉ vào cửa một lần, trong khung 30 phút trước đến 30 phút sau giờ chiếu | Kiểm tra khi in, `fn_check_in` (`UPDATE ... WHERE checked_in_at IS NULL`) |
| Chỉ in lại vé (khi khách làm mất) nếu vé chưa vào cửa | Kiểm tra khi in lại |
| Tiền, điểm, phụ thu, giảm giá không âm. Giá suất, giá món, số tiền thanh toán dương. Số điện thoại đúng 10 chữ số | CHECK theo cột (xem schema.dbml) |
| Đặt vé là thao tác "tất cả hoặc không" | Transaction: tạo booking, ticket, booking_product cùng lúc. Nếu hai người tranh một ghế, ràng buộc UNIQUE làm người sau thất bại và rollback |

**Không lưu** các giá trị tính được từ dữ liệu khác: sức chứa phòng (đếm `seat`), số ghế trống của suất (đếm `ticket`), số lượt đã dùng voucher (đếm `booking` đã thanh toán).

**Cố ý lưu** các giá trị sau làm "ảnh chụp" tại thời điểm giao dịch, để doanh thu cũ không đổi khi đổi giá: `ticket.price`, `booking_product.unit_price`, `booking.total_amount`, `booking.discount_amount`, `booking.points_used`, `booking.points_earned`.

`customer.loyalty_points` là số dư lưu sẵn. Nó tính lại được từ tổng `points_earned` trừ tổng `points_used` của các đơn đã thanh toán, nhưng lưu lại để khỏi phải cộng dồn mỗi lần đọc. Chỉ `sp_pay_booking` và `sp_cancel_showtime` được sửa cột này.

## 6. Mở rộng (chưa làm)

- **Hạng thành viên** (Member, VIP, VVIP như CGV): không cần bảng, tính từ tổng chi tiêu trong năm bằng một view.
- `review(customer_id, movie_id, rating, comment, created_at)`: khách chấm điểm phim, cho thêm truy vấn trung bình và xếp hạng.
- `person` + `movie_credit(movie_id, person_id, role)`: diễn viên và đạo diễn theo quan hệ nhiều-nhiều, thay cho cột `movie.director`.
- `audit_log`: trigger ghi lại khi quản lý thêm, sửa, xoá phim, suất chiếu hay voucher.
- `EXCLUDE USING gist` chống trùng suất, thay cho phần kiểm tra trùng giờ trong trigger.
- `ticket.print_count`: đếm số lần in để phân biệt lấy vé lần đầu với in lại.

## 7. Ví dụ truy vấn thiết kế này hỗ trợ

Báo cáo theo thời gian đều tính theo giờ chiếu (`showtime.start_time`) và chỉ tính đơn đã thanh toán.

- Doanh thu theo rạp và theo tháng (JOIN 4–5 bảng, GROUP BY, hàm ngày tháng).
- Tỉ lệ lấp ghế từng suất: số vé đã bán chia số ghế của phòng.
- Phim chưa bán được vé nào (NOT EXISTS).
- Khách có tổng chi tiêu cao hơn mức trung bình (subquery).
- Khung giờ có nhiều khách nhất trong tuần.
- Combo bán chạy nhất ở từng rạp.
- Ghế còn trống của một suất (LEFT JOIN hoặc NOT EXISTS).
- Tỉ lệ khách mua vé mà không đến (vé không có `checked_in_at`), theo phim hoặc theo suất.
- Khách thường đến trước giờ chiếu bao nhiêu phút (`checked_in_at - start_time`).
- Tỉ lệ lấy vé ở máy tự động so với ở quầy, tỉ lệ vào cửa bằng QR không in vé.
- Doanh thu theo loại vé, theo định dạng (2D/3D/IMAX), theo bản phụ đề hay lồng tiếng.
- Số suất bị huỷ và số tiền đã hoàn, theo rạp.

## 8. Đã chốt

1. **Hệ quản trị**: PostgreSQL.
2. **Bán tại quầy và nhân viên**: có làm, gồm bán hàng, in vé, soát vé. Không làm nhân sự.
3. **Đồ ăn, nước uống**: có làm, bán kèm đơn vé.
4. **Ưu đãi**: có cả hai. Voucher là mã khuyến mãi theo đợt, nhập tay. Điểm tích từ tiền vé và đồ ăn, dùng để trừ thẳng vào đơn. Không làm "đổi điểm lấy voucher".
5. **Giá vé**: giá gốc theo suất + phụ thu loại ghế − giảm theo loại vé.
6. **Suất chiếu** có định dạng (2D/3D/IMAX), bản phụ đề hay lồng tiếng, và trạng thái.
7. **Lấy vé**: ở máy tự động hoặc quầy bằng `booking_code`, hoặc không in mà dùng QR điện tử.
8. **Soát vé**: quét `ticket_code`. QR vẫn dùng được sau khi in. Mỗi vé vào một lần, trong khung 30 phút trước đến 30 phút sau giờ chiếu.
9. **Huỷ đơn đã thanh toán**: chỉ khi rạp huỷ suất chiếu, khách không tự huỷ.
10. **Cột trạng thái**: dùng enum.
11. **Vai trò**: thêm `admin` quản lý toàn chuỗi.
12. **Đơn tại quầy**: chỉ tích điểm, không dùng điểm.
13. **Thời gian**: `timestamptz`, ứng dụng kết nối phiên UTC, báo cáo theo giờ Việt Nam.

## 9. Phân quyền trong CSDL

Backend kết nối bằng một tài khoản chung, phân quyền theo người dùng làm ở API (token, `@Roles`). Ở mức CSDL có thêm 2 role cho 2 vai trò có thể được cấp tài khoản SQL thật, ví dụ quản lý xem báo cáo bằng công cụ SQL. Khách và nhân viên quầy chỉ dùng app nên không có role. Tất cả nằm trong migration `20261221141254_add_db_roles`.

| Role | Được làm | Không được làm |
|---|---|---|
| `cinema_manager` | **Đọc:** danh mục, suất chiếu, mã giảm giá, đơn, vé, đồ ăn đã bán, thanh toán, 2 view `v_ticket_revenue`, `v_showtime_occupancy`. 4 cột của khách (mã, tên, SĐT, điểm), mọi cột nhân viên trừ mật khẩu. **Ghi:** thêm, sửa suất chiếu; huỷ suất qua `sp_cancel_showtime`; thêm, sửa phòng và ghế; thêm tài khoản nhân viên, sửa tên, email, SĐT, mật khẩu, ngày vào làm, cho nghỉ việc | Bán vé (thêm đơn, gọi `fn_quote_booking`, `sp_pay_booking`), in vé, soát vé (`fn_check_in`). Xoá suất, phòng, ghế, nhân viên. Đổi rạp, vai trò của nhân viên. Đọc email, ngày sinh khách, mật khẩu nhân viên. Sửa thẳng thanh toán, điểm khách. Sửa phim. Chạy job dọn đơn |
| `cinema_admin` | Toàn quyền mọi bảng, view, sequence, function, procedure. Bảng tạo ở migration sau cũng tự được cấp (`ALTER DEFAULT PRIVILEGES`) | |

**Cách làm:**
- **Role tạo bằng `CREATE ROLE ... NOLOGIN` bọc `IF NOT EXISTS`.** Role dùng chung cho cả server, mà mỗi lần `migrate dev` Prisma chạy lại mọi migration trên một CSDL tạm.
- **Cấp `USAGE ON SCHEMA public` cho cả 2 role.** `prisma migrate reset` tạo lại schema `public` mà không cấp quyền này cho mọi người như schema mặc định, thiếu nó thì role không thấy bảng nào.
- **Quyền theo cột:** `GRANT SELECT (customer_id, full_name, phone, loyalty_points) ON customer`, `GRANT UPDATE (full_name, email, phone, password_hash, hired_date, is_active) ON employee`. Quản lý chạy `SELECT * FROM customer` bị chặn vì `*` gồm cả cột không được cấp; đặt được mật khẩu mới cho nhân viên nhưng không đọc được mật khẩu, không đổi được `cinema_id`, `role`.
- **Huỷ suất chạy bằng quyền của chủ thủ tục.** Huỷ suất phải hoàn tiền (`payment`) và trả điểm (`customer`), mà quản lý không có quyền `UPDATE` hai bảng đó. `sp_cancel_showtime` đổi sang `SECURITY DEFINER`, kèm `SET search_path = public` để người gọi không chèn được bảng giả cùng tên. Quản lý chỉ cần `EXECUTE`, nên tiền và điểm chỉ đổi theo đúng luật trong thủ tục.
- **Thu quyền gọi thủ tục mặc định.** PostgreSQL cho mọi người (`PUBLIC`) gọi mọi function, procedure, nên `REVOKE EXECUTE ... FROM PUBLIC` ở 5 thủ tục đọc đơn hoặc đổi tiền, điểm, trạng thái (`fn_quote_booking`, `fn_check_in`, `sp_pay_booking`, `sp_cancel_showtime`, `sp_expire_pending_bookings`), rồi chỉ cấp lại `sp_cancel_showtime` cho quản lý.
- **"Chỉ rạp mình" là luật của API, không phải của role.** Ở mức CSDL `cinema_manager` thêm, sửa được suất, phòng và tài khoản của mọi rạp. Muốn khoá theo rạp ở mức CSDL phải dùng Row Level Security, chưa làm.

**Thử:** [backend/sql/tests/db_roles.sql](../backend/sql/tests/db_roles.sql) dùng `SET ROLE` sang từng role, thử 36 việc (được làm và bị cấm). Ví dụ quản lý huỷ một suất có đơn đã trả tiền mặt thì thanh toán thành `refunded`, nhưng tự sửa thẳng `payment` bị chặn; quản lý tạo đơn bán vé bị chặn.

**Cấp tài khoản đăng nhập cho người thật** (không đặt trong migration vì có mật khẩu):
```sql
CREATE ROLE quanly_bk LOGIN PASSWORD '...' IN ROLE cinema_manager;
```
