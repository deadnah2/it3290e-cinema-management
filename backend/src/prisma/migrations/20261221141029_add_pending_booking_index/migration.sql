-- Job dọn đơn chạy mỗi phút chỉ tìm đơn pending, mà bảng booking có hàng trăm nghìn đơn đã trả hoặc đã huỷ
-- Index thường trên created_at không giúp được: gần như mọi đơn đều tạo trước mốc quá hạn nên planner quét cả bảng
-- Index một phần chỉ chứa đơn pending (vài đơn tại một lúc), thay cho index thường trên created_at không câu nào dùng
DROP INDEX "booking_created_at_idx";

CREATE INDEX "booking_pending_created_at_idx" ON "booking" ("created_at") WHERE status = 'pending';
