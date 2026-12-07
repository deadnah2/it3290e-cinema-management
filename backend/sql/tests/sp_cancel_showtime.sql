-- Thử sp_cancel_showtime trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất S2: suất sắp chiếu sớm nhất đã có đơn trong dữ liệu mẫu
-- Suất S1: suất sắp chiếu cùng rạp, chưa có đơn nào, để tự tạo đơn
-- Khách A có 100 điểm, khách B có 0 điểm
CREATE TEMP TABLE ctx AS
SELECT s2.showtime_id AS s2_id, s2.cinema_id,
  (SELECT s.showtime_id FROM showtime s
   JOIN room r ON r.room_id = s.room_id
   WHERE r.cinema_id = s2.cinema_id AND s.status = 'scheduled' AND s.start_time > now() + interval '1 hour'
     AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.showtime_id = s.showtime_id)
   ORDER BY s.start_time LIMIT 1) AS s1_id,
  (SELECT count(*)::int FROM booking b
   WHERE b.showtime_id = s2.showtime_id AND b.status IN ('pending', 'paid')) AS s2_bookings,
  (SELECT min(customer_id) FROM customer) AS customer_a,
  (SELECT max(customer_id) FROM customer) AS customer_b
FROM (
  SELECT s.showtime_id, r.cinema_id
  FROM showtime s
  JOIN room r ON r.room_id = s.room_id
  WHERE s.status = 'scheduled' AND s.start_time > now()
    AND EXISTS (SELECT 1 FROM booking b WHERE b.showtime_id = s.showtime_id AND b.status = 'paid')
  ORDER BY s.start_time LIMIT 1
) s2;
UPDATE customer SET loyalty_points = 100 WHERE customer_id = (SELECT customer_a FROM ctx);
UPDATE customer SET loyalty_points = 0 WHERE customer_id = (SELECT customer_b FROM ctx);

-- Nhân viên: p_kind là 'staff', 'staff2' (hai nhân viên thường cùng rạp), 'manager' (quản lý cùng rạp),
-- 'manager_other' (quản lý rạp khác), 'admin'
CREATE FUNCTION pg_temp.staff(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT CASE p_kind
    WHEN 'staff' THEN (SELECT min(employee_id) FROM employee WHERE role = 'staff' AND cinema_id = c.cinema_id)
    WHEN 'staff2' THEN (SELECT max(employee_id) FROM employee WHERE role = 'staff' AND cinema_id = c.cinema_id)
    WHEN 'manager' THEN (SELECT min(employee_id) FROM employee WHERE role = 'manager' AND cinema_id = c.cinema_id)
    WHEN 'manager_other' THEN
      (SELECT min(employee_id) FROM employee WHERE role = 'manager' AND cinema_id <> c.cinema_id)
    ELSE (SELECT min(employee_id) FROM employee WHERE role = 'admin')
  END
  FROM ctx c
$$;

-- Tạo đơn chờ thanh toán cho suất S1 gồm p_tickets vé giá 100.000đ và p_products phần đồ ăn giá 50.000đ
-- Đơn online có p_customer_id, đơn tại quầy có p_employee_id
CREATE FUNCTION pg_temp.new_booking(p_customer_id int, p_employee_id int, p_tickets int, p_products int)
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_booking_id int;
BEGIN
  INSERT INTO booking (booking_code, showtime_id, customer_id, employee_id)
  SELECT substr(md5(random()::text), 1, 10), c.s1_id, p_customer_id, p_employee_id
  FROM ctx c
  RETURNING booking_id INTO v_booking_id;

  INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
  SELECT substr(md5(random()::text), 1, 12), v_booking_id, c.s1_id, se.seat_id,
         (SELECT min(ticket_type_id) FROM ticket_type), 100000
  FROM ctx c
  JOIN showtime s ON s.showtime_id = c.s1_id
  JOIN seat se ON se.room_id = s.room_id
  JOIN seat_type st ON st.seat_type_id = se.seat_type_id
  WHERE se.is_active AND NOT st.is_couple
    AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.showtime_id = c.s1_id AND t.seat_id = se.seat_id)
  ORDER BY se.seat_id
  LIMIT p_tickets;

  IF p_products > 0 THEN
    INSERT INTO booking_product (booking_id, product_id, quantity, unit_price)
    VALUES (v_booking_id, (SELECT min(product_id) FROM product), p_products, 50000);
  END IF;
  RETURN v_booking_id;
END $$;

