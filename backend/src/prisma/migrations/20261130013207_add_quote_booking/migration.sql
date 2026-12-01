-- Báo giá một đơn: tiền vé, tiền đồ ăn, giảm voucher, trừ điểm, tổng phải trả, điểm được cộng
-- Chỉ đọc, không ghi gì. sp_pay_booking cũng gọi function này nên giá báo và giá trả luôn bằng nhau
CREATE FUNCTION fn_quote_booking(
  p_booking_id   int,
  p_voucher_code varchar DEFAULT NULL,
  p_points       int DEFAULT 0
)
RETURNS TABLE (
  ticket_amount   int,
  product_amount  int,
  voucher_id      int,
  discount_amount int,
  points_used     int,
  total_amount    int,
  points_earned   int
)
LANGUAGE plpgsql AS $$
DECLARE
  v_customer_id int;
  v_employee_id int;
  v_subtotal    int;
  v_voucher     voucher%ROWTYPE;
  v_used_count  int;
  v_balance     int;
BEGIN
  SELECT b.customer_id, b.employee_id INTO v_customer_id, v_employee_id
  FROM booking b
  WHERE b.booking_id = p_booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND: Không có đơn %', p_booking_id;
  END IF;

  -- Giá vé và giá đồ ăn đã chốt lúc chọn, lấy từ đơn chứ không đọc lại bảng giá
  SELECT COALESCE(SUM(t.price), 0) INTO ticket_amount
  FROM ticket t
  WHERE t.booking_id = p_booking_id;
  SELECT COALESCE(SUM(bp.quantity * bp.unit_price), 0) INTO product_amount
  FROM booking_product bp
  WHERE bp.booking_id = p_booking_id;
  v_subtotal := ticket_amount + product_amount;

  -- Voucher trừ trước
  discount_amount := 0;
  IF p_voucher_code IS NOT NULL THEN
    SELECT * INTO v_voucher
    FROM voucher v
    WHERE v.code = p_voucher_code;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'VOUCHER_INVALID: Không có mã %', p_voucher_code;
    END IF;
    IF now() < v_voucher.start_date OR now() > v_voucher.end_date THEN
      RAISE EXCEPTION 'VOUCHER_INVALID: Mã % đã hết hạn hoặc chưa tới ngày dùng', p_voucher_code;
    END IF;
    IF v_subtotal < v_voucher.min_order_amount THEN
      RAISE EXCEPTION 'VOUCHER_MIN_ORDER: Mã % chỉ dùng cho đơn từ %đ',
        p_voucher_code, replace(to_char(v_voucher.min_order_amount, 'FM999,999,999'), ',', '.');
    END IF;

    -- Lượt đã dùng chỉ đếm đơn đã thanh toán, không tính chính đơn này
    IF v_voucher.usage_limit IS NOT NULL THEN
      SELECT count(*) INTO v_used_count
      FROM booking b
      WHERE b.voucher_id = v_voucher.voucher_id
        AND b.status = 'paid'
        AND b.booking_id <> p_booking_id;
      IF v_used_count >= v_voucher.usage_limit THEN
        RAISE EXCEPTION 'VOUCHER_USED_UP: Mã % đã hết lượt dùng', p_voucher_code;
      END IF;
    END IF;

    voucher_id := v_voucher.voucher_id;
    -- Chia số nguyên trong PostgreSQL bỏ phần lẻ, nên giảm 10% của 245.678đ ra 24.567đ
    discount_amount := CASE v_voucher.discount_type
      WHEN 'percent' THEN v_subtotal * v_voucher.discount_value / 100
      ELSE LEAST(v_voucher.discount_value, v_subtotal)
    END;
  END IF;

  -- Điểm trừ sau voucher, 1 điểm = 1.000đ
  points_used := COALESCE(p_points, 0);
  IF points_used < 0 THEN
    RAISE EXCEPTION 'POINTS_INVALID: Số điểm không được âm';
  END IF;
  IF points_used > 0 THEN
    -- Đơn tại quầy không được dùng điểm vì không xác minh được chủ tài khoản
    IF v_employee_id IS NOT NULL OR v_customer_id IS NULL THEN
      RAISE EXCEPTION 'POINTS_NOT_ALLOWED: Đơn này không được dùng điểm';
    END IF;
    SELECT c.loyalty_points INTO v_balance
    FROM customer c
    WHERE c.customer_id = v_customer_id;
    IF points_used > v_balance THEN
      RAISE EXCEPTION 'POINTS_NOT_ENOUGH: Khách chỉ có % điểm', v_balance;
    END IF;
    IF points_used * 1000 > v_subtotal - discount_amount THEN
      RAISE EXCEPTION 'POINTS_EXCEED_TOTAL: Đơn này dùng tối đa % điểm', (v_subtotal - discount_amount) / 1000;
    END IF;
  END IF;

  total_amount := v_subtotal - discount_amount - points_used * 1000;

  -- Tích 5% số tiền thật trả, khách vãng lai không có tài khoản thì không tích
  points_earned := CASE
    WHEN v_customer_id IS NULL THEN 0
    ELSE total_amount * 5 / 100 / 1000
  END;

  RETURN NEXT;
END $$;
