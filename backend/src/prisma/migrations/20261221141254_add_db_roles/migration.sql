-- Phân quyền mức CSDL cho 2 vai trò có thể được cấp tài khoản SQL thật: quản lý rạp, admin; khách và nhân viên quầy chỉ dùng app
-- Role dùng chung cho cả server, shadow database của migrate dev chạy lại file này nên CREATE ROLE bọc IF NOT EXISTS
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_manager') THEN
    CREATE ROLE cinema_manager NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cinema_admin') THEN
    CREATE ROLE cinema_admin NOLOGIN;
  END IF;
END $$;

-- migrate reset tạo lại schema public mà không cấp USAGE cho PUBLIC như schema mặc định, thiếu quyền này role không thấy bảng nào
GRANT USAGE ON SCHEMA public TO cinema_manager, cinema_admin;

-- Mặc định ai cũng (PUBLIC) gọi được mọi function, procedure: thu lại ở những thủ tục đọc đơn hoặc đổi tiền, điểm, trạng thái
REVOKE EXECUTE ON FUNCTION fn_quote_booking, fn_check_in FROM PUBLIC;
REVOKE EXECUTE ON PROCEDURE sp_pay_booking, sp_cancel_showtime, sp_expire_pending_bookings FROM PUBLIC;

-- Huỷ suất phải hoàn tiền, trả điểm mà quản lý không có quyền UPDATE payment, customer, nên thủ tục chạy bằng quyền của chủ
-- SET search_path cố định schema để người gọi không chèn được bảng giả cùng tên
ALTER PROCEDURE sp_cancel_showtime SECURITY DEFINER SET search_path = public;

-- Quản lý rạp: đọc danh mục, đơn, vé, thanh toán và 2 view báo cáo
GRANT SELECT ON genre, movie, movie_genre, cinema, room, seat_type, seat, ticket_type, product, showtime,
                voucher, booking, ticket, booking_product, payment, v_ticket_revenue, v_showtime_occupancy
  TO cinema_manager;
-- Quyền theo cột: không thấy email, mật khẩu, ngày sinh của khách và mật khẩu nhân viên
GRANT SELECT (customer_id, full_name, phone, loyalty_points) ON customer TO cinema_manager;
GRANT SELECT (employee_id, cinema_id, full_name, email, phone, role, hired_date, is_active) ON employee TO cinema_manager;
-- Xếp, sửa suất (huỷ qua thủ tục), thêm, sửa phòng và ghế; chỉ rạp mình là luật của API, mức CSDL muốn khoá phải dùng Row Level Security
GRANT INSERT, UPDATE ON showtime, room, seat TO cinema_manager;
GRANT USAGE ON SEQUENCE showtime_showtime_id_seq, room_room_id_seq, seat_seat_id_seq TO cinema_manager;
GRANT EXECUTE ON PROCEDURE sp_cancel_showtime TO cinema_manager;
-- Tài khoản nhân viên: thêm, sửa, đặt mật khẩu, cho nghỉ việc; không xoá, không đổi rạp, vai trò
GRANT INSERT (cinema_id, full_name, email, phone, password_hash, role, hired_date, is_active) ON employee TO cinema_manager;
GRANT UPDATE (full_name, email, phone, password_hash, hired_date, is_active) ON employee TO cinema_manager;
GRANT USAGE ON SEQUENCE employee_employee_id_seq TO cinema_manager;

-- Admin: toàn quyền trên mọi bảng, view, sequence, function, procedure
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO cinema_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO cinema_admin;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO cinema_admin;
-- Bảng, function tạo ở các migration sau cũng tự cấp cho admin
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO cinema_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO cinema_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON ROUTINES TO cinema_admin;
