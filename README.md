# Cinema Management System

Đồ án môn IT3290E Database Lab, Đại học Bách khoa Hà Nội.

Hệ thống quản lý chuỗi rạp chiếu phim: phim và suất chiếu, phòng và ghế, đặt vé online, bán vé tại quầy, đồ ăn, voucher, tích điểm, lấy vé, soát vé, báo cáo doanh thu.

## Công nghệ

- Backend: NestJS, Prisma ORM
- Cơ sở dữ liệu: PostgreSQL
- Frontend: React, Tailwind CSS

## Cấu trúc thư mục

```
docs/    Thiết kế cơ sở dữ liệu
tools/   Script vẽ sơ đồ từ schema.dbml
```

## Thiết kế cơ sở dữ liệu

- [docs/DB_DESIGN.md](docs/DB_DESIGN.md): phạm vi, các bảng, cách tính giá, quy tắc nghiệp vụ
- [docs/schema.dbml](docs/schema.dbml): sơ đồ dạng DBML, xem được trên https://dbdiagram.io

![Sơ đồ cơ sở dữ liệu](docs/schema.png)

## Vẽ lại sơ đồ

Sau khi sửa `docs/schema.dbml`:

```
cd tools
npm install
npm run erd
```

Script ghi đè `docs/schema.png` và `docs/schema.svg`. Bố cục theo thứ tự khai báo bảng trong `schema.dbml`.
