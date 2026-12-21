-- Các câu đo ở Bước 5, đúng câu SQL service gửi xuống, tham số viết thẳng
-- Chạy sau npm run db:big-data: psql -U postgres -d it3290e -f sql/perf/explain-queries.sql
-- Quản lý: rạp 1, tháng 11/2026. Admin: cả hai rạp, cả năm 2025

-- Q1 revenue: doanh thu theo ngày, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
WITH paid AS (
  SELECT b.booking_id, v.start_time, b.total_amount, count(*) AS ticket_count, sum(v.revenue) AS ticket_revenue
  FROM v_ticket_revenue v
  JOIN booking b ON b.booking_id = v.booking_id
  WHERE v.start_time >= '2026-11-01 00:00+07' AND v.start_time < '2026-12-01 00:00+07'
    AND (1::int IS NULL OR v.cinema_id = 1)
  GROUP BY b.booking_id, v.start_time
),
periods AS (
  SELECT to_char(d, 'YYYY-MM-DD') AS period
  FROM generate_series(date_trunc('day', '2026-11-01'::timestamp), '2026-11-30'::timestamp, '1 day'::interval) d
)
SELECT pe.period, count(pa.booking_id)::int, COALESCE(sum(pa.ticket_count), 0)::int,
       COALESCE(round(sum(pa.ticket_revenue)), 0)::bigint,
       COALESCE(sum(pa.total_amount) - round(sum(pa.ticket_revenue)), 0)::bigint,
       COALESCE(sum(pa.total_amount), 0)::bigint
FROM periods pe
LEFT JOIN paid pa ON to_char(pa.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') = pe.period
GROUP BY pe.period
ORDER BY pe.period;

-- Q2 revenue admin: doanh thu theo tháng, cả hai rạp, cả năm 2025
EXPLAIN (ANALYZE, BUFFERS)
WITH paid AS (
  SELECT b.booking_id, v.start_time, b.total_amount, count(*) AS ticket_count, sum(v.revenue) AS ticket_revenue
  FROM v_ticket_revenue v
  JOIN booking b ON b.booking_id = v.booking_id
  WHERE v.start_time >= '2025-01-01 00:00+07' AND v.start_time < '2026-01-01 00:00+07'
    AND (NULL::int IS NULL OR v.cinema_id = NULL)
  GROUP BY b.booking_id, v.start_time
),
periods AS (
  SELECT to_char(d, 'YYYY-MM') AS period
  FROM generate_series(date_trunc('month', '2025-01-01'::timestamp), '2025-12-31'::timestamp, '1 month'::interval) d
)
SELECT pe.period, count(pa.booking_id)::int, COALESCE(sum(pa.ticket_count), 0)::int,
       COALESCE(round(sum(pa.ticket_revenue)), 0)::bigint,
       COALESCE(sum(pa.total_amount) - round(sum(pa.ticket_revenue)), 0)::bigint,
       COALESCE(sum(pa.total_amount), 0)::bigint
FROM periods pe
LEFT JOIN paid pa ON to_char(pa.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') = pe.period
GROUP BY pe.period
ORDER BY pe.period;

-- Q3 top-products: đồ ăn bán chạy, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.product_id, p.name, p.category, sum(bp.quantity)::int AS quantity, sum(bp.quantity * bp.unit_price)::bigint AS amount
FROM booking_product bp
JOIN product p  ON p.product_id = bp.product_id
JOIN booking b  ON b.booking_id = bp.booking_id
JOIN showtime s ON s.showtime_id = b.showtime_id
JOIN room r     ON r.room_id = s.room_id
WHERE b.status = 'paid'
  AND s.start_time >= '2026-11-01 00:00+07' AND s.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR r.cinema_id = 1)
GROUP BY p.product_id
ORDER BY quantity DESC, amount DESC, p.product_id;

-- Q4 occupancy: lấp ghế từng suất, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT o.showtime_id, o.start_time, m.movie_id, m.title, c.cinema_id, c.name, r.name,
       o.seat_count, o.sold_count, o.checked_in_count, round(o.occupancy_rate, 1)::float
FROM v_showtime_occupancy o
JOIN movie m  ON m.movie_id = o.movie_id
JOIN room r   ON r.room_id = o.room_id
JOIN cinema c ON c.cinema_id = o.cinema_id
WHERE o.start_time >= '2026-11-01 00:00+07' AND o.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR o.cinema_id = 1)
ORDER BY o.start_time, o.room_id;

-- Q5 top-movies: phim doanh thu cao, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT m.movie_id, m.title, count(*)::int AS ticket_count, round(sum(v.revenue))::bigint AS revenue
FROM v_ticket_revenue v
JOIN movie m ON m.movie_id = v.movie_id
WHERE v.start_time >= '2026-11-01 00:00+07' AND v.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR v.cinema_id = 1)
GROUP BY m.movie_id
ORDER BY revenue DESC, ticket_count DESC, m.movie_id
LIMIT NULL::int;

