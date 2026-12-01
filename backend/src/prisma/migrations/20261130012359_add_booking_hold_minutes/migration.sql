-- Số phút giữ ghế cho một đơn chưa thanh toán, chỉ khai báo ở đây
-- Thanh toán, dọn đơn quá hạn và API trả hạn giữ ghế đều đọc từ function này
CREATE FUNCTION fn_booking_hold_minutes() RETURNS int
LANGUAGE sql AS $$
  SELECT 10
$$;
