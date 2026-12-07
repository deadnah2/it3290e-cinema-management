-- Thử sp_pay_booking trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất sắp chiếu, suất đã huỷ, khách thử có 100 điểm
CREATE TEMP TABLE ctx AS
SELECT
  (SELECT showtime_id FROM showtime
   WHERE status = 'scheduled' AND start_time > now() + interval '1 hour'
   ORDER BY start_time LIMIT 1) AS showtime_id,
  (SELECT showtime_id FROM showtime WHERE status = 'cancelled' LIMIT 1) AS cancelled_showtime_id,
  (SELECT min(customer_id) FROM customer) AS customer_id;
UPDATE customer SET loyalty_points = 100 WHERE customer_id = (SELECT customer_id FROM ctx);

-- Tạo đơn chờ thanh toán gồm p_tickets vé giá 100.000đ và p_products phần đồ ăn giá 50.000đ
CREATE FUNCTION pg_temp.new_booking(p_tickets int, p_products int, p_created_at timestamptz DEFAULT now())
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_booking_id int;
BEGIN
  INSERT INTO booking (booking_code, showtime_id, customer_id, created_at)
  SELECT substr(md5(random()::text), 1, 10), c.showtime_id, c.customer_id, p_created_at
  FROM ctx c
  RETURNING booking_id INTO v_booking_id;

  INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
  SELECT substr(md5(random()::text), 1, 12), v_booking_id, c.showtime_id, se.seat_id,
         (SELECT min(ticket_type_id) FROM ticket_type), 100000
  FROM ctx c
  JOIN showtime s ON s.showtime_id = c.showtime_id
  JOIN seat se ON se.room_id = s.room_id
  JOIN seat_type st ON st.seat_type_id = se.seat_type_id
  WHERE se.is_active AND NOT st.is_couple
    AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.showtime_id = c.showtime_id AND t.seat_id = se.seat_id)
  ORDER BY se.seat_id
  LIMIT p_tickets;

  IF p_products > 0 THEN
    INSERT INTO booking_product (booking_id, product_id, quantity, unit_price)
    VALUES (v_booking_id, (SELECT min(product_id) FROM product), p_products, 50000);
  END IF;
  RETURN v_booking_id;
END $$;

-- Các đơn để thử
CREATE TEMP TABLE bk (kind text, booking_id int);
INSERT INTO bk VALUES
  ('big', pg_temp.new_booking(2, 1)),
  ('small', pg_temp.new_booking(1, 0)),
  ('atomic', pg_temp.new_booking(1, 0)),
  ('expired', pg_temp.new_booking(1, 0, now() - interval '11 minutes')),
  ('during', pg_temp.new_booking(1, 0));
-- Đơn của suất đã huỷ, không có vé vì trigger không cho bán vé suất đã huỷ
INSERT INTO booking (booking_code, showtime_id, customer_id)
SELECT substr(md5(random()::text), 1, 10), cancelled_showtime_id, customer_id FROM ctx;
INSERT INTO bk SELECT 'cancelled', max(booking_id) FROM booking;