-- Q6 revenue-by-ticket-type: tiền vé theo loại vé và định dạng, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT tt.ticket_type_id, tt.name, v.format, count(*)::int, round(sum(v.revenue))::bigint
FROM v_ticket_revenue v
JOIN ticket_type tt ON tt.ticket_type_id = v.ticket_type_id
WHERE v.start_time >= '2026-11-01 00:00+07' AND v.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR v.cinema_id = 1)
GROUP BY tt.ticket_type_id, v.format
ORDER BY tt.ticket_type_id, v.format;

-- Q7 no-show: tỉ lệ không đến theo phim, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT m.movie_id, m.title, sum(o.sold_count)::int AS ticket_count,
       sum(o.sold_count - o.checked_in_count)::int AS no_show_count,
       round(100.0 * sum(o.sold_count - o.checked_in_count) / sum(o.sold_count), 1)::float AS no_show_rate
FROM v_showtime_occupancy o
JOIN movie m ON m.movie_id = o.movie_id
WHERE o.start_time >= '2026-11-01 00:00+07' AND o.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR o.cinema_id = 1)
  AND o.start_time + interval '30 minutes' < now()
GROUP BY m.movie_id
HAVING sum(o.sold_count) > 0
ORDER BY no_show_rate DESC, ticket_count DESC, m.movie_id;

-- Q8 peak-hours: số vé theo thứ và giờ, rạp 1, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
SELECT EXTRACT(ISODOW FROM v.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS day_of_week,
       EXTRACT(HOUR FROM v.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour,
       count(*)::int
FROM v_ticket_revenue v
WHERE v.start_time >= '2026-11-01 00:00+07' AND v.start_time < '2026-12-01 00:00+07'
  AND (1::int IS NULL OR v.cinema_id = 1)
GROUP BY day_of_week, hour
ORDER BY day_of_week, hour;

-- Q9 top-customers: khách chi tiêu trên trung bình, admin, cả hai rạp, tháng 11/2026
EXPLAIN (ANALYZE, BUFFERS)
WITH spend AS (
  SELECT b.customer_id, count(*) AS booking_count, sum(b.total_amount) AS total_spent
  FROM booking b
  JOIN showtime s ON s.showtime_id = b.showtime_id
  JOIN room r     ON r.room_id = s.room_id
  WHERE b.status = 'paid' AND b.customer_id IS NOT NULL
    AND s.start_time >= '2026-11-01 00:00+07' AND s.start_time < '2026-12-01 00:00+07'
    AND (NULL::int IS NULL OR r.cinema_id = NULL)
  GROUP BY b.customer_id
)
SELECT c.customer_id, c.full_name, c.phone, sp.booking_count::int, sp.total_spent::bigint,
       round((SELECT avg(total_spent) FROM spend))::bigint
FROM spend sp
JOIN customer c ON c.customer_id = sp.customer_id
WHERE sp.total_spent > (SELECT avg(total_spent) FROM spend)
ORDER BY sp.total_spent DESC, c.customer_id;

-- Q10 GET /showtimes: lịch chiếu công khai một ngày, mọi rạp
EXPLAIN (ANALYZE, BUFFERS)
SELECT c.cinema_id, c.name, c.address,
       json_agg(json_build_object('showtimeId', s.showtime_id, 'roomName', r.name, 'title', m.title) ORDER BY s.start_time, r.room_id)
FROM cinema c
JOIN room r     ON r.cinema_id = c.cinema_id
JOIN showtime s ON s.room_id = r.room_id
JOIN movie m    ON m.movie_id = s.movie_id
WHERE s.status = 'scheduled'
  AND s.start_time > now()
  AND s.start_time >= '2026-12-25 00:00+07' AND s.start_time < '2026-12-26 00:00+07'
  AND (NULL::int IS NULL OR s.movie_id = NULL)
  AND (NULL::int IS NULL OR c.cinema_id = NULL)
GROUP BY c.cinema_id
ORDER BY c.cinema_id;

-- Q11 GET /showtimes/:id/seats: sơ đồ ghế một suất
EXPLAIN (ANALYZE, BUFFERS)
SELECT se.seat_id, se.seat_row, se.seat_number, st.name, st.surcharge, st.is_couple,
       CASE
         WHEN b.status = 'paid' THEN 'sold'
         WHEN b.status = 'pending' AND b.created_at > now() - fn_booking_hold_minutes() * interval '1 minute' THEN 'held'
         WHEN NOT se.is_active THEN 'inactive'
         ELSE 'available'
       END
FROM showtime s
JOIN seat se        ON se.room_id = s.room_id
JOIN seat_type st   ON st.seat_type_id = se.seat_type_id
LEFT JOIN ticket t  ON t.showtime_id = s.showtime_id AND t.seat_id = se.seat_id
LEFT JOIN booking b ON b.booking_id = t.booking_id
WHERE s.showtime_id = 10000
ORDER BY se.seat_row, se.seat_number;

-- Q12 job dọn đơn mỗi phút: câu chọn đơn chờ quá hạn trong sp_expire_pending_bookings
EXPLAIN (ANALYZE, BUFFERS)
SELECT b.booking_id
FROM booking b
WHERE b.status = 'pending' AND b.created_at < now() - 10 * interval '1 minute'
FOR UPDATE SKIP LOCKED;
