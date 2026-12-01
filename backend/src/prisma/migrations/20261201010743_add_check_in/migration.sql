-- Soát vé ở cửa phòng chiếu: kiểm tra vé, nhân viên, giờ vào cửa, rồi đánh dấu vé đã vào
-- Trả về phim, phòng, ghế, loại vé để nhân viên đối chiếu, vé HSSV hay trẻ em thì kiểm thẻ
CREATE FUNCTION fn_check_in(p_ticket_code varchar, p_employee_id int)
RETURNS TABLE (
  movie_title      varchar,
  room_name        varchar,
  seat_label       varchar,
  ticket_type_name varchar,
  show_start       timestamptz
)
LANGUAGE plpgsql AS $$
DECLARE
  v_ticket_id      int;
  v_booking_status booking_status;
  v_cinema_id      int;
  v_emp_cinema_id  int;
  v_emp_active     boolean;
  v_checked_at     timestamptz;
BEGIN
  SELECT t.ticket_id, b.status, r.cinema_id,
         m.title, r.name, se.seat_row || se.seat_number, tt.name, s.start_time
  INTO v_ticket_id, v_booking_status, v_cinema_id,
       movie_title, room_name, seat_label, ticket_type_name, show_start
  FROM ticket t
  JOIN booking b      ON b.booking_id = t.booking_id
  JOIN showtime s     ON s.showtime_id = t.showtime_id
  JOIN room r         ON r.room_id = s.room_id
  JOIN movie m        ON m.movie_id = s.movie_id
  JOIN seat se        ON se.seat_id = t.seat_id
  JOIN ticket_type tt ON tt.ticket_type_id = t.ticket_type_id
  WHERE t.ticket_code = p_ticket_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TICKET_NOT_FOUND: Không có vé %', p_ticket_code;
  END IF;
  IF v_booking_status <> 'paid' THEN
    RAISE EXCEPTION 'NOT_PAID: Đơn của vé đang ở trạng thái %', v_booking_status;
  END IF;

  SELECT e.cinema_id, e.is_active INTO v_emp_cinema_id, v_emp_active
  FROM employee e
  WHERE e.employee_id = p_employee_id;
  IF NOT FOUND OR NOT v_emp_active THEN
    RAISE EXCEPTION 'EMPLOYEE_INACTIVE: Nhân viên % không còn làm việc', p_employee_id;
  END IF;
  -- Admin không thuộc rạp nào (cinema_id NULL) nên soát được ở mọi rạp
  IF v_emp_cinema_id IS NOT NULL AND v_emp_cinema_id <> v_cinema_id THEN
    RAISE EXCEPTION 'WRONG_CINEMA: Vé của rạp khác, nhân viên rạp này không soát được';
  END IF;

  -- Vào cửa từ 30 phút trước đến 30 phút sau giờ chiếu
  IF now() < show_start - interval '30 minutes' THEN
    RAISE EXCEPTION 'TOO_EARLY: Mở cửa soát vé từ %',
      to_char((show_start - interval '30 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;
  IF now() > show_start + interval '30 minutes' THEN
    RAISE EXCEPTION 'TOO_LATE: Đã đóng cửa soát vé lúc %',
      to_char((show_start + interval '30 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;

  -- Chỉ cập nhật vé chưa soát: hai nhân viên quét cùng một vé cùng lúc thì người sau không cập nhật được dòng nào
  UPDATE ticket t
  SET checked_in_at = now(), checked_in_by = p_employee_id
  WHERE t.ticket_id = v_ticket_id AND t.checked_in_at IS NULL;
  IF NOT FOUND THEN
    SELECT t.checked_in_at INTO v_checked_at
    FROM ticket t
    WHERE t.ticket_id = v_ticket_id;
    RAISE EXCEPTION 'ALREADY_CHECKED_IN: Vé đã soát lúc %',
      to_char(v_checked_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;

  RETURN NEXT;
END $$;
