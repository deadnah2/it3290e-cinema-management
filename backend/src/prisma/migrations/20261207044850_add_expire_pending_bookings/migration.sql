-- Dọn đơn chờ đã quá hạn giữ ghế: xoá vé để người khác mua được ghế, chuyển đơn sang cancelled
-- NestJS gọi mỗi phút bằng CALL sp_expire_pending_bookings(NULL), số đơn đã dọn trả về ở tham số OUT
CREATE PROCEDURE sp_expire_pending_bookings(OUT expired_count int)
LANGUAGE plpgsql AS $$
DECLARE
  v_deadline    timestamptz;
  v_booking_ids int[];
BEGIN
  -- Đơn tạo trước mốc này là đã quá hạn, tính một lần
  v_deadline := now() - fn_booking_hold_minutes() * interval '1 minute';

  -- Khóa các đơn quá hạn, đơn nào đang bị khóa (khách đang bấm thanh toán) thì bỏ qua chứ không đứng chờ
  SELECT array_agg(x.booking_id) INTO v_booking_ids
  FROM (
    SELECT b.booking_id
    FROM booking b
    WHERE b.status = 'pending' AND b.created_at < v_deadline
    FOR UPDATE SKIP LOCKED
  ) x;

  DELETE FROM ticket WHERE booking_id = ANY (v_booking_ids);

  UPDATE booking SET status = 'cancelled' WHERE booking_id = ANY (v_booking_ids);
  GET DIAGNOSTICS expired_count = ROW_COUNT;
END $$;
