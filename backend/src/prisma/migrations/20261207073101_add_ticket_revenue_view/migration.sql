-- Doanh thu thật của từng vé trong đơn đã thanh toán, dùng cho báo cáo theo phim, loại vé, định dạng
-- Voucher và điểm giảm trên cả đơn nên chia cho từng vé theo tỉ lệ giá gốc, đồ ăn chịu phần còn lại
-- Giữ kiểu numeric, báo cáo cộng xong mới làm tròn
CREATE VIEW v_ticket_revenue AS
SELECT
  t.ticket_id,
  t.booking_id,
  b.showtime_id,
  s.start_time,
  r.cinema_id,
  s.movie_id,
  s.format,
  s.language_version,
  t.ticket_type_id,
  t.price,
  -- Giá vé nhân tỉ lệ khách thực trả trên giá gốc cả đơn (vé cộng đồ ăn), đơn giá gốc 0đ thì doanh thu 0
  COALESCE(
    t.price * b.total_amount::numeric / NULLIF(
      (SELECT sum(t2.price) FROM ticket t2 WHERE t2.booking_id = b.booking_id)
      + (SELECT COALESCE(sum(bp.quantity * bp.unit_price), 0) FROM booking_product bp WHERE bp.booking_id = b.booking_id),
      0
    ),
    0
  ) AS revenue
FROM ticket t
JOIN booking b ON b.booking_id = t.booking_id
JOIN showtime s ON s.showtime_id = b.showtime_id
JOIN room r ON r.room_id = s.room_id
WHERE b.status = 'paid';
