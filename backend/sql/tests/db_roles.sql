-- Thử phân quyền của 2 role: SET ROLE sang từng role rồi làm việc được phép và việc bị cấm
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

-- Một đơn đã trả tiền mặt ở suất trên (tạo bằng tài khoản chủ), để quản lý huỷ suất thì phải hoàn tiền
INSERT INTO booking (booking_code, showtime_id, employee_id) SELECT 'RTPAID01', showtime_id, 3 FROM fx;
INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
SELECT 'RTPAIDT001', b.booking_id, fx.showtime_id, fx.seat_id, 1, fx.base_price
FROM fx JOIN booking b ON b.booking_code = 'RTPAID01';
-- CALL không nhận subquery làm tham số nên lấy id vào biến psql rồi ghép vào câu lệnh
SELECT booking_id AS rt_booking FROM booking WHERE booking_code = 'RTPAID01' \gset
SELECT showtime_id AS fx_showtime FROM fx \gset
CALL sp_pay_booking(:rt_booking, 'cash');

-- Quản lý: xem báo cáo, tra đơn; xếp, huỷ suất; lo phòng, ghế, tài khoản nhân viên; không bán, in, soát vé
SET ROLE cinema_manager;
CALL pg_temp.expect_ok('xem đơn và thanh toán', 'SELECT * FROM booking JOIN payment USING (booking_id) LIMIT 1');
CALL pg_temp.expect_ok('xem view doanh thu', 'SELECT * FROM v_ticket_revenue LIMIT 1');
CALL pg_temp.expect_ok('xem view lấp ghế', 'SELECT * FROM v_showtime_occupancy LIMIT 1');
CALL pg_temp.expect_ok('tra khách theo SĐT (tên, SĐT, điểm)', 'SELECT customer_id, full_name, phone, loyalty_points FROM customer WHERE phone = ''0912000001''');
CALL pg_temp.expect_ok('xem email, SĐT nhân viên', 'SELECT full_name, email, phone FROM employee');
CALL pg_temp.expect_ok('thêm suất chiếu (trigger tự tính giờ kết thúc)',
  'INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, base_price)
   VALUES (6, 1, ''2D'', ''subtitle'', ''2027-03-01 10:00+07'', 90000)');
CALL pg_temp.expect_ok('sửa giá suất',
  'UPDATE showtime SET base_price = 95000 WHERE room_id = 1 AND start_time = ''2027-03-01 10:00+07''');
CALL pg_temp.expect_ok('thêm suất trùng giờ (trigger chặn)',
  'INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, base_price)
   VALUES (6, 1, ''2D'', ''subtitle'', ''2027-03-01 11:00+07'', 90000)');
CALL pg_temp.expect_ok('huỷ suất có đơn đã trả qua sp_cancel_showtime (hoàn tiền bằng quyền của chủ thủ tục)',
  'CALL sp_cancel_showtime(' || :fx_showtime || ', 2, NULL)');
CALL pg_temp.expect_ok('tạo phòng', 'INSERT INTO room (cinema_id, name, room_type) VALUES (1, ''RT1'', ''2D'')');
CALL pg_temp.expect_ok('thêm ghế cho phòng',
  'INSERT INTO seat (room_id, seat_type_id, seat_row, seat_number) SELECT room_id, 1, ''A'', 1 FROM room WHERE name = ''RT1''');
CALL pg_temp.expect_ok('đánh dấu ghế hỏng', 'UPDATE seat SET is_active = false WHERE room_id = (SELECT room_id FROM room WHERE name = ''RT1'')');
CALL pg_temp.expect_ok('tạo tài khoản nhân viên',
  'INSERT INTO employee (cinema_id, full_name, email, password_hash, role, hired_date) VALUES (1, ''RT'', ''rt@role.test'', ''x'', ''staff'', current_date)');
CALL pg_temp.expect_ok('cho nhân viên nghỉ việc', 'UPDATE employee SET is_active = false WHERE email = ''rt@role.test''');
CALL pg_temp.expect_denied('xem email khách', 'SELECT email FROM customer');
CALL pg_temp.expect_denied('xem mọi cột của khách (SELECT *)', 'SELECT * FROM customer');
CALL pg_temp.expect_denied('đọc mật khẩu nhân viên', 'SELECT password_hash FROM employee');
CALL pg_temp.expect_denied('đổi rạp của nhân viên', 'UPDATE employee SET cinema_id = 2 WHERE email = ''rt@role.test''');
CALL pg_temp.expect_denied('bán vé: tạo đơn thẳng vào bảng',
  'INSERT INTO booking (booking_code, showtime_id, employee_id) SELECT ''RTMGR01'', showtime_id, 2 FROM fx');
CALL pg_temp.expect_denied('gọi báo giá', 'SELECT * FROM fn_quote_booking(' || :rt_booking || ')');
CALL pg_temp.expect_denied('gọi thanh toán', 'CALL sp_pay_booking(' || :rt_booking || ', ''cash'')');
CALL pg_temp.expect_denied('in vé', 'UPDATE ticket SET printed_at = now(), printed_by = 2 WHERE ticket_id = (SELECT ticket_id FROM fx)');
CALL pg_temp.expect_denied('soát vé', 'SELECT * FROM fn_check_in((SELECT ticket_code FROM fx), 2)');
CALL pg_temp.expect_denied('sửa thẳng thanh toán', 'UPDATE payment SET status = ''refunded'' WHERE payment_id = 1');
CALL pg_temp.expect_denied('sửa thẳng điểm khách', 'UPDATE customer SET loyalty_points = 999 WHERE customer_id = 1');
CALL pg_temp.expect_denied('xoá suất', 'DELETE FROM showtime WHERE room_id = 1 AND start_time = ''2027-03-01 10:00+07''');
CALL pg_temp.expect_denied('xoá ghế', 'DELETE FROM seat WHERE room_id = (SELECT room_id FROM room WHERE name = ''RT1'')');
CALL pg_temp.expect_denied('xoá nhân viên', 'DELETE FROM employee WHERE email = ''rt@role.test''');
CALL pg_temp.expect_denied('sửa phim', 'UPDATE movie SET duration_min = 100 WHERE movie_id = 1');
CALL pg_temp.expect_denied('chạy job dọn đơn', 'CALL sp_expire_pending_bookings(NULL)');
RESET ROLE;

-- Đơn đã trả của suất quản lý vừa huỷ: thanh toán phải thành refunded dù quản lý không có quyền sửa payment
SELECT b.booking_code, b.status, p.method, p.status AS payment_status, p.refunded_at IS NOT NULL AS da_hoan
FROM booking b
JOIN payment p ON p.booking_id = b.booking_id
WHERE b.booking_code = 'RTPAID01';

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
