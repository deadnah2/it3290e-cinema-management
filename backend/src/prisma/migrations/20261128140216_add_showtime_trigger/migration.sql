-- Function kiểm tra suất chiếu, trigger ở cuối file gọi nó trước mỗi lần thêm hoặc sửa suất
CREATE FUNCTION fn_check_showtime() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_room_name    varchar;
  v_room_type    screen_format;
  v_duration_min int;
  v_release_date date;
  v_other        record;
BEGIN
  -- Suất đã bán vé thì không đổi phòng, giờ, phim, định dạng
  IF TG_OP = 'UPDATE'
    AND (NEW.room_id, NEW.start_time, NEW.movie_id, NEW.format)
      IS DISTINCT FROM (OLD.room_id, OLD.start_time, OLD.movie_id, OLD.format)
    AND EXISTS (SELECT 1 FROM ticket WHERE showtime_id = OLD.showtime_id)
  THEN
    RAISE EXCEPTION 'SHOWTIME_HAS_TICKETS: Suất đã bán vé, không đổi được phòng, giờ, phim, định dạng';
  END IF;

  -- Suất đã huỷ không chiếm phòng nên không cần kiểm tra tiếp
  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  -- Khóa dòng phòng: hai người cùng thêm suất vào một phòng thì người sau phải chờ người trước xong
  SELECT name, room_type INTO v_room_name, v_room_type
  FROM room
  WHERE room_id = NEW.room_id
  FOR UPDATE;
  IF v_room_type IS NULL THEN
    RAISE EXCEPTION 'ROOM_NOT_FOUND: Không có phòng %', NEW.room_id;
  END IF;

  SELECT duration_min, release_date INTO v_duration_min, v_release_date
  FROM movie
  WHERE movie_id = NEW.movie_id;
  IF v_duration_min IS NULL THEN
    RAISE EXCEPTION 'MOVIE_NOT_FOUND: Không có phim %', NEW.movie_id;
  END IF;

  -- Giờ kết thúc = giờ bắt đầu + thời lượng phim + 15 phút dọn phòng
  NEW.end_time := NEW.start_time + (v_duration_min + 15) * interval '1 minute';

  -- Enum screen_format so sánh theo thứ tự khai báo: 2D < 3D < IMAX
  IF NEW.format > v_room_type THEN
    RAISE EXCEPTION 'FORMAT_NOT_SUPPORTED: Phòng % chỉ chiếu được tới %', v_room_name, v_room_type;
  END IF;

  IF (NEW.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < v_release_date THEN
    RAISE EXCEPTION 'BEFORE_RELEASE: Phim khởi chiếu ngày %', to_char(v_release_date, 'DD/MM/YYYY');
  END IF;

  SELECT start_time, end_time INTO v_other
  FROM showtime
  WHERE room_id = NEW.room_id
    AND status <> 'cancelled'
    AND showtime_id <> NEW.showtime_id
    AND start_time < NEW.end_time
    AND end_time > NEW.start_time
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'SHOWTIME_OVERLAP: Phòng % đã có suất từ % đến %',
      v_room_name,
      to_char(v_other.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM'),
      to_char(v_other.end_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  END IF;

  RETURN NEW;
END $$;

-- Trigger: trước mỗi lần thêm hoặc sửa một dòng của bảng showtime thì gọi fn_check_showtime
CREATE TRIGGER trg_showtime_before_write
BEFORE INSERT OR UPDATE ON showtime
FOR EACH ROW EXECUTE FUNCTION fn_check_showtime();

-- Sửa thời lượng hoặc ngày khởi chiếu của phim thì cho từng suất của phim chạy lại fn_check_showtime:
-- tính lại giờ kết thúc, kiểm lại trùng giờ và ngày khởi chiếu; sai ở suất nào thì cả lệnh sửa phim bị huỷ
CREATE FUNCTION fn_recheck_movie_showtimes() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Ghi lại đúng giá trị cũ, chỉ để trigger BEFORE của showtime chạy trên từng suất và tự gán end_time mới
  UPDATE showtime
  SET end_time = end_time
  WHERE movie_id = NEW.movie_id AND status <> 'cancelled';

  RETURN NULL;
END $$;

-- Trigger: sau khi sửa phim, chỉ chạy khi thời lượng hoặc ngày khởi chiếu thật sự đổi
CREATE TRIGGER trg_movie_after_update
AFTER UPDATE OF duration_min, release_date ON movie
FOR EACH ROW
WHEN (OLD.duration_min IS DISTINCT FROM NEW.duration_min
   OR OLD.release_date IS DISTINCT FROM NEW.release_date)
EXECUTE FUNCTION fn_recheck_movie_showtimes();
