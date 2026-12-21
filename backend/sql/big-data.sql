-- Dữ liệu lớn cho Bước 5: 2 năm lịch chiếu nằm trước dữ liệu mẫu, khoảng nửa triệu vé
-- Chạy sau seed: npm run db:big-data (chạy một lần). Về lại dữ liệu nhỏ: migrate reset rồi seed
-- Ngày tính theo hôm nay như seed, setseed để chạy lại ra cùng số liệu

BEGIN;

SELECT setseed(0.42);

-- Lịch và vé đều nằm trong quá khứ nên tắt đúng 2 trigger kiểm suất chiếu và vé theo tên, bật lại ở cuối
ALTER TABLE showtime DISABLE TRIGGER trg_showtime_before_write;
ALTER TABLE ticket DISABLE TRIGGER trg_ticket_before_insert;

-- 1. 20.000 khách, cùng mật khẩu với khách mẫu
INSERT INTO customer (full_name, email, phone, password_hash, created_at)
SELECT 'Khách ' || n,
       'khach' || n || '@example.com',
       '08' || lpad(n::text, 8, '0'),
       (SELECT password_hash FROM customer ORDER BY customer_id LIMIT 1),
       current_date - 800 + (random() * 700)::int
FROM generate_series(1, 20000) n;

-- 2. 24 phim cũ, cứ 31 ngày khởi chiếu một phim, phim đầu khởi chiếu trước ngày đầu của lịch
INSERT INTO movie (title, duration_min, release_date, age_rating, language)
SELECT 'Phim lưu trữ ' || lpad(n::text, 2, '0'),
       90 + (n * 7) % 60,
       current_date - 760 + (n - 1) * 31,
       (ARRAY['P', 'K', 'T13', 'T16', 'T18'])[1 + n % 5]::age_rating,
       CASE WHEN n % 3 = 0 THEN 'Tiếng Anh' ELSE 'Tiếng Việt' END
FROM generate_series(1, 24) n;

INSERT INTO movie_genre (movie_id, genre_id)
SELECT m.movie_id, g.genre_id
FROM movie m
CROSS JOIN LATERAL (VALUES (1 + m.movie_id % 8), (1 + (m.movie_id + 3) % 8)) g(genre_id)
WHERE m.title LIKE 'Phim lưu trữ %';

-- 3. Lịch chiếu từ 744 đến 15 ngày trước: mỗi phòng 4 suất một ngày, phòng IMAX thêm suất 23:15
-- Mỗi suất chọn ngẫu nhiên một phim khởi chiếu trong 124 ngày trước đó, giá gốc theo cách của seed
CREATE TEMP TABLE bd_showtime (showtime_id int PRIMARY KEY);

WITH slot(slot_no, slot_time) AS (
  VALUES (1, time '09:30'), (2, time '13:00'), (3, time '16:30'), (4, time '20:00'), (5, time '23:15')
),
plan AS (
  SELECT r.room_id,
         r.room_type,
         d.day,
         sl.slot_time,
         (d.day + sl.slot_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start_time,
         c.ids[1 + floor(random() * array_length(c.ids, 1))::int] AS movie_id
  FROM (SELECT current_date - k AS day FROM generate_series(15, 744) k) d
  CROSS JOIN room r
  JOIN slot sl ON sl.slot_no <= 4 OR r.room_type = 'IMAX'
  CROSS JOIN LATERAL (
    SELECT array_agg(m.movie_id ORDER BY m.movie_id) AS ids
    FROM movie m
    WHERE m.release_date <= d.day AND m.release_date > d.day - 124
  ) c
),
ins AS (
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price, status)
  SELECT p.movie_id,
         p.room_id,
         p.room_type,
         (CASE WHEN random() < 0.6 THEN 'subtitle' ELSE 'dubbed' END)::language_version,
         p.start_time,
         p.start_time + (m.duration_min + 15) * interval '1 minute',
         CASE
           WHEN extract(isodow FROM p.day) >= 5 THEN 105000
           WHEN p.slot_time < time '12:00' THEN 75000
           ELSE 90000
         END
         + CASE p.room_type WHEN '3D' THEN 30000 WHEN 'IMAX' THEN 60000 ELSE 0 END,
         (CASE WHEN random() < 0.01 THEN 'cancelled' ELSE 'scheduled' END)::showtime_status
  FROM plan p
  JOIN movie m ON m.movie_id = p.movie_id
  RETURNING showtime_id
)
INSERT INTO bd_showtime SELECT showtime_id FROM ins;

