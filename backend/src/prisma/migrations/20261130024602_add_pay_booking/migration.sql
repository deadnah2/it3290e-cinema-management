-- Thanh toán một đơn đang chờ: khóa đơn, voucher, khách, tính lại tiền, ghi payment, chuyển đơn sang paid, cập nhật điểm
-- Gọi bằng CALL, cả procedure chạy trong một transaction: lỗi ở bước nào thì không có gì thay đổi
CREATE PROCEDURE sp_pay_booking(
  p_booking_id       int,
  p_method           payment_method,
  p_voucher_code     varchar DEFAULT NULL,
  p_points           int DEFAULT 0,
  p_transaction_code varchar DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE
  v_booking         booking%ROWTYPE;
  v_showtime_status showtime_status;
  v_quote           record;
BEGIN
  -- Khóa đơn: hai người cùng thanh toán một đơn thì người sau phải chờ, xong thì thấy đơn đã paid
  SELECT * INTO v_booking
  FROM booking
  WHERE booking_id = p_booking_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND: Không có đơn %', p_booking_id;
  END IF;

  -- Kiểm tra suất trước trạng thái đơn: rạp huỷ suất thì khách thấy đúng lý do là suất bị huỷ
  SELECT status INTO v_showtime_status
  FROM showtime
  WHERE showtime_id = v_booking.showtime_id;
  IF v_showtime_status = 'cancelled' THEN
    RAISE EXCEPTION 'SHOWTIME_CANCELLED: Suất chiếu của đơn đã bị huỷ';
  END IF;

  IF v_booking.status = 'paid' THEN
    RAISE EXCEPTION 'BOOKING_NOT_PENDING: Đơn đã thanh toán rồi';
  END IF;
  -- Đơn cancelled ở suất chưa huỷ là do job dọn vì quá hạn hoặc người đặt tự huỷ, đều phải chọn lại ghế
  IF v_booking.status = 'cancelled'
     OR now() > v_booking.created_at + fn_booking_hold_minutes() * interval '1 minute' THEN
    RAISE EXCEPTION 'BOOKING_EXPIRED: Đơn đã huỷ hoặc quá % phút giữ ghế', fn_booking_hold_minutes();
  END IF;

  -- Khóa voucher và khách: hai đơn cùng dùng lượt voucher cuối, hoặc cùng tiêu điểm của một khách, thì phải lần lượt
  IF p_voucher_code IS NOT NULL THEN
    PERFORM 1 FROM voucher WHERE code = p_voucher_code FOR UPDATE;
  END IF;
  IF v_booking.customer_id IS NOT NULL THEN
    PERFORM 1 FROM customer WHERE customer_id = v_booking.customer_id FOR UPDATE;
  END IF;

  -- Tính tiền bằng đúng hàm báo giá
  SELECT * INTO v_quote
  FROM fn_quote_booking(p_booking_id, p_voucher_code, p_points);

  -- Đơn 0đ (voucher hoặc điểm trả hết) thì không có payment
  IF v_quote.total_amount > 0 THEN
    INSERT INTO payment (booking_id, amount, method, status, transaction_code, paid_at)
    VALUES (p_booking_id, v_quote.total_amount, p_method, 'success', p_transaction_code, now());
  END IF;

  UPDATE booking
  SET status = 'paid',
      voucher_id = v_quote.voucher_id,
      discount_amount = v_quote.discount_amount,
      points_used = v_quote.points_used,
      points_earned = v_quote.points_earned,
      total_amount = v_quote.total_amount
  WHERE booking_id = p_booking_id;

  IF v_booking.customer_id IS NOT NULL THEN
    UPDATE customer
    SET loyalty_points = loyalty_points - v_quote.points_used + v_quote.points_earned
    WHERE customer_id = v_booking.customer_id;
  END IF;
END $$;
