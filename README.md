# Cinema Management System

Đồ án môn IT3290E Database Lab, Đại học Bách khoa Hà Nội.

Hệ thống quản lý chuỗi rạp chiếu phim: phim và suất chiếu, phòng và ghế, đặt vé online, bán vé tại quầy, đồ ăn, voucher, tích điểm, lấy vé, soát vé, báo cáo doanh thu.

## Công nghệ

- Backend: NestJS, Prisma ORM
- Cơ sở dữ liệu: PostgreSQL
- Frontend: React, Tailwind CSS

## Cấu trúc thư mục

```
backend/                 API viết bằng NestJS và Prisma
  src/modules/           Mỗi nhóm chức năng một module: auth, catalog, cinema, room, employee, movie, showtime, booking, ticket, voucher, report
  src/prisma/            schema.prisma, migration (gồm function, trigger, view viết tay), dữ liệu mẫu
  sql/tests/             File thử function, trigger, view, phân quyền, chạy bằng psql
  sql/big-data.sql       Sinh dữ liệu lớn (khoảng 600 nghìn vé): npm run db:big-data
  sql/perf/              Các câu đo hiệu năng bằng EXPLAIN ANALYZE
docs/                    Thiết kế cơ sở dữ liệu, danh sách API
frontend/                Giao diện đặt vé, bán vé và soát vé
tools/                   Script vẽ sơ đồ từ schema.dbml
```

## Thiết kế cơ sở dữ liệu

- [docs/DB_DESIGN.md](docs/DB_DESIGN.md): phạm vi, các bảng, cách tính giá, quy tắc nghiệp vụ, phân quyền
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md): dữ liệu lớn, đo truy vấn, index
- [docs/schema.dbml](docs/schema.dbml): sơ đồ dạng DBML, xem được trên https://dbdiagram.io

![Sơ đồ cơ sở dữ liệu](docs/schema.png)

## API

- [docs/API.md](docs/API.md): danh sách API cho người làm web, kèm ví dụ dữ liệu thật
- [docs/FRONTEND_API_MAPPING.md](docs/FRONTEND_API_MAPPING.md): đổi trang quản lý của nhánh `frontend-1` từ `/management/...` sang API trên

## Chạy giao diện

Khởi động API ở cổng 3100, sau đó chạy `npm ci` và `npm run dev` trong thư mục `frontend`. Xem [hướng dẫn frontend](frontend/README.md) để cấu hình địa chỉ API và mở các màn hình nhân viên hoặc kiosk.

## Vẽ lại sơ đồ

Sau khi sửa `docs/schema.dbml`:

```
cd tools
npm install
npm run erd
```

Script ghi đè `docs/schema.png` và `docs/schema.svg`. Bố cục theo thứ tự khai báo bảng trong `schema.dbml`.
