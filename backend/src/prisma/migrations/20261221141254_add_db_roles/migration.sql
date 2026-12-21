-- Phân quyền ở mức CSDL theo 4 vai trò: khách, nhân viên quầy, quản lý rạp, admin
-- Backend vẫn kết nối bằng một tài khoản chung; role dùng khi cấp tài khoản CSDL cho người thật, ví dụ quản lý xem báo cáo bằng công cụ SQL
-- Role dùng chung cho cả server, shadow database của migrate dev chạy lại file này nên CREATE ROLE bọc IF NOT EXISTS
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_customer') THEN
    CREATE ROLE cinema_customer NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_staff') THEN
    CREATE ROLE cinema_staff NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_manager') THEN
    CREATE ROLE cinema_manager NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_admin') THEN
    CREATE ROLE cinema_admin NOLOGIN;
  END IF;
END $$;

-- migrate reset tạo lại schema public mà không cấp USAGE cho PUBLIC như schema mặc định, thiếu quyền này role không thấy bảng nào
GRANT USAGE ON SCHEMA public TO cinema_customer, cinema_staff, cinema_manager, cinema_admin;

-- Quản lý là nhân viên có thêm quyền: kế thừa mọi quyền của cinema_staff
GRANT cinema_staff TO cinema_manager;

-- Mặc định ai cũng (PUBLIC) gọi được mọi function, procedure: thu lại ở những thủ tục đọc đơn hoặc đổi tiền, điểm, trạng thái
REVOKE EXECUTE ON FUNCTION fn_quote_booking, fn_check_in FROM PUBLIC;
REVOKE EXECUTE ON PROCEDURE sp_pay_booking, sp_cancel_showtime, sp_expire_pending_bookings FROM PUBLIC;

-- Tiền và điểm chỉ đổi qua thủ tục: 3 procedure chạy bằng quyền của chủ (SECURITY DEFINER),
-- nên role chỉ cần EXECUTE chứ không cần quyền UPDATE thẳng lên payment, booking, customer
-- SET search_path cố định schema để người gọi không chèn được bảng giả cùng tên
ALTER PROCEDURE sp_pay_booking SECURITY DEFINER SET search_path = public;
ALTER PROCEDURE sp_cancel_showtime SECURITY DEFINER SET search_path = public;
ALTER PROCEDURE sp_expire_pending_bookings SECURITY DEFINER SET search_path = public;
-- Trigger kiểm suất khoá dòng phòng bằng FOR UPDATE, việc này cần quyền UPDATE trên room mà quản lý không có
ALTER FUNCTION fn_check_showtime SECURITY DEFINER SET search_path = public;

-- Khách: chỉ đọc danh mục và lịch chiếu; đặt vé, thanh toán đi qua API
GRANT SELECT ON genre, movie, movie_genre, cinema, room, seat_type, seat, ticket_type, product, showtime
  TO cinema_customer;

-- Nhân viên quầy: đọc danh mục, mã giảm giá, đơn, vé, thanh toán
GRANT SELECT ON genre, movie, movie_genre, cinema, room, seat_type, seat, ticket_type, product, showtime,
                voucher, booking, ticket, booking_product, payment
  TO cinema_staff;
-- Chỉ thấy những cột cần để tra khách và đồng nghiệp, không thấy email, mật khẩu, ngày sinh
GRANT SELECT (customer_id, full_name, phone, loyalty_points) ON customer TO cinema_staff;
GRANT SELECT (employee_id, cinema_id, full_name, role, is_active) ON employee TO cinema_staff;
-- Bán ở quầy: tạo đơn, vé, đồ ăn (trigger vé kiểm ghế, suất), báo giá, thanh toán qua sp_pay_booking
GRANT INSERT ON booking, ticket, booking_product TO cinema_staff;
GRANT USAGE ON SEQUENCE booking_booking_id_seq, ticket_ticket_id_seq TO cinema_staff;
GRANT EXECUTE ON FUNCTION fn_quote_booking TO cinema_staff;
GRANT EXECUTE ON PROCEDURE sp_pay_booking TO cinema_staff;
-- In vé, soát vé: chỉ ghi được 4 cột này của ticket, không sửa được giá hay ghế
GRANT UPDATE (printed_at, printed_by, checked_in_at, checked_in_by) ON ticket TO cinema_staff;
GRANT EXECUTE ON FUNCTION fn_check_in TO cinema_staff;

-- Quản lý rạp: thêm quyền xếp, sửa, huỷ suất và xem 2 view báo cáo
GRANT INSERT, UPDATE ON showtime TO cinema_manager;
GRANT USAGE ON SEQUENCE showtime_showtime_id_seq TO cinema_manager;
GRANT EXECUTE ON PROCEDURE sp_cancel_showtime TO cinema_manager;
GRANT SELECT ON v_ticket_revenue, v_showtime_occupancy TO cinema_manager;

-- Admin: toàn quyền trên mọi bảng, view, sequence, function, procedure
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO cinema_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO cinema_admin;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO cinema_admin;
-- Bảng, function tạo ở các migration sau cũng tự cấp cho admin
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO cinema_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO cinema_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON ROUTINES TO cinema_admin;
