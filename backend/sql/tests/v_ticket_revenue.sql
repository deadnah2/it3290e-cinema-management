-- Thử v_ticket_revenue trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Suất sắp chiếu, khách thử có 100 điểm
CREATE TEMP TABLE ctx AS
SELECT
  (SELECT showtime_id FROM showtime
   WHERE status = 'scheduled' AND start_time > now() + interval '1 hour'
   ORDER BY start_time LIMIT 1) AS showtime_id,
  (SELECT min(customer_id) FROM customer) AS customer_id;
UPDATE customer SET loyalty_points = 100 WHERE customer_id = (SELECT customer_id FROM ctx);

-- Tạo đơn chờ thanh toán gồm p_tickets vé giá p_price và p_products phần đồ ăn giá 50.000đ
CREATE FUNCTION pg_temp.new_booking(p_tickets int, p_price int, p_products int)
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
         (SELECT min(ticket_type_id) FROM ticket_type), p_price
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

-- Các đơn để thử: đơn có vé và đồ ăn, đơn chưa thanh toán, đơn một vé mời giá 0đ
CREATE TEMP TABLE bk (kind text, booking_id int);
INSERT INTO bk VALUES
  ('mixed', pg_temp.new_booking(2, 100000, 1)),
  ('pending', pg_temp.new_booking(1, 100000, 0)),
  ('free', pg_temp.new_booking(1, 0, 0));
-- Lấy id đơn theo tên, vì CALL không nhận câu SELECT con làm tham số
CREATE FUNCTION pg_temp.bk(p_kind text) RETURNS int
LANGUAGE sql AS $$
  SELECT booking_id FROM bk WHERE kind = p_kind
$$;
CALL sp_pay_booking(pg_temp.bk('mixed'), 'card', 'GIAM10', 30);
CALL sp_pay_booking(pg_temp.bk('free'), 'card');

-- Ca 1, đúng: 2 vé 100.000đ + đồ ăn 50.000đ = 250.000đ, GIAM10 giảm 25.000đ, trừ 30 điểm, trả 195.000đ
-- Mỗi vé 100.000 x 195/250 = 78.000đ, đồ ăn chịu phần còn lại 39.000đ
DO $$
DECLARE
  v_revenues numeric[];
  v_total    int;
BEGIN
  SELECT array_agg(v.revenue ORDER BY v.ticket_id), max(b.total_amount)
  INTO v_revenues, v_total
  FROM v_ticket_revenue v
  JOIN booking b ON b.booking_id = v.booking_id
  WHERE v.booking_id = pg_temp.bk('mixed');
  IF v_revenues = ARRAY[78000, 78000]::numeric[] THEN
    RAISE NOTICE 'ĐÚNG  đơn 2 vé và đồ ăn trả %: mỗi vé %, đồ ăn chịu %',
      v_total, round(v_revenues[1]), v_total - round(v_revenues[1] + v_revenues[2]);
  ELSE
    RAISE NOTICE 'SAI   đơn 2 vé và đồ ăn trả %: doanh thu vé %, mong 78000 mỗi vé', v_total, v_revenues;
  END IF;
END $$;

-- Ca 2, đúng: đơn chưa thanh toán không có trong view
DO $$
DECLARE
  v_rows int;
BEGIN
  SELECT count(*) INTO v_rows FROM v_ticket_revenue WHERE booking_id = pg_temp.bk('pending');
  IF v_rows = 0 THEN
    RAISE NOTICE 'ĐÚNG  đơn chưa thanh toán: không có dòng nào trong view';
  ELSE
    RAISE NOTICE 'SAI   đơn chưa thanh toán: có % dòng trong view', v_rows;
  END IF;
END $$;

-- Ca 3, đúng: vé mời 0đ, giá gốc cả đơn 0đ thì doanh thu 0 chứ không lỗi chia cho 0
DO $$
DECLARE
  v_rows    int;
  v_revenue numeric;
BEGIN
  SELECT count(*), max(revenue) INTO v_rows, v_revenue
  FROM v_ticket_revenue WHERE booking_id = pg_temp.bk('free');
  IF v_rows = 1 AND v_revenue = 0 THEN
    RAISE NOTICE 'ĐÚNG  vé mời 0đ: có trong view, doanh thu %', v_revenue;
  ELSE
    RAISE NOTICE 'SAI   vé mời 0đ: % dòng, doanh thu %', v_rows, v_revenue;
  END IF;
END $$;

-- Ca 4, đúng: đơn không có đồ ăn thì cộng doanh thu các vé rồi làm tròn phải bằng đúng số khách trả
-- In thêm số đơn bị lệch nếu làm tròn từng vé trước rồi mới cộng
DO $$
DECLARE
  v_bookings  int;
  v_sum_round int;
  v_round_sum int;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE x.sum_then_round <> x.total_amount),
         count(*) FILTER (WHERE x.round_then_sum <> x.total_amount)
  INTO v_bookings, v_sum_round, v_round_sum
  FROM (
    SELECT b.total_amount, round(sum(v.revenue)) AS sum_then_round, sum(round(v.revenue)) AS round_then_sum
    FROM v_ticket_revenue v
    JOIN booking b ON b.booking_id = v.booking_id
    WHERE NOT EXISTS (SELECT 1 FROM booking_product bp WHERE bp.booking_id = b.booking_id)
    GROUP BY b.booking_id, b.total_amount
  ) x;
  IF v_sum_round = 0 THEN
    RAISE NOTICE 'ĐÚNG  % đơn không đồ ăn: cộng rồi làm tròn khớp số khách trả cả % đơn (làm tròn từng vé rồi cộng thì lệch % đơn)',
      v_bookings, v_bookings, v_round_sum;
  ELSE
    RAISE NOTICE 'SAI   % đơn không đồ ăn: % đơn cộng rồi làm tròn vẫn lệch', v_bookings, v_sum_round;
  END IF;
END $$;

-- Ca 5, đúng: rạp huỷ suất thì vé của đơn đã thanh toán vẫn còn làm lịch sử nhưng ra khỏi view
DO $$
DECLARE
  v_showtime_id int;
  v_manager_id  int;
  v_count       int;
  v_tickets     int;
  v_rows        int;
BEGIN
  SELECT s.showtime_id, min(e.employee_id) INTO v_showtime_id, v_manager_id
  FROM ctx c
  JOIN showtime s ON s.showtime_id = c.showtime_id
  JOIN room r ON r.room_id = s.room_id
  JOIN employee e ON e.cinema_id = r.cinema_id AND e.role = 'manager'
  GROUP BY s.showtime_id;
  CALL sp_cancel_showtime(v_showtime_id, v_manager_id, v_count);

  SELECT count(*) INTO v_tickets FROM ticket WHERE booking_id = pg_temp.bk('mixed');
  SELECT count(*) INTO v_rows FROM v_ticket_revenue WHERE booking_id = pg_temp.bk('mixed');
  IF v_tickets = 2 AND v_rows = 0 THEN
    RAISE NOTICE 'ĐÚNG  suất bị huỷ: đơn còn % vé trong bảng ticket, % dòng trong view', v_tickets, v_rows;
  ELSE
    RAISE NOTICE 'SAI   suất bị huỷ: đơn còn % vé, % dòng trong view, mong 2 vé và 0 dòng', v_tickets, v_rows;
  END IF;
END $$;

ROLLBACK;
