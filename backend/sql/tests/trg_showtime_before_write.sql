-- Thử trg_showtime_before_write trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

-- Giờ Việt Nam của hôm nay + day_offset ngày, ví dụ vn_time(1, '10:30') là 10:30 ngày mai
CREATE FUNCTION pg_temp.vn_time(day_offset int, hhmi text) RETURNS timestamptz
LANGUAGE sql AS $$
  SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + day_offset + hhmi::time)
    AT TIME ZONE 'Asia/Ho_Chi_Minh'
$$;

-- Phòng P1 (2D) của rạp CinemaX Bách Khoa
CREATE FUNCTION pg_temp.room_p1() RETURNS int
LANGUAGE sql AS $$
  SELECT r.room_id
  FROM room r
  JOIN cinema c USING (cinema_id)
  WHERE c.name = 'CinemaX Bách Khoa' AND r.name = 'P1'
$$;

-- Chạy một lệnh, mong bị chặn với đúng mã lỗi p_code
CREATE PROCEDURE pg_temp.expect_error(p_code text, p_sql text)
LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE p_code || ':%' THEN
      RAISE NOTICE 'ĐÚNG  %', SQLERRM;
    ELSE
      RAISE NOTICE 'SAI   mong % nhưng nhận: %', p_code, SQLERRM;
    END IF;
    RETURN;
  END;
  RAISE NOTICE 'SAI   %: lệnh chạy được, lẽ ra phải bị chặn', p_code;
END $$;

-- Ca 1, đúng: suất 23:00 ngày mai ở P1, end_time truyền tạm bằng giờ bắt đầu, trigger tự tính lại
DO $$
DECLARE
  v_end timestamptz;
BEGIN
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    (SELECT movie_id FROM movie WHERE title = 'Mùa Hè Ở Hội An'),
    pg_temp.room_p1(), '2D', 'subtitle',
    pg_temp.vn_time(1, '23:00'), pg_temp.vn_time(1, '23:00'), 90000
  )
  RETURNING end_time INTO v_end;
  RAISE NOTICE 'ĐÚNG  thêm được suất 23:00, phim 112 phút, trigger tính giờ kết thúc %',
    to_char(v_end AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
END $$;

-- Ca 2, sai: 10:30 ngày mai ở P1, trùng suất 09:30 đến 11:37
CALL pg_temp.expect_error('SHOWTIME_OVERLAP', $sql$
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    (SELECT movie_id FROM movie WHERE title = 'Mùa Hè Ở Hội An'),
    pg_temp.room_p1(), '2D', 'subtitle',
    pg_temp.vn_time(1, '10:30'), pg_temp.vn_time(1, '10:30'), 90000
  )
$sql$);

-- Ca 3, sai: suất 3D trong phòng 2D
CALL pg_temp.expect_error('FORMAT_NOT_SUPPORTED', $sql$
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    (SELECT movie_id FROM movie WHERE title = 'Mùa Hè Ở Hội An'),
    pg_temp.room_p1(), '3D', 'subtitle',
    pg_temp.vn_time(2, '23:00'), pg_temp.vn_time(2, '23:00'), 120000
  )
$sql$);

-- Ca 4, sai: phim sắp chiếu, xếp suất trước ngày khởi chiếu
CALL pg_temp.expect_error('BEFORE_RELEASE', $sql$
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    (SELECT movie_id FROM movie WHERE release_date > current_date LIMIT 1),
    pg_temp.room_p1(), '2D', 'subtitle',
    pg_temp.vn_time(2, '23:00'), pg_temp.vn_time(2, '23:00'), 90000
  )
$sql$);

-- Ca 5, sai: dời giờ một suất sắp chiếu đã bán vé
CALL pg_temp.expect_error('SHOWTIME_HAS_TICKETS', $sql$
  UPDATE showtime
  SET start_time = start_time + interval '1 hour'
  WHERE showtime_id = (
    SELECT s.showtime_id
    FROM showtime s
    JOIN ticket t USING (showtime_id)
    WHERE s.start_time > now() AND s.status = 'scheduled'
    LIMIT 1
  )
$sql$);

-- Ca 6, đúng: suất đã bán vé vẫn đổi được giá gốc, vì giá vé đã chốt trong bảng ticket
DO $$
BEGIN
  UPDATE showtime
  SET base_price = base_price + 5000
  WHERE showtime_id = (
    SELECT s.showtime_id
    FROM showtime s
    JOIN ticket t USING (showtime_id)
    WHERE s.start_time > now() AND s.status = 'scheduled'
    LIMIT 1
  );
  RAISE NOTICE 'ĐÚNG  suất đã bán vé vẫn đổi được giá gốc';
END $$;

-- Ca 7, sai: phòng không tồn tại
CALL pg_temp.expect_error('ROOM_NOT_FOUND', $sql$
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    (SELECT movie_id FROM movie WHERE title = 'Mùa Hè Ở Hội An'),
    999, '2D', 'subtitle',
    pg_temp.vn_time(1, '23:00'), pg_temp.vn_time(1, '23:00'), 90000
  )
$sql$);

-- Ca 8, sai: phim không tồn tại
CALL pg_temp.expect_error('MOVIE_NOT_FOUND', $sql$
  INSERT INTO showtime (movie_id, room_id, format, language_version, start_time, end_time, base_price)
  VALUES (
    999,
    pg_temp.room_p1(), '2D', 'subtitle',
    pg_temp.vn_time(1, '23:00'), pg_temp.vn_time(1, '23:00'), 90000
  )
$sql$);

ROLLBACK;
