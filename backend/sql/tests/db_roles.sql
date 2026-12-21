-- Thử phân quyền của 4 role: SET ROLE sang từng role rồi làm việc được phép và việc bị cấm
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Việc role được làm: chạy được, hoặc qua được kiểm quyền rồi mới dừng ở luật nghiệp vụ (RAISE)
CREATE PROCEDURE pg_temp.expect_ok(p_label text, p_sql text)
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
    RAISE NOTICE 'ĐÚNG  % được: %', current_user, p_label;
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'SAI   % bị chặn quyền: % (%)', current_user, p_label, SQLERRM;
    WHEN raise_exception THEN
      RAISE NOTICE 'ĐÚNG  % qua được kiểm quyền: %, dừng ở luật nghiệp vụ (%)', current_user, p_label, SQLERRM;
  END;
END $$;

-- Việc role bị cấm: phải ra lỗi thiếu quyền (42501)
CREATE PROCEDURE pg_temp.expect_denied(p_label text, p_sql text)
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'ĐÚNG  % bị chặn: % (%)', current_user, p_label, SQLERRM;
      RETURN;
    WHEN OTHERS THEN
      RAISE NOTICE 'SAI   % lỗi khác chứ không phải thiếu quyền: % (%)', current_user, p_label, SQLERRM;
      RETURN;
  END;
  RAISE NOTICE 'SAI   % làm được: %, lẽ ra phải bị chặn', current_user, p_label;
END $$;

-- Dữ liệu dùng chung: một suất rạp 1 còn bán, một ghế trống của suất đó, một vé đã có
CREATE TEMP TABLE fx AS
SELECT s.showtime_id,
       (SELECT se.seat_id
        FROM seat se
        WHERE se.room_id = s.room_id AND se.seat_type_id = 1
          AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.showtime_id = s.showtime_id AND t.seat_id = se.seat_id)
        ORDER BY se.seat_id
        LIMIT 1) AS seat_id,
       (SELECT ticket_id FROM ticket ORDER BY ticket_id LIMIT 1) AS ticket_id,
       (SELECT ticket_code FROM ticket ORDER BY ticket_id LIMIT 1) AS ticket_code,
       s.base_price
FROM showtime s
WHERE s.room_id = 1 AND s.status = 'scheduled' AND s.start_time > now() + interval '1 day'
ORDER BY s.start_time
LIMIT 1;
GRANT SELECT ON fx TO PUBLIC;
-- CALL không nhận subquery làm tham số nên lấy id vào biến psql rồi ghép vào câu lệnh
SELECT showtime_id AS fx_showtime FROM fx \gset

-- Khách: chỉ đọc danh mục và lịch chiếu
SET ROLE cinema_customer;
CALL pg_temp.expect_ok('xem phim', 'SELECT * FROM movie');
CALL pg_temp.expect_ok('xem lịch chiếu', 'SELECT * FROM showtime');
CALL pg_temp.expect_denied('xem đơn', 'SELECT * FROM booking');
CALL pg_temp.expect_denied('xem bảng khách', 'SELECT full_name FROM customer');
CALL pg_temp.expect_denied('tạo đơn thẳng vào bảng', 'INSERT INTO booking (booking_code, showtime_id, customer_id) VALUES (''RT1'', 1, 1)');
CALL pg_temp.expect_denied('gọi thanh toán', 'CALL sp_pay_booking(1, ''card'')');
CALL pg_temp.expect_denied('gọi báo giá', 'SELECT * FROM fn_quote_booking(1)');
CALL pg_temp.expect_denied('xem view doanh thu', 'SELECT * FROM v_ticket_revenue LIMIT 1');
RESET ROLE;

-- Nhân viên quầy: đọc đơn, vé; bán ở quầy; in vé, soát vé
SET ROLE cinema_staff;
CALL pg_temp.expect_ok('xem đơn và thanh toán', 'SELECT * FROM booking JOIN payment USING (booking_id) LIMIT 1');
CALL pg_temp.expect_ok('tra khách theo SĐT (tên, SĐT, điểm)', 'SELECT customer_id, full_name, phone, loyalty_points FROM customer WHERE phone = ''0912000001''');
CALL pg_temp.expect_denied('xem email khách', 'SELECT email FROM customer');
CALL pg_temp.expect_denied('xem mọi cột của khách (SELECT *)', 'SELECT * FROM customer');
CALL pg_temp.expect_denied('xem mật khẩu nhân viên', 'SELECT password_hash FROM employee');
CALL pg_temp.expect_ok('bán ở quầy: tạo đơn',
  'INSERT INTO booking (booking_code, showtime_id, employee_id) SELECT ''RTSTAFF1'', showtime_id, 3 FROM fx');
