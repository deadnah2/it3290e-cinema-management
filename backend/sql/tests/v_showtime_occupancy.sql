-- Thử v_showtime_occupancy trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất sắp chiếu chưa bán vé nào, và một khách
CREATE TEMP TABLE ctx AS
SELECT
  (SELECT s.showtime_id FROM showtime s
   WHERE s.status = 'scheduled' AND s.start_time > now() + interval '1 hour'
     AND NOT EXISTS (SELECT 1 FROM ticket t WHERE t.showtime_id = s.showtime_id)
   ORDER BY s.start_time LIMIT 1) AS showtime_id,
  (SELECT min(customer_id) FROM customer) AS customer_id;

-- Tạo đơn chờ thanh toán gồm p_tickets vé giá 100.000đ
CREATE FUNCTION pg_temp.new_booking(p_tickets int)
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  v_booking_id int;
BEGIN
  INSERT INTO booking (booking_code, showtime_id, customer_id)
  SELECT substr(md5(random()::text), 1, 10), c.showtime_id, c.customer_id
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

-- In một dòng của view cho suất thử, so với số mong đợi
CREATE PROCEDURE pg_temp.expect_row(p_label text, p_sold int, p_checked_in int)
LANGUAGE plpgsql AS $$
DECLARE
  o record;
BEGIN
  SELECT * INTO o FROM v_showtime_occupancy WHERE showtime_id = (SELECT showtime_id FROM ctx);
  IF o.sold_count = p_sold AND o.checked_in_count = p_checked_in
     AND o.occupancy_rate = 100.0 * p_sold / o.seat_count THEN
    RAISE NOTICE 'ĐÚNG  %: % ghế, bán % vé, % vé đã vào cửa, lấp %',
      p_label, o.seat_count, o.sold_count, o.checked_in_count, round(o.occupancy_rate, 2) || '%';
  ELSE
    RAISE NOTICE 'SAI   %: % ghế, bán % vé, % vé đã vào cửa, lấp %, mong bán % và % vào cửa',
      p_label, o.seat_count, o.sold_count, o.checked_in_count, o.occupancy_rate, p_sold, p_checked_in;
  END IF;
END $$;

-- Ca 1, đúng: suất chưa bán vé nào
CALL pg_temp.expect_row('suất chưa bán', 0, 0);

-- Ca 2, đúng: đơn 3 vé đã thanh toán được đếm, đơn 2 vé đang chờ thì không
CREATE TEMP TABLE bk AS
SELECT pg_temp.new_booking(3) AS paid_id, pg_temp.new_booking(2) AS pending_id;
DO $$
DECLARE
  v_booking_id int;
BEGIN
  SELECT paid_id INTO v_booking_id FROM bk;
  CALL sp_pay_booking(v_booking_id, 'card');
END $$;
CALL pg_temp.expect_row('3 vé đã trả, 2 vé đang chờ', 3, 0);

-- Ca 3, đúng: một vé đã vào cửa. Suất thử chưa tới giờ mở cửa soát nên đánh dấu thẳng
UPDATE ticket
SET checked_in_at = now(),
    checked_in_by = (SELECT min(employee_id) FROM employee WHERE role = 'admin')
WHERE ticket_id = (SELECT min(ticket_id) FROM ticket WHERE booking_id = (SELECT paid_id FROM bk));
CALL pg_temp.expect_row('soát 1 vé', 3, 1);

-- Ca 4, đúng: số vé bán của mọi suất khớp số dòng của v_ticket_revenue, không suất nào lấp quá 100%
DO $$
DECLARE
  v_showtimes int;
  v_mismatch  int;
  v_over      int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE o.sold_count <> (SELECT count(*) FROM v_ticket_revenue v WHERE v.showtime_id = o.showtime_id)),
         count(*) FILTER (WHERE o.occupancy_rate > 100)
  INTO v_showtimes, v_mismatch, v_over
  FROM v_showtime_occupancy o;
  IF v_mismatch = 0 AND v_over = 0 THEN
    RAISE NOTICE 'ĐÚNG  % suất: số vé bán khớp v_ticket_revenue, không suất nào lấp quá 100%%', v_showtimes;
  ELSE
    RAISE NOTICE 'SAI   % suất: % suất lệch v_ticket_revenue, % suất lấp quá 100%%', v_showtimes, v_mismatch, v_over;
  END IF;
END $$;

-- Ca 5, đúng: rạp huỷ suất thì suất ra khỏi view
DO $$
DECLARE
  v_showtime_id int;
  v_manager_id  int;
  v_count       int;
  v_rows        int;
BEGIN
  SELECT s.showtime_id, min(e.employee_id) INTO v_showtime_id, v_manager_id
  FROM ctx c
  JOIN showtime s ON s.showtime_id = c.showtime_id
  JOIN room r ON r.room_id = s.room_id
  JOIN employee e ON e.cinema_id = r.cinema_id AND e.role = 'manager'
  GROUP BY s.showtime_id;
  CALL sp_cancel_showtime(v_showtime_id, v_manager_id, v_count);

  SELECT count(*) INTO v_rows FROM v_showtime_occupancy WHERE showtime_id = v_showtime_id;
  IF v_rows = 0 THEN
    RAISE NOTICE 'ĐÚNG  suất bị huỷ: không còn trong view';
  ELSE
    RAISE NOTICE 'SAI   suất bị huỷ: vẫn còn % dòng trong view', v_rows;
  END IF;
END $$;

ROLLBACK;
