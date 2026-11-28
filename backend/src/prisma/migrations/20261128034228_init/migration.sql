-- CreateEnum
CREATE TYPE "age_rating" AS ENUM ('P', 'K', 'T13', 'T16', 'T18');

-- CreateEnum
CREATE TYPE "screen_format" AS ENUM ('2D', '3D', 'IMAX');

-- CreateEnum
CREATE TYPE "language_version" AS ENUM ('subtitle', 'dubbed');

-- CreateEnum
CREATE TYPE "showtime_status" AS ENUM ('scheduled', 'cancelled');

-- CreateEnum
CREATE TYPE "gender" AS ENUM ('male', 'female', 'other');

-- CreateEnum
CREATE TYPE "employee_role" AS ENUM ('admin', 'manager', 'staff');

-- CreateEnum
CREATE TYPE "discount_type" AS ENUM ('percent', 'fixed');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('pending', 'paid', 'cancelled');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('cash', 'card', 'e_wallet');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('pending', 'success', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "product_category" AS ENUM ('food', 'drink', 'combo');

-- CreateTable
CREATE TABLE "genre" (
    "genre_id" SERIAL NOT NULL,
    "name" VARCHAR(30) NOT NULL,

    CONSTRAINT "genre_pkey" PRIMARY KEY ("genre_id")
);

-- CreateTable
CREATE TABLE "movie_genre" (
    "movie_id" INTEGER NOT NULL,
    "genre_id" INTEGER NOT NULL,

    CONSTRAINT "movie_genre_pkey" PRIMARY KEY ("movie_id","genre_id")
);

-- CreateTable
CREATE TABLE "movie" (
    "movie_id" SERIAL NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "duration_min" INTEGER NOT NULL,
    "release_date" DATE NOT NULL,
    "age_rating" "age_rating" NOT NULL,
    "language" VARCHAR(30),
    "director" VARCHAR(100),
    "poster_url" VARCHAR(500),
    "trailer_url" VARCHAR(500),

    CONSTRAINT "movie_pkey" PRIMARY KEY ("movie_id")
);

-- CreateTable
CREATE TABLE "showtime" (
    "showtime_id" SERIAL NOT NULL,
    "movie_id" INTEGER NOT NULL,
    "room_id" INTEGER NOT NULL,
    "format" "screen_format" NOT NULL DEFAULT '2D',
    "language_version" "language_version" NOT NULL,
    "start_time" TIMESTAMPTZ(6) NOT NULL,
    "end_time" TIMESTAMPTZ(6) NOT NULL,
    "base_price" INTEGER NOT NULL,
    "status" "showtime_status" NOT NULL DEFAULT 'scheduled',

    CONSTRAINT "showtime_pkey" PRIMARY KEY ("showtime_id")
);

-- CreateTable
CREATE TABLE "cinema" (
    "cinema_id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "city" VARCHAR(50) NOT NULL,
    "hotline" VARCHAR(15),

    CONSTRAINT "cinema_pkey" PRIMARY KEY ("cinema_id")
);

-- CreateTable
CREATE TABLE "room" (
    "room_id" SERIAL NOT NULL,
    "cinema_id" INTEGER NOT NULL,
    "name" VARCHAR(20) NOT NULL,
    "room_type" "screen_format" NOT NULL,

    CONSTRAINT "room_pkey" PRIMARY KEY ("room_id")
);

-- CreateTable
CREATE TABLE "seat_type" (
    "seat_type_id" SERIAL NOT NULL,
    "name" VARCHAR(20) NOT NULL,
    "surcharge" INTEGER NOT NULL DEFAULT 0,
    "is_couple" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "seat_type_pkey" PRIMARY KEY ("seat_type_id")
);

-- CreateTable
CREATE TABLE "seat" (
    "seat_id" SERIAL NOT NULL,
    "room_id" INTEGER NOT NULL,
    "seat_type_id" INTEGER NOT NULL,
    "seat_row" CHAR(1) NOT NULL,
    "seat_number" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "seat_pkey" PRIMARY KEY ("seat_id")
);

-- CreateTable
CREATE TABLE "employee" (
    "employee_id" SERIAL NOT NULL,
    "cinema_id" INTEGER,
    "full_name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(10),
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "employee_role" NOT NULL,
    "hired_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "employee_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "customer" (
    "customer_id" SERIAL NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(10) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "dob" DATE,
    "gender" "gender",
    "loyalty_points" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("customer_id")
);

-- CreateTable
CREATE TABLE "voucher" (
    "voucher_id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "description" VARCHAR(255),
    "discount_type" "discount_type" NOT NULL,
    "discount_value" INTEGER NOT NULL,
    "min_order_amount" INTEGER NOT NULL DEFAULT 0,
    "start_date" TIMESTAMPTZ(6) NOT NULL,
    "end_date" TIMESTAMPTZ(6) NOT NULL,
    "usage_limit" INTEGER,

    CONSTRAINT "voucher_pkey" PRIMARY KEY ("voucher_id")
);

-- CreateTable
CREATE TABLE "booking" (
    "booking_id" SERIAL NOT NULL,
    "booking_code" VARCHAR(10) NOT NULL,
    "showtime_id" INTEGER NOT NULL,
    "customer_id" INTEGER,
    "employee_id" INTEGER,
    "voucher_id" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "booking_status" NOT NULL DEFAULT 'pending',
    "discount_amount" INTEGER NOT NULL DEFAULT 0,
    "points_used" INTEGER NOT NULL DEFAULT 0,
    "points_earned" INTEGER NOT NULL DEFAULT 0,
    "total_amount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "booking_pkey" PRIMARY KEY ("booking_id")
);

-- CreateTable
CREATE TABLE "ticket_type" (
    "ticket_type_id" SERIAL NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "description" VARCHAR(255),

    CONSTRAINT "ticket_type_pkey" PRIMARY KEY ("ticket_type_id")
);

-- CreateTable
CREATE TABLE "ticket" (
    "ticket_id" SERIAL NOT NULL,
    "ticket_code" VARCHAR(12) NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "showtime_id" INTEGER NOT NULL,
    "seat_id" INTEGER NOT NULL,
    "ticket_type_id" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "printed_at" TIMESTAMPTZ(6),
    "printed_by" INTEGER,
    "checked_in_at" TIMESTAMPTZ(6),
    "checked_in_by" INTEGER,

    CONSTRAINT "ticket_pkey" PRIMARY KEY ("ticket_id")
);

-- CreateTable
CREATE TABLE "payment" (
    "payment_id" SERIAL NOT NULL,
    "booking_id" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "payment_method" NOT NULL,
    "status" "payment_status" NOT NULL,
    "transaction_code" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),
    "refunded_at" TIMESTAMPTZ(6),

    CONSTRAINT "payment_pkey" PRIMARY KEY ("payment_id")
);

-- CreateTable
CREATE TABLE "product" (
    "product_id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" "product_category" NOT NULL,
    "price" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "product_pkey" PRIMARY KEY ("product_id")
);

-- CreateTable
CREATE TABLE "booking_product" (
    "booking_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,

    CONSTRAINT "booking_product_pkey" PRIMARY KEY ("booking_id","product_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "genre_name_key" ON "genre"("name");

-- CreateIndex
CREATE INDEX "movie_genre_genre_id_idx" ON "movie_genre"("genre_id");

-- CreateIndex
CREATE INDEX "showtime_room_id_start_time_idx" ON "showtime"("room_id", "start_time");

-- CreateIndex
CREATE INDEX "showtime_movie_id_idx" ON "showtime"("movie_id");

-- CreateIndex
CREATE UNIQUE INDEX "room_cinema_id_name_key" ON "room"("cinema_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "seat_type_name_key" ON "seat_type"("name");

-- CreateIndex
CREATE UNIQUE INDEX "seat_room_id_seat_row_seat_number_key" ON "seat"("room_id", "seat_row", "seat_number");

-- CreateIndex
CREATE UNIQUE INDEX "employee_email_key" ON "employee"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customer_email_key" ON "customer"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customer_phone_key" ON "customer"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "voucher_code_key" ON "voucher"("code");

-- CreateIndex
CREATE UNIQUE INDEX "booking_booking_code_key" ON "booking"("booking_code");

-- CreateIndex
CREATE INDEX "booking_showtime_id_idx" ON "booking"("showtime_id");

-- CreateIndex
CREATE INDEX "booking_customer_id_idx" ON "booking"("customer_id");

-- CreateIndex
CREATE INDEX "booking_voucher_id_idx" ON "booking"("voucher_id");

-- CreateIndex
CREATE INDEX "booking_created_at_idx" ON "booking"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "booking_booking_id_showtime_id_key" ON "booking"("booking_id", "showtime_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_type_name_key" ON "ticket_type"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_ticket_code_key" ON "ticket"("ticket_code");

-- CreateIndex
CREATE INDEX "ticket_booking_id_idx" ON "ticket"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_showtime_id_seat_id_key" ON "ticket"("showtime_id", "seat_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transaction_code_key" ON "payment"("transaction_code");

-- CreateIndex
CREATE INDEX "payment_booking_id_idx" ON "payment"("booking_id");

-- AddForeignKey
ALTER TABLE "movie_genre" ADD CONSTRAINT "movie_genre_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movie"("movie_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movie_genre" ADD CONSTRAINT "movie_genre_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genre"("genre_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "showtime" ADD CONSTRAINT "showtime_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movie"("movie_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "showtime" ADD CONSTRAINT "showtime_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "room"("room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room" ADD CONSTRAINT "room_cinema_id_fkey" FOREIGN KEY ("cinema_id") REFERENCES "cinema"("cinema_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat" ADD CONSTRAINT "seat_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "room"("room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat" ADD CONSTRAINT "seat_seat_type_id_fkey" FOREIGN KEY ("seat_type_id") REFERENCES "seat_type"("seat_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee" ADD CONSTRAINT "employee_cinema_id_fkey" FOREIGN KEY ("cinema_id") REFERENCES "cinema"("cinema_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_showtime_id_fkey" FOREIGN KEY ("showtime_id") REFERENCES "showtime"("showtime_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("customer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_voucher_id_fkey" FOREIGN KEY ("voucher_id") REFERENCES "voucher"("voucher_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_booking_id_showtime_id_fkey" FOREIGN KEY ("booking_id", "showtime_id") REFERENCES "booking"("booking_id", "showtime_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_seat_id_fkey" FOREIGN KEY ("seat_id") REFERENCES "seat"("seat_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_ticket_type_id_fkey" FOREIGN KEY ("ticket_type_id") REFERENCES "ticket_type"("ticket_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_printed_by_fkey" FOREIGN KEY ("printed_by") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_checked_in_by_fkey" FOREIGN KEY ("checked_in_by") REFERENCES "employee"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("booking_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_product" ADD CONSTRAINT "booking_product_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("booking_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_product" ADD CONSTRAINT "booking_product_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("product_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== CHECK và index một phần (Prisma schema không biểu diễn được) =====

ALTER TABLE "movie" ADD CONSTRAINT "movie_duration_chk" CHECK (duration_min > 0);

ALTER TABLE "showtime" ADD CONSTRAINT "showtime_base_price_chk" CHECK (base_price > 0);
ALTER TABLE "showtime" ADD CONSTRAINT "showtime_time_chk" CHECK (end_time > start_time);

ALTER TABLE "seat_type" ADD CONSTRAINT "seat_type_surcharge_chk" CHECK (surcharge >= 0);

ALTER TABLE "seat" ADD CONSTRAINT "seat_number_chk" CHECK (seat_number > 0);

ALTER TABLE "employee" ADD CONSTRAINT "employee_phone_chk" CHECK (phone ~ '^[0-9]{10}$');
ALTER TABLE "employee" ADD CONSTRAINT "employee_admin_cinema_chk" CHECK ((role = 'admin') = (cinema_id IS NULL));

ALTER TABLE "customer" ADD CONSTRAINT "customer_phone_chk" CHECK (phone ~ '^[0-9]{10}$');
ALTER TABLE "customer" ADD CONSTRAINT "customer_loyalty_points_chk" CHECK (loyalty_points >= 0);

ALTER TABLE "voucher" ADD CONSTRAINT "voucher_min_order_chk" CHECK (min_order_amount >= 0);
ALTER TABLE "voucher" ADD CONSTRAINT "voucher_usage_limit_chk" CHECK (usage_limit > 0);
ALTER TABLE "voucher" ADD CONSTRAINT "voucher_value_chk" CHECK (discount_value > 0 AND (discount_type <> 'percent' OR discount_value <= 100));
ALTER TABLE "voucher" ADD CONSTRAINT "voucher_dates_chk" CHECK (end_date > start_date);

ALTER TABLE "booking" ADD CONSTRAINT "booking_discount_amount_chk" CHECK (discount_amount >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_points_used_chk" CHECK (points_used >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_points_earned_chk" CHECK (points_earned >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_total_amount_chk" CHECK (total_amount >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_owner_chk" CHECK (customer_id IS NOT NULL OR employee_id IS NOT NULL);
ALTER TABLE "booking" ADD CONSTRAINT "booking_points_need_customer_chk" CHECK (points_used = 0 OR customer_id IS NOT NULL);
ALTER TABLE "booking" ADD CONSTRAINT "booking_counter_no_points_chk" CHECK (points_used = 0 OR employee_id IS NULL);
ALTER TABLE "booking" ADD CONSTRAINT "booking_earn_need_customer_chk" CHECK (points_earned = 0 OR customer_id IS NOT NULL);
ALTER TABLE "booking" ADD CONSTRAINT "booking_discount_need_voucher_chk" CHECK (voucher_id IS NOT NULL OR discount_amount = 0);

ALTER TABLE "ticket_type" ADD CONSTRAINT "ticket_type_discount_chk" CHECK (discount >= 0);

ALTER TABLE "ticket" ADD CONSTRAINT "ticket_price_chk" CHECK (price >= 0);
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_printed_chk" CHECK (printed_by IS NULL OR printed_at IS NOT NULL);
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_checkin_pair_chk" CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL));

ALTER TABLE "payment" ADD CONSTRAINT "payment_amount_chk" CHECK (amount > 0);
ALTER TABLE "payment" ADD CONSTRAINT "payment_paid_at_chk" CHECK (status NOT IN ('success', 'refunded') OR paid_at IS NOT NULL);
ALTER TABLE "payment" ADD CONSTRAINT "payment_refunded_pair_chk" CHECK ((status = 'refunded') = (refunded_at IS NOT NULL));

ALTER TABLE "product" ADD CONSTRAINT "product_price_chk" CHECK (price > 0);

ALTER TABLE "booking_product" ADD CONSTRAINT "booking_product_quantity_chk" CHECK (quantity > 0);
ALTER TABLE "booking_product" ADD CONSTRAINT "booking_product_unit_price_chk" CHECK (unit_price >= 0);

-- Mỗi đơn chỉ một lần thanh toán thành công
CREATE UNIQUE INDEX "payment_one_success_per_booking" ON "payment"("booking_id") WHERE status = 'success';