-- Lấy id đơn theo tên, vì CALL không nhận câu SELECT con làm tham số
CREATE FUNCTION pg_temp.bk(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT booking_id FROM bk WHERE kind = p_kind
$$;

-- So trạng thái đơn, tổng tiền, số tiền payment (NULL là không có payment) và điểm của khách sau khi thanh toán
CREATE PROCEDURE pg_temp.expect_state(
  p_label text, p_kind text, p_status text, p_total int, p_payment int, p_points int
)
LANGUAGE plpgsql AS $$
DECLARE
  b       record;
  v_pay   int;
  v_count int;
  v_pts   int;
BEGIN
  SELECT * INTO b FROM booking WHERE booking_id = pg_temp.bk(p_kind);
  SELECT count(*), max(amount) INTO v_count, v_pay FROM payment WHERE booking_id = b.booking_id;
  SELECT loyalty_points INTO v_pts FROM customer WHERE customer_id = b.customer_id;
  IF b.status::text = p_status AND b.total_amount = p_total AND v_pts = p_points
     AND v_pay IS NOT DISTINCT FROM p_payment AND v_count = (CASE WHEN p_payment IS NULL THEN 0 ELSE 1 END)
  THEN
    RAISE NOTICE 'ĐÚNG  %: đơn %, tổng %, giảm %, dùng % điểm, cộng % điểm, % payment %, khách còn % điểm',
      p_label, b.status, b.total_amount, b.discount_amount, b.points_used, b.points_earned,
      v_count, COALESCE(v_pay::text, ''), v_pts;
  ELSE
    RAISE NOTICE 'SAI   %: đơn %, tổng %, % payment %, khách % điểm', p_label, b.status, b.total_amount,
      v_count, v_pay, v_pts;
  END IF;
END $$;

-- Chạy một lệnh, mong bị chặn với đúng mã lỗi p_code
CREATE PROCEDURE pg_temp.expect_error(p_code text, p_sql text)
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE p_code || ':%' THEN
      RAISE NOTICE 'ĐÚNG  %', SQLERRM;
    ELSE
      RAISE NOTICE 'SAI   mong % nhưng nhận: %', p_code, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE NOTICE 'SAI   %: lệnh chạy được, lẽ ra phải bị chặn', p_code;
END $$;

-- Ca 1, đúng: 250.000đ, GIAM10 giảm 25.000đ, trừ 30 điểm, trả 195.000đ, cộng 9 điểm, khách còn 100 - 30 + 9 = 79
CALL sp_pay_booking(pg_temp.bk('big'), 'card', 'GIAM10', 30, 'TXTEST0001');
CALL pg_temp.expect_state('thanh toán thẻ', 'big', 'paid', 195000, 195000, 79);

-- Ca 2, sai: thanh toán lại đơn vừa trả
CALL pg_temp.expect_error('BOOKING_NOT_PENDING', $sql$
  CALL sp_pay_booking(pg_temp.bk('big'), 'card')
$sql$);

-- Ca 3, sai: lỗi giữa chừng thì không có gì thay đổi (đơn vẫn chờ, không có payment, điểm vẫn 79)
CALL pg_temp.expect_error('POINTS_NOT_ENOUGH', $sql$
  CALL sp_pay_booking(pg_temp.bk('atomic'), 'card', NULL, 500)
$sql$);
CALL pg_temp.expect_state('sau lỗi, đơn không đổi', 'atomic', 'pending', 0, NULL, 79);

-- Ca 4, đúng: đơn 100.000đ trả hết bằng 100 điểm thì thành 0đ, chuyển paid mà không có payment
UPDATE customer SET loyalty_points = 200 WHERE customer_id = (SELECT customer_id FROM ctx);
CALL sp_pay_booking(pg_temp.bk('small'), 'card', NULL, 100);
CALL pg_temp.expect_state('đơn 0đ', 'small', 'paid', 0, NULL, 100);

-- Ca 5, sai: đơn tạo 11 phút trước, quá 10 phút giữ ghế
CALL pg_temp.expect_error('BOOKING_EXPIRED', $sql$
  CALL sp_pay_booking(pg_temp.bk('expired'), 'card')
$sql$);

-- Ca 6, sai: job đã dọn đơn quá hạn ở ca 5 thành cancelled, khách bấm lại vẫn phải thấy lý do là quá hạn
DO $$
DECLARE
  v_count int;
BEGIN
  CALL sp_expire_pending_bookings(v_count);
END $$;
CALL pg_temp.expect_error('BOOKING_EXPIRED', $sql$
  CALL sp_pay_booking(pg_temp.bk('expired'), 'card')
$sql$);

-- Ca 7, sai: suất của đơn đã bị huỷ
CALL pg_temp.expect_error('SHOWTIME_CANCELLED', $sql$
  CALL sp_pay_booking(pg_temp.bk('cancelled'), 'card')
$sql$);

-- Ca 8, sai: đơn không tồn tại
CALL pg_temp.expect_error('BOOKING_NOT_FOUND', $sql$
  CALL sp_pay_booking(999999, 'card')
$sql$);

-- Ca 9, sai: khách đang ở màn hình thanh toán thì quản lý huỷ suất, đơn chờ đã bị chuyển cancelled
-- Khách phải thấy lý do là suất bị huỷ, không phải trạng thái đơn
DO $$
DECLARE
  v_showtime_id int;
  v_manager_id  int;
  v_count       int;
BEGIN
  SELECT s.showtime_id, min(e.employee_id) INTO v_showtime_id, v_manager_id
  FROM ctx c
  JOIN showtime s ON s.showtime_id = c.showtime_id
  JOIN room r ON r.room_id = s.room_id
  JOIN employee e ON e.cinema_id = r.cinema_id AND e.role = 'manager'
  GROUP BY s.showtime_id;
  CALL sp_cancel_showtime(v_showtime_id, v_manager_id, v_count);
END $$;
CALL pg_temp.expect_error('SHOWTIME_CANCELLED', $sql$
  CALL sp_pay_booking(pg_temp.bk('during'), 'card')
$sql$);

ROLLBACK;
