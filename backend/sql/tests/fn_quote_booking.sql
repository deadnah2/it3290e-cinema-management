-- Thử fn_quote_booking trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất sắp chiếu để thêm vé, khách thử có 100 điểm
CREATE TEMP TABLE ctx AS
SELECT
  (SELECT showtime_id FROM showtime
   WHERE status = 'scheduled' AND start_time > now() + interval '1 hour'
   ORDER BY start_time LIMIT 1) AS showtime_id,
  (SELECT min(customer_id) FROM customer) AS customer_id,
  (SELECT min(employee_id) FROM employee WHERE role = 'staff') AS staff_id;
UPDATE customer SET loyalty_points = 100 WHERE customer_id = (SELECT customer_id FROM ctx);

-- Tạo đơn chờ thanh toán gồm p_tickets vé giá 100.000đ và p_products phần đồ ăn giá 50.000đ
CREATE FUNCTION pg_temp.new_booking(p_tickets int, p_products int, p_counter boolean DEFAULT false)
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_booking_id int;
BEGIN
  INSERT INTO booking (booking_code, showtime_id, customer_id, employee_id)
  SELECT substr(md5(random()::text), 1, 10), c.showtime_id, c.customer_id,
         CASE WHEN p_counter THEN c.staff_id END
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

-- big: 2 vé + 1 đồ ăn = 250.000đ, small: 1 vé = 100.000đ, counter: đơn tại quầy 250.000đ
CREATE TEMP TABLE bk AS
SELECT pg_temp.new_booking(2, 1) AS big, pg_temp.new_booking(1, 0) AS small,
       pg_temp.new_booking(2, 1, true) AS counter;

-- Lấy id đơn theo tên, vì CALL không nhận câu SELECT con làm tham số
CREATE FUNCTION pg_temp.bk(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT CASE p_kind WHEN 'big' THEN big WHEN 'small' THEN small ELSE counter END FROM bk
$$;

-- Báo giá rồi so tổng phải trả và điểm được cộng với số tính tay
CREATE PROCEDURE pg_temp.expect_quote(
  p_label text, p_booking_id int, p_voucher text, p_points int, p_total int, p_earned int
)
LANGUAGE plpgsql AS $$
DECLARE
  q record;
BEGIN
  SELECT * INTO q FROM fn_quote_booking(p_booking_id, p_voucher, p_points);
  IF q.total_amount = p_total AND q.points_earned = p_earned THEN
    RAISE NOTICE 'ĐÚNG  %: vé % + đồ ăn % - voucher % - điểm % = %, cộng % điểm',
      p_label, q.ticket_amount, q.product_amount, q.discount_amount, q.points_used * 1000,
      q.total_amount, q.points_earned;
  ELSE
    RAISE NOTICE 'SAI   %: ra tổng % và % điểm, mong % và %',
      p_label, q.total_amount, q.points_earned, p_total, p_earned;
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

-- Ca 1-4, đúng: 250.000đ, cộng 5% số tiền thật trả, 1 điểm = 1.000đ
CALL pg_temp.expect_quote('không voucher', pg_temp.bk('big'), NULL, 0, 250000, 12);
CALL pg_temp.expect_quote('GIAM10 giảm 10%', pg_temp.bk('big'), 'GIAM10', 0, 225000, 11);
CALL pg_temp.expect_quote('TRU50K giảm 50.000đ', pg_temp.bk('big'), 'TRU50K', 0, 200000, 10);
CALL pg_temp.expect_quote('GIAM10 rồi trừ 30 điểm', pg_temp.bk('big'), 'GIAM10', 30, 195000, 9);

-- Ca 5, đúng: đơn tại quầy của thành viên vẫn được tích điểm
CALL pg_temp.expect_quote('đơn tại quầy', pg_temp.bk('counter'), NULL, 0, 250000, 12);

-- Ca 6-7, sai: voucher không có hoặc hết hạn
CALL pg_temp.expect_error('VOUCHER_INVALID', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('big'), 'KHONGCO', 0)
$sql$);
CALL pg_temp.expect_error('VOUCHER_INVALID', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('big'), 'HETHAN', 0)
$sql$);

-- Ca 8, sai: đơn 100.000đ dùng mã cho đơn từ 200.000đ
CALL pg_temp.expect_error('VOUCHER_MIN_ORDER', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('small'), 'TRU50K', 0)
$sql$);

-- Ca 9-12, sai: điểm
CALL pg_temp.expect_error('POINTS_NOT_ENOUGH', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('big'), NULL, 150)
$sql$);
-- Đơn 100.000đ, GIAM10 còn 90.000đ, trừ 100 điểm là 100.000đ thì vượt
CALL pg_temp.expect_error('POINTS_EXCEED_TOTAL', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('small'), 'GIAM10', 100)
$sql$);
CALL pg_temp.expect_error('POINTS_NOT_ALLOWED', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('counter'), NULL, 10)
$sql$);
CALL pg_temp.expect_error('POINTS_INVALID', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('big'), NULL, -5)
$sql$);

-- Ca 13, sai: đơn không tồn tại
CALL pg_temp.expect_error('BOOKING_NOT_FOUND', $sql$
  SELECT * FROM fn_quote_booking(999999, NULL, 0)
$sql$);

-- Ca 14, sai: thêm một đơn đã thanh toán dùng GIAM10, rồi hạ giới hạn lượt bằng đúng số lượt đã dùng
-- Để cuối file vì sau ca này GIAM10 hết lượt
INSERT INTO booking (booking_code, showtime_id, customer_id, voucher_id, status)
SELECT substr(md5(random()::text), 1, 10), c.showtime_id, c.customer_id, v.voucher_id, 'paid'
FROM ctx c, voucher v
WHERE v.code = 'GIAM10';
UPDATE voucher v SET usage_limit = (
  SELECT count(*) FROM booking b WHERE b.voucher_id = v.voucher_id AND b.status = 'paid'
)
WHERE v.code = 'GIAM10';
CALL pg_temp.expect_error('VOUCHER_USED_UP', $sql$
  SELECT * FROM fn_quote_booking(pg_temp.bk('big'), 'GIAM10', 0)
$sql$);

ROLLBACK;