-- 4. Ghế bán của từng suất chưa huỷ: tỉ lệ lấp ngẫu nhiên, cuối tuần và buổi tối đông hơn
-- Bỏ ghế đôi cho gọn; ghế xáo ngẫu nhiên rồi cắt thành từng nhóm g ghế, mỗi nhóm là một đơn
CREATE TEMP TABLE bd_seat AS
WITH st AS (
  SELECT s.showtime_id,
         s.room_id,
         s.start_time,
         s.base_price,
         r.cinema_id,
         least(
           floor(
             (CASE r.room_type WHEN 'IMAX' THEN 126 ELSE 84 END)
             * random() * 0.6
             * CASE WHEN extract(isodow FROM s.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh') >= 5 THEN 1.4 ELSE 1 END
             * CASE WHEN extract(hour FROM s.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh') >= 19 THEN 1.3 ELSE 0.8 END
           ),
           CASE r.room_type WHEN 'IMAX' THEN 126 ELSE 84 END
         )::int AS k,
         1 + floor(random() * 4)::int AS g
  FROM bd_showtime b
  JOIN showtime s ON s.showtime_id = b.showtime_id
  JOIN room r     ON r.room_id = s.room_id
  WHERE s.status = 'scheduled'
)
SELECT st.showtime_id,
       st.start_time,
       st.base_price,
       st.cinema_id,
       x.seat_id,
       x.surcharge,
       (row_number() OVER (PARTITION BY st.showtime_id ORDER BY x.r) - 1) / st.g AS grp
FROM st
CROSS JOIN LATERAL (
  SELECT se.seat_id, t.surcharge, random() AS r
  FROM seat se
  JOIN seat_type t ON t.seat_type_id = se.seat_type_id
  WHERE se.room_id = st.room_id AND NOT t.is_couple
  ORDER BY random()
  LIMIT st.k
) x;

CREATE TEMP TABLE bd_staff AS
SELECT cinema_id, array_agg(employee_id ORDER BY employee_id) AS ids
FROM employee
WHERE role = 'staff'
GROUP BY cinema_id;

-- 5. Đơn: 70% khách đặt online, 30% bán ở quầy (một phần tư có nhập SĐT khách)
CREATE TEMP TABLE bd_booking AS
WITH grp AS (
  SELECT DISTINCT showtime_id, cinema_id, start_time, grp FROM bd_seat
),
pick AS (
  SELECT g.*, random() < 0.7 AS online, random() AS r_customer, random() AS r_staff, random() AS r_time
  FROM grp g
)
SELECT nextval('booking_booking_id_seq')::int AS booking_id,
       p.showtime_id,
       p.cinema_id,
       p.start_time,
       p.grp,
       p.online,
       CASE
         WHEN p.online OR p.r_customer < 0.25
           THEN 1 + floor(random() * (SELECT max(customer_id) FROM customer))::int
       END AS customer_id,
       CASE WHEN NOT p.online THEN st.ids[1 + floor(p.r_staff * array_length(st.ids, 1))::int] END AS employee_id,
       CASE
         WHEN p.online THEN p.start_time - interval '1 hour' - p.r_time * interval '7 days'
         ELSE p.start_time - p.r_time * interval '90 minutes'
       END AS created_at
FROM pick p
JOIN bd_staff st ON st.cinema_id = p.cinema_id;

-- 6. Vé: 80% người lớn, 12% HSSV, 8% trẻ em; giá như service tính lúc giữ ghế
-- 82% vé đã soát; vé quầy in lúc bán, vé online 60% in ở máy trước giờ chiếu
CREATE TEMP TABLE bd_ticket AS
SELECT nextval('ticket_ticket_id_seq')::int AS ticket_id,
       b.booking_id,
       s.showtime_id,
       s.seat_id,
       tt.ticket_type_id,
       greatest(s.base_price + s.surcharge - tt.discount, 0) AS price,
       b.online,
       b.employee_id,
       b.created_at,
       s.start_time,
       st.ids[1 + floor(random() * array_length(st.ids, 1))::int] AS checker_id,
       random() < 0.82 AS checked_in,
       random() < 0.6 AS kiosk_printed,
       random() AS r_time
FROM bd_seat s
JOIN bd_booking b ON b.showtime_id = s.showtime_id AND b.grp = s.grp
JOIN bd_staff st  ON st.cinema_id = s.cinema_id
-- Nhắc tới s.seat_id để subquery chạy lại cho từng vé, không thì random() chỉ tính một lần
CROSS JOIN LATERAL (SELECT random() + 0 * s.seat_id AS r) x
JOIN ticket_type tt ON tt.ticket_type_id = CASE WHEN x.r < 0.8 THEN 1 WHEN x.r < 0.92 THEN 2 ELSE 3 END;

-- 7. Đồ ăn: 40% đơn mua một món, mỗi món 1 hoặc 2 phần, giá lúc bán bằng giá hiện tại
CREATE TEMP TABLE bd_product AS
SELECT b.booking_id, p.product_id, x.quantity, p.price AS unit_price
FROM bd_booking b
CROSS JOIN LATERAL (
  SELECT random() + 0 * b.booking_id < 0.4 AS buy,
         1 + floor(random() * 6)::int AS product_no,
         CASE WHEN random() < 0.3 THEN 2 ELSE 1 END AS quantity
) x
JOIN product p ON p.product_id = x.product_no
WHERE x.buy;

-- 8. Ghi đơn kèm tổng tiền, không giảm giá, khách được cộng 5% tổng tiền thành điểm
INSERT INTO booking (
  booking_id, booking_code, showtime_id, customer_id, employee_id, created_at, status,
  discount_amount, points_used, points_earned, total_amount
)
SELECT b.booking_id,
       'BD' || lpad(b.booking_id::text, 8, '0'),
       b.showtime_id,
       b.customer_id,
       b.employee_id,
       b.created_at,
       'paid',
       0,
       0,
       CASE WHEN b.customer_id IS NULL THEN 0 ELSE (t.amount + COALESCE(p.amount, 0)) * 5 / 100 / 1000 END,
       t.amount + COALESCE(p.amount, 0)
FROM bd_booking b
JOIN (SELECT booking_id, sum(price) AS amount FROM bd_ticket GROUP BY booking_id) t ON t.booking_id = b.booking_id
LEFT JOIN (
  SELECT booking_id, sum(quantity * unit_price) AS amount FROM bd_product GROUP BY booking_id
) p ON p.booking_id = b.booking_id;

INSERT INTO ticket (
  ticket_id, ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price,
  printed_at, printed_by, checked_in_at, checked_in_by
)
SELECT t.ticket_id,
       'BD' || lpad(t.ticket_id::text, 10, '0'),
       t.booking_id,
       t.showtime_id,
       t.seat_id,
       t.ticket_type_id,
       t.price,
       CASE
         WHEN NOT t.online THEN t.created_at
         WHEN t.kiosk_printed THEN t.start_time - interval '30 minutes' - t.r_time * interval '20 minutes'
       END,
       t.employee_id,
       CASE WHEN t.checked_in THEN t.start_time - t.r_time * interval '25 minutes' END,
       CASE WHEN t.checked_in THEN t.checker_id END
FROM bd_ticket t;

INSERT INTO booking_product (booking_id, product_id, quantity, unit_price)
SELECT booking_id, product_id, quantity, unit_price FROM bd_product;

-- 9. Mỗi đơn một lần thanh toán thành công; tiền mặt không có mã giao dịch
INSERT INTO payment (booking_id, amount, method, status, transaction_code, created_at, paid_at)
SELECT b.booking_id,
       bk.total_amount,
       x.method,
       'success',
       CASE WHEN x.method <> 'cash' THEN 'BD' || lpad(b.booking_id::text, 10, '0') END,
       b.created_at,
       b.created_at + interval '1 minute'
FROM bd_booking b
JOIN booking bk ON bk.booking_id = b.booking_id
CROSS JOIN LATERAL (
  SELECT (CASE
            WHEN b.online THEN CASE WHEN random() < 0.6 THEN 'card' ELSE 'e_wallet' END
            ELSE CASE WHEN random() < 0.7 THEN 'cash' ELSE 'card' END
          END)::payment_method AS method
) x;

-- 10. Đơn giữ ghế rồi bỏ, quá hạn nên đã huỷ và không còn vé: thêm một phần mười số đơn
INSERT INTO booking (booking_code, showtime_id, customer_id, created_at, status)
SELECT 'BX' || lpad(n::text, 8, '0'),
       s.showtime_id,
       1 + floor(random() * (SELECT max(customer_id) FROM customer))::int,
       s.start_time - random() * interval '3 days',
       'cancelled'
FROM (
  SELECT n, (SELECT min(showtime_id) FROM bd_showtime) + floor(random() * (SELECT count(*) FROM bd_showtime))::int AS showtime_id
  FROM generate_series(1, (SELECT count(*) FROM bd_booking)::int / 10) n
) x
JOIN showtime s ON s.showtime_id = x.showtime_id;

-- 11. Điểm của khách bằng tổng điểm được cộng
UPDATE customer c
SET loyalty_points = c.loyalty_points + x.points
FROM (
  SELECT b.customer_id, sum(b.points_earned) AS points
  FROM bd_booking bb
  JOIN booking b ON b.booking_id = bb.booking_id
  WHERE b.customer_id IS NOT NULL
  GROUP BY b.customer_id
) x
WHERE x.customer_id = c.customer_id;

ALTER TABLE showtime ENABLE TRIGGER trg_showtime_before_write;
ALTER TABLE ticket ENABLE TRIGGER trg_ticket_before_insert;

COMMIT;

ANALYZE;
