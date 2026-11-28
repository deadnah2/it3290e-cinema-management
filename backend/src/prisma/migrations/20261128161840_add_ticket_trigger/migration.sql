-- Function kiểm tra vé, trigger ở cuối file gọi nó trước mỗi lần thêm vé
CREATE FUNCTION fn_check_ticket() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_seat_label   varchar;
  v_seat_room_id int;
  v_seat_active  boolean;
  v_room_id      int;
  v_start_time   timestamptz;
  v_status       showtime_status;
BEGIN
  SELECT seat_row || seat_number, room_id, is_active
  INTO v_seat_label, v_seat_room_id, v_seat_active
  FROM seat
  WHERE seat_id = NEW.seat_id;
  IF v_seat_room_id IS NULL THEN
    RAISE EXCEPTION 'SEAT_NOT_FOUND: Không có ghế %', NEW.seat_id;
  END IF;

  SELECT room_id, start_time, status INTO v_room_id, v_start_time, v_status
  FROM showtime
  WHERE showtime_id = NEW.showtime_id;
  IF v_room_id IS NULL THEN
    RAISE EXCEPTION 'SHOWTIME_NOT_FOUND: Không có suất %', NEW.showtime_id;
  END IF;

  -- Ghế phải nằm trong phòng chiếu của suất
  IF v_seat_room_id <> v_room_id THEN
    RAISE EXCEPTION 'SEAT_NOT_IN_ROOM: Ghế % không thuộc phòng chiếu của suất này', v_seat_label;
  END IF;

  IF NOT v_seat_active THEN
    RAISE EXCEPTION 'SEAT_INACTIVE: Ghế % đang hỏng, không bán được', v_seat_label;
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'SHOWTIME_CLOSED: Suất này đã huỷ';
  END IF;

  IF now() >= v_start_time THEN
    RAISE EXCEPTION 'SHOWTIME_CLOSED: Suất đã bắt đầu lúc %, không bán vé nữa',
      to_char(v_start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;

  RETURN NEW;
END $$;

-- Trigger: trước mỗi lần thêm một dòng vào bảng ticket thì gọi fn_check_ticket
CREATE TRIGGER trg_ticket_before_insert
BEFORE INSERT ON ticket
FOR EACH ROW EXECUTE FUNCTION fn_check_ticket();
