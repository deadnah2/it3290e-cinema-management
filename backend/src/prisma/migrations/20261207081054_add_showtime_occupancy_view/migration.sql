-- Mỗi suất chưa huỷ một dòng: số ghế của phòng, số vé đã bán, số vé đã vào cửa, tỉ lệ lấp ghế
-- Chỉ đếm vé của đơn đã thanh toán, tỉ lệ giữ kiểu numeric, báo cáo làm tròn khi hiển thị
CREATE VIEW v_showtime_occupancy AS
SELECT
  x.showtime_id,
  x.start_time,
  x.cinema_id,
  x.room_id,
  x.movie_id,
  x.seat_count,
  x.sold_count,
  x.checked_in_count,
  100.0 * x.sold_count / NULLIF(x.seat_count, 0) AS occupancy_rate
FROM (
  SELECT
    s.showtime_id,
    s.start_time,
    r.cinema_id,
    s.room_id,
    s.movie_id,
    (SELECT count(*)::int FROM seat se WHERE se.room_id = s.room_id) AS seat_count,
    (SELECT count(*)::int
     FROM ticket t
     JOIN booking b ON b.booking_id = t.booking_id
     WHERE t.showtime_id = s.showtime_id AND b.status = 'paid') AS sold_count,
    -- Chỉ vé của đơn đã thanh toán mới soát được nên không cần nối booking
    (SELECT count(*)::int
     FROM ticket t
     WHERE t.showtime_id = s.showtime_id AND t.checked_in_at IS NOT NULL) AS checked_in_count
  FROM showtime s
  JOIN room r ON r.room_id = s.room_id
  WHERE s.status = 'scheduled'
) x;
