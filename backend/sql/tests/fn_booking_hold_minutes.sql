-- Thử fn_booking_hold_minutes
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Ca 1: trả về 10
DO $$
BEGIN
  IF fn_booking_hold_minutes() = 10 THEN
    RAISE NOTICE 'ĐÚNG  giữ ghế % phút', fn_booking_hold_minutes();
  ELSE
    RAISE NOTICE 'SAI   giữ ghế % phút, mong 10', fn_booking_hold_minutes();
  END IF;
END $$;

-- Ca 2: đơn tạo lúc 20:00 thì hết hạn giữ ghế lúc 20:10
DO $$
DECLARE
  v_created timestamptz := '2026-11-30 20:00:00+07';
  v_expires timestamptz := v_created + fn_booking_hold_minutes() * interval '1 minute';
  v_text    text := to_char(v_expires AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI');
BEGIN
  IF v_text = '20:10' THEN
    RAISE NOTICE 'ĐÚNG  đơn tạo lúc 20:00 thì hết hạn lúc %', v_text;
  ELSE
    RAISE NOTICE 'SAI   đơn tạo lúc 20:00 hết hạn lúc %, mong 20:10', v_text;
  END IF;
END $$;

ROLLBACK;
