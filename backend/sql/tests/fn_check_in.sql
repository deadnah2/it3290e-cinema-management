-- Thử fn_check_in trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Lấy một đơn đã thanh toán có từ 3 vé của suất sắp chiếu, dời suất sang 10 phút nữa để vé nằm trong giờ vào cửa
-- Trigger suất không cho dời giờ suất đã bán vé, nên tắt riêng nó trong transaction này
CREATE TEMP TABLE ctx AS
SELECT b.booking_id, b.showtime_id, r.cinema_id
FROM booking b
JOIN showtime s ON s.showtime_id = b.showtime_id
JOIN room r ON r.room_id = s.room_id
WHERE b.status = 'paid' AND s.start_time > now() + interval '1 hour'
  AND (SELECT count(*) FROM ticket t WHERE t.booking_id = b.booking_id) >= 3
ORDER BY s.start_time
LIMIT 1;
ALTER TABLE showtime DISABLE TRIGGER trg_showtime_before_write;
UPDATE showtime SET start_time = now() + interval '10 minutes' WHERE showtime_id = (SELECT showtime_id FROM ctx);
ALTER TABLE showtime ENABLE TRIGGER trg_showtime_before_write;

-- Mã vé thứ p_n của đơn trên
CREATE FUNCTION pg_temp.ticket(p_n int) RETURNS varchar
LANGUAGE sql AS $$
  SELECT ticket_code FROM ticket WHERE booking_id = (SELECT booking_id FROM ctx)
  ORDER BY ticket_id OFFSET p_n - 1 LIMIT 1
$$;

-- Nhân viên: p_kind là 'same' (cùng rạp), 'same2' (người thứ hai cùng rạp), 'other' (rạp khác), 'admin'
CREATE FUNCTION pg_temp.staff(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT CASE p_kind
    WHEN 'same' THEN (SELECT min(employee_id) FROM employee WHERE role = 'staff' AND cinema_id = c.cinema_id)
    WHEN 'same2' THEN (SELECT max(employee_id) FROM employee WHERE role = 'staff' AND cinema_id = c.cinema_id)
    WHEN 'other' THEN (SELECT min(employee_id) FROM employee WHERE role = 'staff' AND cinema_id <> c.cinema_id)
    ELSE (SELECT min(employee_id) FROM employee WHERE role = 'admin')
  END
  FROM ctx c
$$;

-- Soát một vé, mong vào được
CREATE PROCEDURE pg_temp.expect_ok(p_label text, p_ticket_code varchar, p_employee_id int)
LANGUAGE plpgsql AS $$
DECLARE
  r  record;
  v_by int;
BEGIN
  SELECT * INTO r FROM fn_check_in(p_ticket_code, p_employee_id);
  SELECT checked_in_by INTO v_by FROM ticket WHERE ticket_code = p_ticket_code;
  RAISE NOTICE 'ĐÚNG  %: phim %, phòng %, ghế %, vé %, chiếu lúc %, người soát %',
    p_label, r.movie_title, r.room_name, r.seat_label, r.ticket_type_name,
    to_char(r.show_start AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI'), v_by;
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

-- Ca 1, đúng: nhân viên cùng rạp soát vé thứ nhất
CALL pg_temp.expect_ok('nhân viên cùng rạp', pg_temp.ticket(1), pg_temp.staff('same'));

-- Ca 2, sai: quét lại vé vừa soát
CALL pg_temp.expect_error('ALREADY_CHECKED_IN', $sql$
  SELECT * FROM fn_check_in(pg_temp.ticket(1), pg_temp.staff('same'))
$sql$);

-- Ca 3, sai: nhân viên rạp khác
CALL pg_temp.expect_error('WRONG_CINEMA', $sql$
  SELECT * FROM fn_check_in(pg_temp.ticket(2), pg_temp.staff('other'))
$sql$);

-- Ca 4, sai: nhân viên đã nghỉ
UPDATE employee SET is_active = false WHERE employee_id = pg_temp.staff('same2');
CALL pg_temp.expect_error('EMPLOYEE_INACTIVE', $sql$
  SELECT * FROM fn_check_in(pg_temp.ticket(2), pg_temp.staff('same2'))
$sql$);

-- Ca 5, đúng: admin không thuộc rạp nào, soát được mọi rạp
CALL pg_temp.expect_ok('admin', pg_temp.ticket(3), pg_temp.staff('admin'));

-- Ca 6, sai: vé của suất còn hơn 1 tiếng nữa mới chiếu
CALL pg_temp.expect_error('TOO_EARLY', $sql$
  SELECT * FROM fn_check_in((
    SELECT t.ticket_code FROM ticket t
    JOIN booking b ON b.booking_id = t.booking_id
    JOIN showtime s ON s.showtime_id = t.showtime_id
    WHERE b.status = 'paid' AND s.start_time > now() + interval '1 hour'
    LIMIT 1
  ), pg_temp.staff('admin'))
$sql$);

-- Ca 7, sai: vé chưa soát của suất đã chiếu hơn 1 tiếng trước
CALL pg_temp.expect_error('TOO_LATE', $sql$
  SELECT * FROM fn_check_in((
    SELECT t.ticket_code FROM ticket t
    JOIN booking b ON b.booking_id = t.booking_id
    JOIN showtime s ON s.showtime_id = t.showtime_id
    WHERE b.status = 'paid' AND t.checked_in_at IS NULL AND s.start_time < now() - interval '1 hour'
    LIMIT 1
  ), pg_temp.staff('admin'))
$sql$);

-- Ca 8, sai: vé của đơn đã huỷ (suất bị rạp huỷ, đã hoàn tiền)
CALL pg_temp.expect_error('NOT_PAID', $sql$
  SELECT * FROM fn_check_in((
    SELECT t.ticket_code FROM ticket t
    JOIN booking b ON b.booking_id = t.booking_id
    WHERE b.status = 'cancelled'
    LIMIT 1
  ), pg_temp.staff('admin'))
$sql$);

-- Ca 9, sai: mã vé không tồn tại
CALL pg_temp.expect_error('TICKET_NOT_FOUND', $sql$
  SELECT * FROM fn_check_in('KHONGCOVE', pg_temp.staff('admin'))
$sql$);

ROLLBACK;