-- Các đơn của suất S1
CREATE TEMP TABLE bk (kind text, booking_id int);
INSERT INTO bk
SELECT 'paid_a', pg_temp.new_booking(customer_a, NULL, 2, 1) FROM ctx
UNION ALL SELECT 'paid_b', pg_temp.new_booking(customer_b, NULL, 1, 0) FROM ctx
UNION ALL SELECT 'counter', pg_temp.new_booking(NULL, pg_temp.staff('staff'), 1, 0) FROM ctx
UNION ALL SELECT 'pending', pg_temp.new_booking(customer_a, NULL, 2, 0) FROM ctx;
-- Một đơn đã huỷ từ trước, không được tính vào số đơn bị huỷ
INSERT INTO booking (booking_code, showtime_id, customer_id, status)
SELECT substr(md5(random()::text), 1, 10), s1_id, customer_a, 'cancelled' FROM ctx;
INSERT INTO bk SELECT 'old_cancelled', max(booking_id) FROM booking;

-- Lấy id đơn, id suất theo tên, vì CALL không nhận câu SELECT con làm tham số
CREATE FUNCTION pg_temp.bk(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT booking_id FROM bk WHERE kind = p_kind
$$;
-- 'S1', 'S2', hoặc 'ended' là một suất đã chiếu xong
CREATE FUNCTION pg_temp.s(p_name text) RETURNS int
LANGUAGE sql AS $$
  SELECT CASE p_name
    WHEN 'S1' THEN c.s1_id
    WHEN 'S2' THEN c.s2_id
    ELSE (SELECT min(showtime_id) FROM showtime WHERE status = 'scheduled' AND end_time < now())
  END
  FROM ctx c
$$;
CREATE FUNCTION pg_temp.s2_bookings() RETURNS int
LANGUAGE sql AS $$
  SELECT s2_bookings FROM ctx
$$;

-- Khách A: 250.000đ, GIAM10 giảm 25.000đ, trừ 30 điểm, trả 195.000đ, cộng 9 điểm, còn 100 - 30 + 9 = 79
CALL sp_pay_booking(pg_temp.bk('paid_a'), 'card', 'GIAM10', 30);
-- Khách B: trả 100.000đ, cộng 5 điểm, sau đó đã tiêu 3 điểm ở đơn khác nên còn 2
CALL sp_pay_booking(pg_temp.bk('paid_b'), 'card');
UPDATE customer SET loyalty_points = 2 WHERE customer_id = (SELECT customer_b FROM ctx);
-- Đơn tại quầy trả tiền mặt 100.000đ, không có khách nên không có điểm
CALL sp_pay_booking(pg_temp.bk('counter'), 'cash');
-- Một vé của khách A đã vào cửa
UPDATE ticket SET checked_in_at = now(), checked_in_by = pg_temp.staff('staff')
WHERE ticket_id = (SELECT min(ticket_id) FROM ticket WHERE booking_id = pg_temp.bk('paid_a'));

-- Suất S2 dời sang đang chiếu dở (bắt đầu 30 phút trước), tắt trigger suất vì suất đã bán vé không dời giờ được
ALTER TABLE showtime DISABLE TRIGGER trg_showtime_before_write;
UPDATE showtime
SET start_time = now() - interval '30 minutes', end_time = now() + interval '90 minutes'
WHERE showtime_id = pg_temp.s('S2');
ALTER TABLE showtime ENABLE TRIGGER trg_showtime_before_write;

-- Huỷ suất, mong thành công với đúng số đơn bị huỷ
CREATE PROCEDURE pg_temp.expect_cancel(p_label text, p_showtime_id int, p_employee_id int, p_expected int)
LANGUAGE plpgsql AS $$
DECLARE
  v_count  int;
  v_status showtime_status;
BEGIN
  CALL sp_cancel_showtime(p_showtime_id, p_employee_id, v_count);
  SELECT status INTO v_status FROM showtime WHERE showtime_id = p_showtime_id;
  IF v_count = p_expected AND v_status = 'cancelled' THEN
    RAISE NOTICE 'ĐÚNG  %: suất %, % đơn bị huỷ', p_label, v_status, v_count;
  ELSE
    RAISE NOTICE 'SAI   %: suất %, % đơn bị huỷ, mong % đơn', p_label, v_status, v_count, p_expected;
  END IF;
END $$;

-- So một đơn sau khi huỷ suất: số vé còn lại, trạng thái payment (NULL là không có), điểm của khách (NULL là không có khách)
CREATE PROCEDURE pg_temp.expect_state(p_label text, p_kind text, p_tickets int, p_payment text, p_points int)
LANGUAGE plpgsql AS $$
DECLARE
  b          record;
  v_tickets  int;
  v_checked  int;
  v_pay      text;
  v_refunded timestamptz;
  v_pts      int;
BEGIN
  SELECT * INTO b FROM booking WHERE booking_id = pg_temp.bk(p_kind);
  SELECT count(*), count(checked_in_at) INTO v_tickets, v_checked FROM ticket WHERE booking_id = b.booking_id;
  SELECT status::text, refunded_at INTO v_pay, v_refunded FROM payment WHERE booking_id = b.booking_id;
  SELECT loyalty_points INTO v_pts FROM customer WHERE customer_id = b.customer_id;
  IF b.status = 'cancelled' AND v_tickets = p_tickets
     AND v_pay IS NOT DISTINCT FROM p_payment AND (v_pay IS DISTINCT FROM 'refunded' OR v_refunded IS NOT NULL)
     AND v_pts IS NOT DISTINCT FROM p_points
  THEN
    RAISE NOTICE 'ĐÚNG  %: đơn %, còn % vé (% vé đã vào cửa), payment %, %',
      p_label, b.status, v_tickets, v_checked, COALESCE(v_pay, 'không có'),
      COALESCE('khách còn ' || v_pts || ' điểm', 'không có khách');
  ELSE
    RAISE NOTICE 'SAI   %: đơn %, còn % vé, payment %, khách % điểm', p_label, b.status, v_tickets, v_pay, v_pts;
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

-- Ca 1, đúng: quản lý cùng rạp huỷ S1, 4 đơn bị huỷ (2 đơn online, 1 đơn quầy, 1 đơn chờ), đơn đã huỷ từ trước không tính
CALL pg_temp.expect_cancel('quản lý cùng rạp huỷ S1', pg_temp.s('S1'), pg_temp.staff('manager'), 4);

-- Ca 2: khách A được hoàn tiền, trả lại 30 điểm đã dùng, thu lại 9 điểm đã cộng: 79 + 30 - 9 = 100, vé giữ làm lịch sử
CALL pg_temp.expect_state('khách A', 'paid_a', 2, 'refunded', 100);

-- Ca 3: khách B bị thu lại 5 điểm nhưng chỉ còn 2, về 0 chứ không âm
CALL pg_temp.expect_state('khách B', 'paid_b', 1, 'refunded', 0);

-- Ca 4: đơn tại quầy được hoàn tiền, không có điểm
CALL pg_temp.expect_state('đơn tại quầy', 'counter', 1, 'refunded', NULL);

-- Ca 5: đơn đang chờ bị huỷ, vé bị xoá để trả ghế
CALL pg_temp.expect_state('đơn đang chờ', 'pending', 0, NULL, 100);

-- Ca 6, sai: huỷ lại suất vừa huỷ
CALL pg_temp.expect_error('ALREADY_CANCELLED', $sql$
  CALL sp_cancel_showtime(pg_temp.s('S1'), pg_temp.staff('manager'), NULL)
$sql$);

-- Ca 7, sai: nhân viên thường cùng rạp
CALL pg_temp.expect_error('NOT_ALLOWED', $sql$
  CALL sp_cancel_showtime(pg_temp.s('S2'), pg_temp.staff('staff'), NULL)
$sql$);

-- Ca 8, sai: quản lý rạp khác
CALL pg_temp.expect_error('WRONG_CINEMA', $sql$
  CALL sp_cancel_showtime(pg_temp.s('S2'), pg_temp.staff('manager_other'), NULL)
$sql$);

-- Ca 9, sai: nhân viên đã nghỉ
UPDATE employee SET is_active = false WHERE employee_id = pg_temp.staff('staff2');
CALL pg_temp.expect_error('EMPLOYEE_INACTIVE', $sql$
  CALL sp_cancel_showtime(pg_temp.s('S2'), pg_temp.staff('staff2'), NULL)
$sql$);

-- Ca 10, đúng: admin huỷ S2 đang chiếu dở, số đơn bị huỷ bằng số đơn của S2 trong dữ liệu mẫu
CALL pg_temp.expect_cancel('admin huỷ S2 đang chiếu dở', pg_temp.s('S2'), pg_temp.staff('admin'),
  pg_temp.s2_bookings());

-- Ca 11, sai: suất đã chiếu xong
CALL pg_temp.expect_error('SHOWTIME_ENDED', $sql$
  CALL sp_cancel_showtime(pg_temp.s('ended'), pg_temp.staff('admin'), NULL)
$sql$);

-- Ca 12, sai: suất không tồn tại
CALL pg_temp.expect_error('SHOWTIME_NOT_FOUND', $sql$
  CALL sp_cancel_showtime(999999, pg_temp.staff('admin'), NULL)
$sql$);

ROLLBACK;