CALL pg_temp.expect_ok('bán ở quầy: tạo vé (trigger vé kiểm ghế, suất)',
  'INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
   SELECT ''RTSTAFFT01'', b.booking_id, fx.showtime_id, fx.seat_id, 1, fx.base_price
   FROM fx JOIN booking b ON b.booking_code = ''RTSTAFF1''');
CALL pg_temp.expect_ok('báo giá', 'SELECT * FROM fn_quote_booking((SELECT booking_id FROM booking WHERE booking_code = ''RTSTAFF1''))');
SELECT booking_id AS rt_booking FROM booking WHERE booking_code = 'RTSTAFF1' \gset
CALL pg_temp.expect_ok('thanh toán tiền mặt qua sp_pay_booking', 'CALL sp_pay_booking(' || :rt_booking || ', ''cash'')');
CALL pg_temp.expect_ok('in vé (ghi printed_at, printed_by)',
  'UPDATE ticket SET printed_at = now(), printed_by = 3 WHERE ticket_id = (SELECT ticket_id FROM fx)');
CALL pg_temp.expect_ok('soát vé qua fn_check_in', 'SELECT * FROM fn_check_in((SELECT ticket_code FROM fx), 3)');
CALL pg_temp.expect_denied('sửa giá vé', 'UPDATE ticket SET price = 0 WHERE ticket_id = (SELECT ticket_id FROM fx)');
CALL pg_temp.expect_denied('sửa thẳng thanh toán', 'UPDATE payment SET amount = 1 WHERE payment_id = 1');
CALL pg_temp.expect_denied('sửa thẳng điểm khách', 'UPDATE customer SET loyalty_points = 999 WHERE customer_id = 1');
CALL pg_temp.expect_denied('xoá vé', 'DELETE FROM ticket WHERE ticket_id = (SELECT ticket_id FROM fx)');
CALL pg_temp.expect_denied('thêm suất chiếu', 'INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price) VALUES (1, 1, ''2D'', ''subtitle'', ''2027-03-01 10:00+07'', ''2027-03-01 12:00+07'', 90000)');
CALL pg_temp.expect_denied('huỷ suất', 'CALL sp_cancel_showtime(' || :fx_showtime || ', 3, NULL)');
CALL pg_temp.expect_denied('xem view doanh thu', 'SELECT * FROM v_ticket_revenue LIMIT 1');
CALL pg_temp.expect_denied('chạy job dọn đơn', 'CALL sp_expire_pending_bookings(NULL)');
RESET ROLE;

-- Kiểm đơn bán ở quầy đã thành paid và có thanh toán
SELECT b.booking_code, b.status, b.total_amount, p.method, p.status AS payment_status
FROM booking b
JOIN payment p ON p.booking_id = b.booking_id
WHERE b.booking_code = 'RTSTAFF1';

-- Quản lý: mọi quyền của nhân viên, thêm xếp, sửa, huỷ suất và xem view báo cáo
SET ROLE cinema_manager;
CALL pg_temp.expect_ok('xem đơn (kế thừa từ nhân viên)', 'SELECT * FROM booking LIMIT 1');
CALL pg_temp.expect_ok('xem view doanh thu', 'SELECT * FROM v_ticket_revenue LIMIT 1');
CALL pg_temp.expect_ok('xem view lấp ghế', 'SELECT * FROM v_showtime_occupancy LIMIT 1');
CALL pg_temp.expect_ok('thêm suất chiếu (trigger tự tính giờ kết thúc)',
  'INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, base_price)
   VALUES (6, 1, ''2D'', ''subtitle'', ''2027-03-01 10:00+07'', 90000)');
CALL pg_temp.expect_ok('sửa giá suất',
  'UPDATE showtime SET base_price = 95000 WHERE room_id = 1 AND start_time = ''2027-03-01 10:00+07''');
CALL pg_temp.expect_ok('thêm suất trùng giờ (trigger chặn)',
  'INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, base_price)
   VALUES (6, 1, ''2D'', ''subtitle'', ''2027-03-01 11:00+07'', 90000)');
SELECT showtime_id AS rt_showtime FROM showtime WHERE room_id = 1 AND start_time = '2027-03-01 10:00+07' \gset
CALL pg_temp.expect_ok('huỷ suất qua sp_cancel_showtime', 'CALL sp_cancel_showtime(' || :rt_showtime || ', 2, NULL)');
CALL pg_temp.expect_denied('xoá suất', 'DELETE FROM showtime WHERE room_id = 1 AND start_time = ''2027-03-01 10:00+07''');
CALL pg_temp.expect_denied('sửa thẳng thanh toán', 'UPDATE payment SET status = ''refunded'' WHERE payment_id = 1');
CALL pg_temp.expect_denied('xem email khách', 'SELECT email FROM customer');
CALL pg_temp.expect_denied('sửa phim', 'UPDATE movie SET duration_min = 100 WHERE movie_id = 1');
CALL pg_temp.expect_denied('chạy job dọn đơn', 'CALL sp_expire_pending_bookings(NULL)');
RESET ROLE;

-- Admin: toàn quyền
SET ROLE cinema_admin;
CALL pg_temp.expect_ok('xem email khách', 'SELECT email FROM customer LIMIT 1');
CALL pg_temp.expect_ok('sửa phim', 'UPDATE movie SET description = ''thử quyền'' WHERE movie_id = 6');
CALL pg_temp.expect_ok('sửa thanh toán', 'UPDATE payment SET amount = amount WHERE payment_id = 1');
CALL pg_temp.expect_ok('thêm mã giảm giá',
  'INSERT INTO voucher (code, discount_type, discount_value, start_date, end_date) VALUES (''ROLETEST'', ''fixed'', 10000, now(), now() + interval ''1 day'')');
CALL pg_temp.expect_ok('chạy job dọn đơn', 'CALL sp_expire_pending_bookings(NULL)');
CALL pg_temp.expect_ok('xem view doanh thu', 'SELECT * FROM v_ticket_revenue LIMIT 1');
RESET ROLE;

ROLLBACK;
