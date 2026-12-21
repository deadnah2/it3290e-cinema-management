-- Thử trg_movie_after_update trên dữ liệu mẫu
-- Chạy trong một transaction rồi ROLLBACK nên không làm bẩn dữ liệu
BEGIN;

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

CREATE FUNCTION pg_temp.movie(p_title text) RETURNS int
LANGUAGE sql AS $$
  SELECT movie_id FROM movie WHERE title = p_title
$$;

-- Khe ngắn nhất (phút) giữa một suất của phim và suất ngay sau nó trong cùng phòng
CREATE FUNCTION pg_temp.min_gap(p_movie_id int) RETURNS int
LANGUAGE sql AS $$
  SELECT min(extract(epoch FROM nx.start_time - s.end_time) / 60)::int
  FROM showtime s
  JOIN LATERAL (
    SELECT x.start_time
    FROM showtime x
    WHERE x.room_id = s.room_id
      AND x.status <> 'cancelled'
      AND x.start_time > s.start_time
    ORDER BY x.start_time
    LIMIT 1
  ) nx ON true
  WHERE s.movie_id = p_movie_id AND s.status <> 'cancelled'
$$;

-- Số suất của phim có giờ kết thúc khác giờ bắt đầu + thời lượng + 15 phút
CREATE FUNCTION pg_temp.wrong_end(p_movie_id int) RETURNS int
LANGUAGE sql AS $$
  SELECT count(*)::int
  FROM showtime s
  JOIN movie m ON m.movie_id = s.movie_id
  WHERE s.movie_id = p_movie_id
    AND s.status <> 'cancelled'
    AND s.end_time <> s.start_time + (m.duration_min + 15) * interval '1 minute'
$$;

-- Số suất của phim đã bị ghi lại trong transaction này (xmin là transaction ghi dòng)
CREATE FUNCTION pg_temp.touched(p_movie_id int) RETURNS int
LANGUAGE sql AS $$
  SELECT count(*)::int
  FROM showtime
  WHERE movie_id = p_movie_id AND xmin = txid_current()::text::xid
$$;

-- Ca 1, đúng: sửa tên và gửi lại thời lượng cũ, trigger không chạy, không suất nào bị ghi lại
DO $$
DECLARE
  v_id int := pg_temp.movie('Cuộc Chiến Sao Hỏa');
BEGIN
  UPDATE movie
  SET title = title || ' (tạm)', duration_min = duration_min
  WHERE movie_id = v_id;
  RAISE NOTICE '%  sửa tên, gửi lại thời lượng cũ: % suất bị ghi lại',
    CASE WHEN pg_temp.touched(v_id) = 0 THEN 'ĐÚNG' ELSE 'SAI ' END,
    pg_temp.touched(v_id);
END $$;

-- Ca 2, đúng: rút ngắn 20 phút, mọi suất chưa huỷ được tính lại giờ kết thúc
DO $$
DECLARE
  v_id int := pg_temp.movie('Cuộc Chiến Sao Hỏa (tạm)');
BEGIN
  UPDATE movie SET duration_min = duration_min - 20 WHERE movie_id = v_id;
  RAISE NOTICE '%  rút ngắn 20 phút: % suất được tính lại, % suất sai giờ kết thúc',
    CASE WHEN pg_temp.wrong_end(v_id) = 0 THEN 'ĐÚNG' ELSE 'SAI ' END,
    pg_temp.touched(v_id),
    pg_temp.wrong_end(v_id);
END $$;

-- Ca 3, đúng: kéo dài ít hơn khe ngắn nhất 5 phút, không đè suất nào
DO $$
DECLARE
  v_id  int := pg_temp.movie('Cuộc Chiến Sao Hỏa (tạm)');
  v_gap int := pg_temp.min_gap(pg_temp.movie('Cuộc Chiến Sao Hỏa (tạm)'));
BEGIN
  UPDATE movie SET duration_min = duration_min + v_gap - 5 WHERE movie_id = v_id;
  RAISE NOTICE '%  kéo dài % phút (khe ngắn nhất % phút): % suất sai giờ kết thúc',
    CASE WHEN pg_temp.wrong_end(v_id) = 0 THEN 'ĐÚNG' ELSE 'SAI ' END,
    v_gap - 5, v_gap, pg_temp.wrong_end(v_id);
END $$;

-- Ca 4, sai: kéo dài thêm 10 phút nữa, vượt khe còn lại 5 phút, đè suất sau
CALL pg_temp.expect_error('SHOWTIME_OVERLAP', $sql$
  UPDATE movie SET duration_min = duration_min + 10
  WHERE title = 'Cuộc Chiến Sao Hỏa (tạm)'
$sql$);

-- Ca 5, đúng: dời ngày khởi chiếu tới đúng ngày của suất sớm nhất
DO $$
DECLARE
  v_first date := (
    SELECT min((start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
    FROM showtime
    WHERE movie_id = pg_temp.movie('Biệt Đội Bầu Trời') AND status <> 'cancelled'
  );
BEGIN
  UPDATE movie SET release_date = v_first WHERE title = 'Biệt Đội Bầu Trời';
  RAISE NOTICE 'ĐÚNG  dời ngày khởi chiếu tới % (ngày của suất sớm nhất)', to_char(v_first, 'DD/MM');
END $$;

-- Ca 6, sai: dời thêm một ngày, suất sớm nhất thành chiếu trước ngày khởi chiếu
CALL pg_temp.expect_error('BEFORE_RELEASE', $sql$
  UPDATE movie SET release_date = release_date + 1
  WHERE title = 'Biệt Đội Bầu Trời'
$sql$);

-- Ca 7, đúng: phim chưa có suất thì đổi gì cũng được
DO $$
BEGIN
  UPDATE movie
  SET duration_min = duration_min + 60, release_date = release_date + 30
  WHERE title = 'Chuyến Tàu Nửa Đêm';
  RAISE NOTICE 'ĐÚNG  phim chưa có suất: dời ngày, kéo dài 60 phút được';
END $$;

ROLLBACK;
