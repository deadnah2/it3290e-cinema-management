-- Rạp huỷ một suất chiếu: đơn đã thanh toán được hoàn tiền và điểm, đơn đang chờ bị huỷ để trả ghế
-- Gọi bằng CALL sp_cancel_showtime(id suất, id nhân viên, NULL), số đơn bị huỷ trả về ở tham số OUT
CREATE PROCEDURE sp_cancel_showtime(
  p_showtime_id       int,
  p_employee_id       int,
  OUT cancelled_count int
)
LANGUAGE plpgsql AS $$
DECLARE
  v_status        showtime_status;
  v_end_time      timestamptz;
  v_cinema_id     int;
  v_emp_cinema_id int;
  v_emp_active    boolean;
  v_emp_role      employee_role;
BEGIN
  -- Khóa suất: ai đang tạo đơn cho suất này thì huỷ phải chờ họ xong, ai tạo đơn sau thì phải chờ huỷ xong
  SELECT s.status, s.end_time, r.cinema_id
  INTO v_status, v_end_time, v_cinema_id
  FROM showtime s
  JOIN room r ON r.room_id = s.room_id
  WHERE s.showtime_id = p_showtime_id
  FOR UPDATE OF s;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHOWTIME_NOT_FOUND: Không có suất %', p_showtime_id;
  END IF;

  SELECT e.cinema_id, e.is_active, e.role INTO v_emp_cinema_id, v_emp_active, v_emp_role
  FROM employee e
  WHERE e.employee_id = p_employee_id;
  IF NOT FOUND OR NOT v_emp_active THEN
    RAISE EXCEPTION 'EMPLOYEE_INACTIVE: Nhân viên % không còn làm việc', p_employee_id;
  END IF;
  -- Nhân viên bán vé, soát vé không được huỷ suất
  IF v_emp_role = 'staff' THEN
    RAISE EXCEPTION 'NOT_ALLOWED: Chỉ quản lý rạp hoặc admin được huỷ suất';
  END IF;
  -- Admin không thuộc rạp nào (cinema_id NULL) nên huỷ được suất ở mọi rạp
  IF v_emp_cinema_id IS NOT NULL AND v_emp_cinema_id <> v_cinema_id THEN
    RAISE EXCEPTION 'WRONG_CINEMA: Suất của rạp khác, nhân viên rạp này không huỷ được';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'ALREADY_CANCELLED: Suất này đã huỷ trước đó';
  END IF;
  -- Suất đang chiếu dở vẫn huỷ được, ví dụ máy chiếu hỏng giữa chừng
  IF now() >= v_end_time THEN
    RAISE EXCEPTION 'SHOWTIME_ENDED: Suất đã kết thúc lúc %',
      to_char(v_end_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;

  UPDATE showtime SET status = 'cancelled' WHERE showtime_id = p_showtime_id;

  -- Khóa hết đơn của suất trước khi xử lý: đơn đang thanh toán dở thì chờ nó xong rồi đọc trạng thái mới nhất
  PERFORM 1 FROM booking
  WHERE showtime_id = p_showtime_id AND status IN ('pending', 'paid')
  ORDER BY booking_id
  FOR UPDATE;

  -- Khóa khách theo thứ tự id: hai suất có chung khách bị huỷ cùng lúc thì không khóa chéo nhau
  PERFORM 1 FROM customer
  WHERE customer_id IN (
    SELECT b.customer_id FROM booking b
    WHERE b.showtime_id = p_showtime_id AND b.status = 'paid'
  )
  ORDER BY customer_id
  FOR UPDATE;

  -- Đơn đã thanh toán: hoàn tiền
  UPDATE payment p
  SET status = 'refunded', refunded_at = now()
  FROM booking b
  WHERE p.booking_id = b.booking_id
    AND b.showtime_id = p_showtime_id AND b.status = 'paid' AND p.status = 'success';

  -- Trả lại điểm đã dùng, thu lại điểm đã cộng, khách đã tiêu số điểm được cộng thì về 0 chứ không âm
  UPDATE customer c
  SET loyalty_points = GREATEST(c.loyalty_points + x.used - x.earned, 0)
  FROM (
    SELECT b.customer_id, sum(b.points_used) AS used, sum(b.points_earned) AS earned
    FROM booking b
    WHERE b.showtime_id = p_showtime_id AND b.status = 'paid' AND b.customer_id IS NOT NULL
    GROUP BY b.customer_id
  ) x
  WHERE c.customer_id = x.customer_id;

  -- Đơn đang chờ: vé chỉ là giữ chỗ, chưa trả tiền nên xoá. Vé của đơn đã thanh toán giữ lại làm lịch sử
  DELETE FROM ticket t
  USING booking b
  WHERE t.booking_id = b.booking_id
    AND b.showtime_id = p_showtime_id AND b.status = 'pending';

  UPDATE booking
  SET status = 'cancelled'
  WHERE showtime_id = p_showtime_id AND status IN ('pending', 'paid');
  GET DIAGNOSTICS cancelled_count = ROW_COUNT;
END $$;
