-- Thử sp_expire_pending_bookings trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất sắp chiếu và một khách
CREATE TEMP TABLE ctx AS
SELECT
  (SELECT showtime_id FROM showtime
   WHERE status = 'scheduled' AND start_time > now() + interval '1 hour'
   ORDER BY start_time LIMIT 1) AS showtime_id,
  (SELECT min(customer_id) FROM customer) AS customer_id;

-- Tạo đơn chờ thanh toán gồm p_tickets vé giá 100.000đ, tạo lúc p_created_at
CREATE FUNCTION pg_temp.new_booking(p_tickets int, p_created_at timestamptz)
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
  RETURN v_booking_id;
END $$;

-- Các đơn để thử: hai đơn đã quá 10 phút, một đơn mới 9 phút, một đơn đã thanh toán từ 1 tiếng trước
CREATE TEMP TABLE bk (kind text, booking_id int);
INSERT INTO bk VALUES
  ('expired_11m', pg_temp.new_booking(2, now() - interval '11 minutes')),
  ('expired_30m', pg_temp.new_booking(1, now() - interval '30 minutes')),
  ('fresh_9m', pg_temp.new_booking(1, now() - interval '9 minutes')),
  ('paid', pg_temp.new_booking(1, now()));
-- Lấy id đơn theo tên, vì CALL không nhận câu SELECT con làm tham số
CREATE FUNCTION pg_temp.bk(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT booking_id FROM bk WHERE kind = p_kind
$$;
CALL sp_pay_booking(pg_temp.bk('paid'), 'card');
UPDATE booking SET created_at = now() - interval '1 hour' WHERE booking_id = pg_temp.bk('paid');

-- Ghế của đơn quá hạn 11 phút, để thử bán lại sau khi dọn
CREATE TEMP TABLE freed_seat AS
SELECT min(seat_id) AS seat_id FROM ticket WHERE booking_id = (SELECT booking_id FROM bk WHERE kind = 'expired_11m');

-- Dọn đơn, mong đúng số đơn đã dọn
CREATE PROCEDURE pg_temp.expect_expire(p_label text, p_expected int)
LANGUAGE plpgsql AS $$
DECLARE
  v_count int;
BEGIN
  CALL sp_expire_pending_bookings(v_count);
  IF v_count = p_expected THEN
    RAISE NOTICE 'ĐÚNG  %: dọn % đơn', p_label, v_count;
  ELSE
    RAISE NOTICE 'SAI   %: dọn % đơn, mong % đơn', p_label, v_count, p_expected;
  END IF;
END $$;

-- So trạng thái một đơn và số vé còn lại
CREATE PROCEDURE pg_temp.expect_state(p_label text, p_kind text, p_status text, p_tickets int)
LANGUAGE plpgsql AS $$
DECLARE
  v_status  text;
  v_tickets int;
BEGIN
  SELECT b.status::text, (SELECT count(*) FROM ticket t WHERE t.booking_id = b.booking_id)
  INTO v_status, v_tickets
  FROM booking b
  WHERE b.booking_id = (SELECT booking_id FROM bk WHERE kind = p_kind);
  IF v_status = p_status AND v_tickets = p_tickets THEN
    RAISE NOTICE 'ĐÚNG  %: đơn %, còn % vé', p_label, v_status, v_tickets;
  ELSE
    RAISE NOTICE 'SAI   %: đơn %, còn % vé, mong % và % vé', p_label, v_status, v_tickets, p_status, p_tickets;
  END IF;
END $$;

-- Ca 1, đúng: dọn 2 đơn quá hạn (dữ liệu mẫu không có đơn chờ nào khác)
CALL pg_temp.expect_expire('lần chạy đầu', 2);

-- Ca 2, 3: hai đơn quá hạn bị huỷ, vé bị xoá
CALL pg_temp.expect_state('đơn tạo 11 phút trước', 'expired_11m', 'cancelled', 0);
CALL pg_temp.expect_state('đơn tạo 30 phút trước', 'expired_30m', 'cancelled', 0);

-- Ca 4: đơn mới 9 phút còn trong hạn, giữ nguyên
CALL pg_temp.expect_state('đơn tạo 9 phút trước', 'fresh_9m', 'pending', 1);

-- Ca 5: đơn đã thanh toán dù tạo từ lâu cũng không bị đụng
CALL pg_temp.expect_state('đơn đã thanh toán', 'paid', 'paid', 1);

-- Ca 6, đúng: chạy lại ngay thì không còn gì để dọn
CALL pg_temp.expect_expire('chạy lại', 0);

-- Ca 7, đúng: ghế của đơn vừa dọn bán được cho người khác
DO $$
DECLARE
  v_booking_id int;
BEGIN
  INSERT INTO booking (booking_code, showtime_id, customer_id)
  SELECT substr(md5(random()::text), 1, 10), showtime_id, customer_id FROM ctx
  RETURNING booking_id INTO v_booking_id;
  INSERT INTO ticket (ticket_code, booking_id, showtime_id, seat_id, ticket_type_id, price)
  SELECT substr(md5(random()::text), 1, 12), v_booking_id, c.showtime_id, f.seat_id,
         (SELECT min(ticket_type_id) FROM ticket_type), 100000
  FROM ctx c, freed_seat f;
  RAISE NOTICE 'ĐÚNG  ghế % của đơn vừa dọn đã bán lại được',
    (SELECT se.seat_row || se.seat_number FROM seat se JOIN freed_seat f ON f.seat_id = se.seat_id);
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'SAI   ghế vẫn bị giữ: %', SQLERRM;
END $$;

ROLLBACK;
