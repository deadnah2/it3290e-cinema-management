-- Thử trg_ticket_before_insert trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Tạo một đơn chờ thanh toán cho suất p_showtime_id, trả về booking_id
CREATE FUNCTION pg_temp.new_booking(p_showtime_id int) RETURNS int
LANGUAGE sql AS $$
  INSERT INTO booking (booking_code, showtime_id, customer_id)
  VALUES (substr(md5(random()::text), 1, 10), p_showtime_id, (SELECT min(customer_id) FROM customer))
  RETURNING booking_id
$$;

-- Ba suất để thử, mỗi suất một đơn chờ thanh toán: sắp chiếu, đã huỷ, đã chiếu
CREATE TEMP TABLE ctx AS
SELECT kind, showtime_id, room_id, start_time, pg_temp.new_booking(showtime_id) AS booking_id
FROM (
  (SELECT 'upcoming' AS kind, showtime_id, room_id, start_time FROM showtime
   WHERE status = 'scheduled' AND start_time > now() + interval '1 hour'
   ORDER BY start_time LIMIT 1)
  UNION ALL
  (SELECT 'cancelled', showtime_id, room_id, start_time FROM showtime
   WHERE status = 'cancelled' LIMIT 1)
  UNION ALL
  (SELECT 'past', showtime_id, room_id, start_time FROM showtime
   WHERE status = 'scheduled' AND start_time < now()
   ORDER BY start_time DESC LIMIT 1)
) x;

-- Ghế thường còn trống trong phòng của suất p_kind
CREATE FUNCTION pg_temp.free_seat(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT se.seat_id
  FROM seat se
  JOIN seat_type st USING (seat_type_id)
  JOIN ctx c ON c.room_id = se.room_id
  WHERE c.kind = p_kind AND se.is_active AND NOT st.is_couple
    AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.showtime_id = c.showtime_id AND t.seat_id = se.seat_id)
  ORDER BY se.seat_id
  LIMIT 1
$$;

-- Một ghế ở phòng khác phòng của suất p_kind
CREATE FUNCTION pg_temp.other_room_seat(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT min(seat_id) FROM seat WHERE room_id <> (SELECT room_id FROM ctx WHERE kind = p_kind)
$$;

-- Bán một vé ghế p_seat_id vào đơn của suất p_kind, p_showtime_id để thử suất không tồn tại
CREATE FUNCTION pg_temp.sell(p_kind text, p_seat_id int, p_showtime_id int DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
  SELECT substr(md5(random()::text), 1, 12), c.booking_id, COALESCE(p_showtime_id, c.showtime_id),
         p_seat_id, (SELECT min(ticket_type_id) FROM ticket_type), 90000
  FROM ctx c
  WHERE c.kind = p_kind
$$;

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

-- Ca 1, đúng: bán ghế trống cho suất sắp chiếu
DO $$
DECLARE
  v_seat int := pg_temp.free_seat('upcoming');
BEGIN
  PERFORM pg_temp.sell('upcoming', v_seat);
  RAISE NOTICE 'ĐÚNG  bán được ghế % cho suất %',
    (SELECT seat_row || seat_number FROM seat WHERE seat_id = v_seat),
    (SELECT to_char(start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') FROM ctx WHERE kind = 'upcoming');
END $$;

-- Ca 2, sai: ghế ở phòng khác
CALL pg_temp.expect_error('SEAT_NOT_IN_ROOM', $sql$
  SELECT pg_temp.sell('upcoming', pg_temp.other_room_seat('upcoming'))
$sql$);

-- Ca 3, sai: ghế đang hỏng
CREATE TEMP TABLE broken AS SELECT pg_temp.free_seat('upcoming') AS seat_id;
UPDATE seat SET is_active = false WHERE seat_id = (SELECT seat_id FROM broken);
CALL pg_temp.expect_error('SEAT_INACTIVE', $sql$
  SELECT pg_temp.sell('upcoming', (SELECT seat_id FROM broken))
$sql$);

-- Ca 4, sai: suất đã huỷ
CALL pg_temp.expect_error('SHOWTIME_CLOSED', $sql$
  SELECT pg_temp.sell('cancelled', pg_temp.free_seat('cancelled'))
$sql$);

-- Ca 5, sai: suất đã bắt đầu
CALL pg_temp.expect_error('SHOWTIME_CLOSED', $sql$
  SELECT pg_temp.sell('past', pg_temp.free_seat('past'))
$sql$);

-- Ca 6, sai: ghế không tồn tại
CALL pg_temp.expect_error('SEAT_NOT_FOUND', $sql$
  SELECT pg_temp.sell('upcoming', 99999)
$sql$);

-- Ca 7, sai: suất không tồn tại
CALL pg_temp.expect_error('SHOWTIME_NOT_FOUND', $sql$
  SELECT pg_temp.sell('upcoming', pg_temp.free_seat('upcoming'), 99999)
$sql$);

ROLLBACK;
