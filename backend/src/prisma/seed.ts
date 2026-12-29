import {
  AgeRating,
  BookingStatus,
  DiscountType,
  EmployeeRole,
  Gender,
  LanguageVersion,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProductCategory,
  ScreenFormat,
  ShowtimeStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

import { type FilmSeed, demoFilms } from './demo-films';
import { PrismaService } from './prisma.service';
import { seedPopularCatalog } from './seed-popular-catalog';

const prisma = new PrismaService();

// Số ngẫu nhiên có hạt giống cố định: lần nào chạy cũng ra cùng dữ liệu, chỉ ngày giờ tính theo hôm nay
const createRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = createRandom(20261128);
const randomInt = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];

// Bỏ các ký tự dễ nhầm 0/O, 1/I
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const usedCodes = new Set<string>();
const makeCode = (length: number): string => {
  let code = '';
  do {
    code = Array.from({ length }, () => pick([...CODE_CHARS])).join('');
  } while (usedCodes.has(code));
  usedCodes.add(code);
  return code;
};

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const VN_OFFSET = 7 * HOUR;

// Ngày thuyết trình, giờ nào cũng có suất để demo (xem phần suất chiếu)
const DEMO_DATE = '2026-12-29';

// Ngày theo giờ Việt Nam, cách hôm nay offset ngày, dạng YYYY-MM-DD
const vnDate = (offset: number): string =>
  new Date(Date.now() + VN_OFFSET + offset * 24 * HOUR)
    .toISOString()
    .slice(0, 10);
const vnTime = (date: string, time: string) =>
  new Date(`${date}T${time}:00+07:00`);
const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * MINUTE);

const FORMAT_SURCHARGE: Record<ScreenFormat, number> = {
  [ScreenFormat.F2D]: 0,
  [ScreenFormat.F3D]: 30000,
  [ScreenFormat.IMAX]: 60000,
};

// Thứ 2 đến thứ 5 rẻ hơn cuối tuần, trước 12h rẻ hơn sau 12h
const basePriceOf = (start: Date, format: ScreenFormat): number => {
  const local = new Date(start.getTime() + VN_OFFSET);
  const weekday = local.getUTCDay();
  const isWeekend = weekday === 0 || weekday === 5 || weekday === 6;
  const price = isWeekend ? 105000 : local.getUTCHours() < 12 ? 75000 : 90000;
  return price + FORMAT_SURCHARGE[format];
};

async function main() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE booking_product, payment, ticket, booking, ticket_type, voucher, customer, employee,
       seat, seat_type, room, cinema, showtime, movie_genre, movie, genre, product RESTART IDENTITY CASCADE`,
  );

  const passwordHash = bcrypt.hashSync(
    process.env.SEED_PASSWORD ?? 'Cinema@123',
    10,
  );

  // ===== Danh mục =====

  const genreNames = [
    'Hành động',
    'Phiêu lưu',
    'Hoạt hình',
    'Hài',
    'Kinh dị',
    'Tình cảm',
    'Tâm lý',
    'Khoa học viễn tưởng',
  ];
  await prisma.genre.createMany({ data: genreNames.map((name) => ({ name })) });
  const genreId = (name: string) => genreNames.indexOf(name) + 1;

  const fictionalFilms: FilmSeed[] = [
    {
      title: 'Biệt Đội Bầu Trời',
      genres: ['Hành động', 'Phiêu lưu'],
      durationMin: 128,
      ageRating: AgeRating.T13,
      language: 'Tiếng Anh',
      director: 'James Carter',
      releaseOffset: -40,
    },
    {
      title: 'Mùa Hè Ở Hội An',
      genres: ['Tình cảm', 'Tâm lý'],
      durationMin: 112,
      ageRating: AgeRating.T13,
      language: 'Tiếng Việt',
      director: 'Nguyễn Minh Anh',
      releaseOffset: -30,
    },
    {
      title: 'Bóng Ma Nhà Số 7',
      genres: ['Kinh dị'],
      durationMin: 98,
      ageRating: AgeRating.T18,
      language: 'Tiếng Việt',
      director: 'Trần Quốc Bảo',
      releaseOffset: -25,
    },
    {
      title: 'Thám Tử Mèo Mun',
      genres: ['Hoạt hình', 'Hài'],
      durationMin: 95,
      ageRating: AgeRating.P,
      language: 'Tiếng Anh',
      director: 'Emma Lewis',
      releaseOffset: -20,
    },
    {
      title: 'Cuộc Chiến Sao Hỏa',
      genres: ['Khoa học viễn tưởng', 'Hành động'],
      durationMin: 150,
      ageRating: AgeRating.T16,
      language: 'Tiếng Anh',
      director: 'Robert Hayes',
      releaseOffset: -16,
    },
    {
      title: 'Chuyến Tàu Nửa Đêm',
      genres: ['Tâm lý', 'Kinh dị'],
      durationMin: 105,
      ageRating: AgeRating.T16,
      language: 'Tiếng Việt',
      director: 'Lê Hoàng Nam',
      releaseOffset: 10,
    },
  ];
  const movieInputs =
    process.env.SEED_CATALOG === 'real' ? demoFilms : fictionalFilms;
  for (const movie of movieInputs) {
    await prisma.movie.create({
      data: {
        title: movie.title,
        description:
          movie.description ??
          `Phim ${movie.genres.join(', ').toLowerCase()} của đạo diễn ${movie.director}`,
        posterUrl: movie.posterUrl,
        durationMin: movie.durationMin,
        releaseDate: new Date(`${vnDate(movie.releaseOffset)}T00:00:00Z`),
        ageRating: movie.ageRating,
        language: movie.language,
        director: movie.director,
        movieGenres: {
          create: movie.genres.map((name) => ({ genreId: genreId(name) })),
        },
      },
    });
  }
  const movies = await prisma.movie.findMany({ orderBy: { movieId: 'asc' } });
  const nowShowing = movies.slice(0, 5);

  await prisma.seatType.createMany({
    data: [
      { name: 'Standard', surcharge: 0 },
      { name: 'VIP', surcharge: 5000 },
      { name: 'Couple', surcharge: 25000, isCouple: true },
    ],
  });
  const seatTypes = await prisma.seatType.findMany();
  const seatTypeOf = (name: string) =>
    seatTypes.find((t) => t.name === name) ?? seatTypes[0];

  await prisma.ticketType.createMany({
    data: [
      { name: 'Người lớn', discount: 0 },
      {
        name: 'HSSV',
        discount: 15000,
        description: 'Xuất trình thẻ học sinh, sinh viên khi soát vé',
      },
      { name: 'Trẻ em', discount: 20000, description: 'Dưới 13 tuổi' },
    ],
  });
  const ticketTypes = await prisma.ticketType.findMany({
    orderBy: { ticketTypeId: 'asc' },
  });

  await prisma.product.createMany({
    data: [
      { name: 'Bắp rang bơ', category: ProductCategory.food, price: 45000 },
      { name: 'Bắp phô mai', category: ProductCategory.food, price: 55000 },
      { name: 'Coca-Cola', category: ProductCategory.drink, price: 30000 },
      { name: 'Nước suối', category: ProductCategory.drink, price: 20000 },
      {
        name: 'Combo 1 bắp 1 nước',
        category: ProductCategory.combo,
        price: 65000,
      },
      {
        name: 'Combo 1 bắp 2 nước',
        category: ProductCategory.combo,
        price: 85000,
      },
    ],
  });
  const products = await prisma.product.findMany();

  await prisma.voucher.createMany({
    data: [
      {
        code: 'GIAM10',
        description: 'Giảm 10% cho đơn từ 100.000đ',
        discountType: DiscountType.percent,
        discountValue: 10,
        minOrderAmount: 100000,
        startDate: vnTime(vnDate(-30), '00:00'),
        endDate: vnTime(vnDate(30), '23:59'),
        usageLimit: 100,
      },
      {
        code: 'TRU50K',
        description: 'Giảm 50.000đ cho đơn từ 200.000đ',
        discountType: DiscountType.fixed,
        discountValue: 50000,
        minOrderAmount: 200000,
        startDate: vnTime(vnDate(-30), '00:00'),
        endDate: vnTime(vnDate(30), '23:59'),
        usageLimit: 50,
      },
      {
        code: 'HETHAN',
        description: 'Voucher đã hết hạn',
        discountType: DiscountType.percent,
        discountValue: 20,
        startDate: vnTime(vnDate(-60), '00:00'),
        endDate: vnTime(vnDate(-31), '23:59'),
      },
    ],
  });
  const vouchers = await prisma.voucher.findMany();
  const voucherOf = (code: string) => vouchers.find((v) => v.code === code);

  // ===== Rạp, phòng, ghế =====

  const cinemaInputs = [
    {
      name: 'CinemaX Bách Khoa',
      address: '1 Đại Cồ Việt, Hai Bà Trưng',
      hotline: '0243868001',
      key: 'bk',
    },
    {
      name: 'CinemaX Cầu Giấy',
      address: '241 Xuân Thủy, Cầu Giấy',
      hotline: '0243868002',
      key: 'cg',
    },
  ];
  const roomInputs = [
    {
      name: 'P1',
      roomType: ScreenFormat.F2D,
      rows: 'ABCDEFGH',
      perRow: 12,
      vipRows: 'DEF',
    },
    {
      name: 'P2',
      roomType: ScreenFormat.F3D,
      rows: 'ABCDEFGH',
      perRow: 12,
      vipRows: 'DEF',
    },
    {
      name: 'P3',
      roomType: ScreenFormat.IMAX,
      rows: 'ABCDEFGHIJ',
      perRow: 14,
      vipRows: 'EFG',
    },
  ];
  for (const cinemaInput of cinemaInputs) {
    const cinema = await prisma.cinema.create({
      data: {
        name: cinemaInput.name,
        address: cinemaInput.address,
        city: 'Hà Nội',
        hotline: cinemaInput.hotline,
      },
    });
    for (const roomInput of roomInputs) {
      const room = await prisma.room.create({
        data: {
          cinemaId: cinema.cinemaId,
          name: roomInput.name,
          roomType: roomInput.roomType,
        },
      });
      // Hàng cuối là ghế đôi, số ghế mỗi hàng chẵn nên ghế lẻ n đi cặp với n+1
      const lastRow = roomInput.rows[roomInput.rows.length - 1];
      await prisma.seat.createMany({
        data: [...roomInput.rows].flatMap((row) =>
          Array.from({ length: roomInput.perRow }, (_, i) => ({
            roomId: room.roomId,
            seatRow: row,
            seatNumber: i + 1,
            seatTypeId: (row === lastRow
              ? seatTypeOf('Couple')
              : roomInput.vipRows.includes(row)
                ? seatTypeOf('VIP')
                : seatTypeOf('Standard')
            ).seatTypeId,
          })),
        ),
      });
    }
  }
  const cinemas = await prisma.cinema.findMany({
    orderBy: { cinemaId: 'asc' },
  });
  const rooms = await prisma.room.findMany({
    include: { seats: { include: { seatType: true } } },
    orderBy: { roomId: 'asc' },
  });

  // ===== Tài khoản =====

  await prisma.employee.create({
    data: {
      fullName: 'Quản trị chuỗi',
      email: 'admin@cinemax.vn',
      phone: '0900000001',
      passwordHash,
      role: EmployeeRole.admin,
      hiredDate: new Date('2025-01-01T00:00:00Z'),
    },
  });
  for (const [index, cinema] of cinemas.entries()) {
    const key = cinemaInputs[index].key;
    await prisma.employee.createMany({
      data: [
        {
          role: EmployeeRole.manager,
          email: `manager.${key}@cinemax.vn`,
          fullName: `Quản lý ${cinema.name}`,
        },
        {
          role: EmployeeRole.staff,
          email: `staff1.${key}@cinemax.vn`,
          fullName: `Nhân viên 1 ${cinema.name}`,
        },
        {
          role: EmployeeRole.staff,
          email: `staff2.${key}@cinemax.vn`,
          fullName: `Nhân viên 2 ${cinema.name}`,
        },
      ].map((employee, i) => ({
        ...employee,
        cinemaId: cinema.cinemaId,
        phone: `09${index + 1}${String(i + 1).padStart(7, '0')}`,
        passwordHash,
        hiredDate: new Date('2025-03-01T00:00:00Z'),
      })),
    });
  }
  const staffsOf = async (cinemaId: number) =>
    prisma.employee.findMany({
      where: { cinemaId, role: EmployeeRole.staff },
    });
  const staffByCinema = new Map<number, Awaited<ReturnType<typeof staffsOf>>>();
  for (const cinema of cinemas) {
    staffByCinema.set(cinema.cinemaId, await staffsOf(cinema.cinemaId));
  }

  await prisma.customer.createMany({
    data: [
      {
        fullName: 'Nguyễn Văn An',
        email: 'an.nguyen@gmail.com',
        phone: '0912000001',
        dob: '2003-05-12',
        gender: Gender.male,
      },
      {
        fullName: 'Trần Thị Bình',
        email: 'binh.tran@gmail.com',
        phone: '0912000002',
        dob: '2004-09-20',
        gender: Gender.female,
      },
      {
        fullName: 'Lê Minh Châu',
        email: 'chau.le@gmail.com',
        phone: '0912000003',
        dob: '1998-01-03',
        gender: Gender.female,
      },
      {
        fullName: 'Phạm Quốc Dũng',
        email: 'dung.pham@gmail.com',
        phone: '0912000004',
        dob: '1995-11-30',
        gender: Gender.male,
      },
      {
        fullName: 'Hoàng Gia Huy',
        email: 'huy.hoang@gmail.com',
        phone: '0912000005',
        dob: '2005-07-07',
        gender: Gender.male,
      },
    ].map((customer) => ({
      ...customer,
      dob: new Date(`${customer.dob}T00:00:00Z`),
      passwordHash,
    })),
  });
  const customers = await prisma.customer.findMany();

  // ===== Suất chiếu: 14 ngày trước đến 7 ngày sau =====

  // Ngày demo: cả rạp đầu tiên chỉ chiếu A Quiet Place, các phòng thay nhau liền suất từ 07:00
  // Giờ nào cũng có suất sắp chiếu để bán vé và soát vé ngay, phim khác tự xếp sang ngày khác
  const demoCinemaId = cinemas[0].cinemaId;
  await seedPopularCatalog(prisma, { date: DEMO_DATE, cinemaId: demoCinemaId });
  const demoMovie = await prisma.movie.findFirstOrThrow({
    where: { title: 'A Quiet Place' },
  });
  const demoRooms = rooms.filter((room) => room.cinemaId === demoCinemaId);
  // 90 phút + 15 phút dọn, 3 phòng: 35 phút một suất
  const demoStep = Math.ceil((demoMovie.durationMin + 15) / demoRooms.length);
  const demoShowtimes: Prisma.ShowtimeCreateManyInput[] = [];
  for (
    let startTime = vnTime(DEMO_DATE, '07:00');
    startTime <= vnTime(DEMO_DATE, '23:30');
    startTime = addMinutes(startTime, demoStep)
  ) {
    demoShowtimes.push({
      movieId: demoMovie.movieId,
      roomId: demoRooms[demoShowtimes.length % demoRooms.length].roomId,
      format: ScreenFormat.F2D,
      languageVersion: LanguageVersion.subtitle,
      startTime,
      endTime: addMinutes(startTime, demoMovie.durationMin + 15),
      basePrice: basePriceOf(startTime, ScreenFormat.F2D),
    });
  }
  await prisma.showtime.createMany({ data: demoShowtimes });

  const popularShowtimes = await prisma.showtime.findMany({
    select: { roomId: true, startTime: true, endTime: true },
  });
  const slots = ['09:30', '13:00', '16:30', '20:00'];
  const showtimeData: {
    movieId: number;
    roomId: number;
    format: ScreenFormat;
    languageVersion: LanguageVersion;
    startTime: Date;
    endTime: Date;
    basePrice: number;
  }[] = [];
  for (let offset = -14; offset <= 7; offset++) {
    const date = vnDate(offset);
    for (const room of rooms) {
      // Phòng IMAX có thêm suất khuya, kết thúc sau nửa đêm
      const roomSlots =
        room.roomType === ScreenFormat.IMAX ? [...slots, '23:15'] : slots;
      roomSlots.forEach((slot, slotIndex) => {
        const movie =
          room.roomType === ScreenFormat.IMAX
            ? nowShowing[slotIndex % 2 === 0 ? 4 : 0]
            : nowShowing[(offset + 14 + slotIndex + room.roomId) % 5];
        const format =
          room.roomType === ScreenFormat.F2D
            ? ScreenFormat.F2D
            : room.roomType === ScreenFormat.F3D
              ? slotIndex % 2 === 0
                ? ScreenFormat.F3D
                : ScreenFormat.F2D
              : ScreenFormat.IMAX;
        const startTime = vnTime(date, slot);
        const endTime = addMinutes(startTime, movie.durationMin + 15);
        // Fit the original demo screenings around the popular programme.
        if (
          popularShowtimes.some(
            (show) =>
              show.roomId === room.roomId &&
              show.startTime < endTime &&
              show.endTime > startTime,
          )
        )
          return;

        showtimeData.push({
          movieId: movie.movieId,
          roomId: room.roomId,
          format,
          languageVersion:
            movie.language === 'Tiếng Anh' && slotIndex % 2 === 1
              ? LanguageVersion.dubbed
              : LanguageVersion.subtitle,
          startTime,
          endTime,
          basePrice: basePriceOf(startTime, format),
        });
      });
    }
  }
  await prisma.showtime.createMany({ data: showtimeData });
  const showtimes = await prisma.showtime.findMany({
    include: { room: true },
    orderBy: { showtimeId: 'asc' },
  });

  // ===== Đơn hàng =====

  const now = new Date();
  const takenSeats = new Map<number, Set<number>>();
  const roomOf = (roomId: number) => rooms.find((r) => r.roomId === roomId)!;

  // Ghế còn trống của suất: ghế thường hoặc VIP, hoặc một cặp ghế đôi
  const pickSeats = (
    showtimeId: number,
    roomId: number,
    count: number,
    couple: boolean,
  ) => {
    const taken = takenSeats.get(showtimeId) ?? new Set<number>();
    takenSeats.set(showtimeId, taken);
    const seats = roomOf(roomId).seats;
    if (couple) {
      const pairs = seats.filter(
        (s) =>
          s.seatType.isCouple && s.seatNumber % 2 === 1 && !taken.has(s.seatId),
      );
      const first = pick(pairs);
      const second = seats.find(
        (s) =>
          s.seatRow === first.seatRow && s.seatNumber === first.seatNumber + 1,
      )!;
      [first, second].forEach((s) => taken.add(s.seatId));
      return [first, second];
    }
    const free = seats.filter(
      (s) => !s.seatType.isCouple && !taken.has(s.seatId),
    );
    const chosen: typeof free = [];
    while (chosen.length < count) {
      const seat = pick(free.filter((s) => !chosen.includes(s)));
      chosen.push(seat);
    }
    chosen.forEach((s) => taken.add(s.seatId));
    return chosen;
  };

  type TBookingPlan = {
    showtime: (typeof showtimes)[number];
    online: boolean;
    member: boolean;
    checkIn: boolean;
    printed: boolean;
    status: BookingStatus;
    refundedAt?: Date;
  };

  const createBooking = async (
    db: Prisma.TransactionClient,
    plan: TBookingPlan,
  ) => {
    const { showtime } = plan;
    const staffs = staffByCinema.get(showtime.room.cinemaId)!;
    const seller = plan.online ? null : pick(staffs);
    const customer = plan.online || plan.member ? pick(customers) : null;
    const couple = random() < 0.12;
    const seats = pickSeats(
      showtime.showtimeId,
      showtime.roomId,
      randomInt(1, 4),
      couple,
    );
    // In vé trước ít nhất 18 phút, soát vé trong 15 phút cuối, nên vé luôn in trước khi vào cửa
    const createdAt = plan.online
      ? addMinutes(showtime.startTime, -randomInt(60, 72 * 60))
      : addMinutes(showtime.startTime, -randomInt(20, 90));

    const tickets = seats.map((seat) => {
      const ticketType =
        random() < 0.75 ? ticketTypes[0] : pick(ticketTypes.slice(1));
      return {
        ticketCode: makeCode(10),
        seatId: seat.seatId,
        ticketTypeId: ticketType.ticketTypeId,
        price: Math.max(
          showtime.basePrice + seat.seatType.surcharge - ticketType.discount,
          0,
        ),
      };
    });
    const bookingProducts =
      random() < 0.5
        ? [...new Set([pick(products), pick(products)])].map((product) => ({
            productId: product.productId,
            quantity: randomInt(1, 2),
            unitPrice: product.price,
          }))
        : [];
    const subtotal =
      tickets.reduce((sum, t) => sum + t.price, 0) +
      bookingProducts.reduce((sum, p) => sum + p.quantity * p.unitPrice, 0);

    const voucher =
      plan.online && random() < 0.2
        ? subtotal >= 200000
          ? voucherOf('TRU50K')
          : subtotal >= 100000
            ? voucherOf('GIAM10')
            : undefined
        : undefined;
    const discountAmount = !voucher
      ? 0
      : voucher.discountType === DiscountType.percent
        ? Math.floor((subtotal * voucher.discountValue) / 100)
        : Math.min(voucher.discountValue, subtotal);
    const totalAmount = subtotal - discountAmount;
    const pointsEarned = customer
      ? Math.floor((totalAmount * 5) / 100 / 1000)
      : 0;

    const paidAt = addMinutes(createdAt, 2);
    const printedAt = plan.online
      ? addMinutes(showtime.startTime, -randomInt(20, 40))
      : paidAt;
    const method = plan.online
      ? pick([PaymentMethod.card, PaymentMethod.e_wallet])
      : pick([PaymentMethod.cash, PaymentMethod.cash, PaymentMethod.card]);
    const isPaid = plan.status !== BookingStatus.pending;

    await db.booking.create({
      data: {
        bookingCode: makeCode(8),
        showtimeId: showtime.showtimeId,
        customerId: customer?.customerId ?? null,
        employeeId: seller?.employeeId ?? null,
        voucherId: voucher?.voucherId ?? null,
        createdAt,
        status: plan.status,
        discountAmount,
        pointsEarned,
        totalAmount,
        tickets: {
          createMany: {
            data: tickets.map((ticket) => {
              const checkedIn = plan.checkIn
                ? {
                    checkedInAt: addMinutes(
                      showtime.startTime,
                      -randomInt(2, 15),
                    ),
                    checkedInBy: pick(staffs).employeeId,
                  }
                : {};
              const printed =
                plan.printed || !plan.online
                  ? {
                      printedAt,
                      printedBy: plan.online
                        ? random() < 0.5
                          ? null
                          : pick(staffs).employeeId
                        : seller!.employeeId,
                    }
                  : {};
              return { ...ticket, ...printed, ...checkedIn };
            }),
          },
        },
        bookingProducts: { createMany: { data: bookingProducts } },
        payments: isPaid
          ? {
              create: {
                amount: totalAmount,
                method,
                status: plan.refundedAt
                  ? PaymentStatus.refunded
                  : PaymentStatus.success,
                transactionCode:
                  method === PaymentMethod.cash ? null : `TX${makeCode(12)}`,
                createdAt: paidAt,
                paidAt,
                refundedAt: plan.refundedAt ?? null,
              },
            }
          : undefined,
      },
    });
  };

  // Suất 20:00 cách đây 5 ngày ở phòng P1 rạp đầu tiên bị rạp huỷ
  const cancelledStart = vnTime(vnDate(-5), '20:00').getTime();
  const cancelledShowtime = showtimes.find(
    (s) =>
      s.room.cinemaId === cinemas[0].cinemaId &&
      s.room.name === 'P1' &&
      s.startTime.getTime() === cancelledStart,
  )!;

  const pastShowtimes = showtimes.filter(
    (s) => s.endTime < now && s.showtimeId !== cancelledShowtime.showtimeId,
  );

  // Vé của suất đã chiếu và suất bị huỷ sẽ bị trg_ticket_before_insert chặn, nên tắt riêng trigger đó khi chèn
  // Tắt và bật lại trong cùng một transaction: seed lỗi giữa chừng thì trigger vẫn còn bật
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`ALTER TABLE ticket DISABLE TRIGGER trg_ticket_before_insert`;

      // Đơn của các suất đã chiếu: đa số đã vào cửa, một phần bỏ suất
      for (let i = 0; i < 45; i++) {
        await createBooking(tx, {
          showtime: pick(pastShowtimes),
          online: random() < 0.6,
          member: random() < 0.5,
          checkIn: random() < 0.8,
          printed: random() < 0.6,
          status: BookingStatus.paid,
        });
      }

      // Đơn đã thanh toán của suất bị huỷ chuyển cancelled, tiền đã hoàn, vé giữ làm lịch sử
      await tx.showtime.update({
        where: { showtimeId: cancelledShowtime.showtimeId },
        data: { status: ShowtimeStatus.cancelled },
      });
      for (let i = 0; i < 3; i++) {
        await createBooking(tx, {
          showtime: cancelledShowtime,
          online: true,
          member: true,
          checkIn: false,
          printed: false,
          status: BookingStatus.cancelled,
          refundedAt: addMinutes(cancelledShowtime.startTime, -30),
        });
      }

      await tx.$executeRaw`ALTER TABLE ticket ENABLE TRIGGER trg_ticket_before_insert`;
    },
    { timeout: 60000 },
  );

  // Đơn treo quá hạn: chưa thanh toán, đã tự huỷ, vé đã xoá để trả ghế
  for (let i = 0; i < 2; i++) {
    const showtime = pick(pastShowtimes);
    await prisma.booking.create({
      data: {
        bookingCode: makeCode(8),
        showtimeId: showtime.showtimeId,
        customerId: pick(customers).customerId,
        createdAt: addMinutes(showtime.startTime, -randomInt(120, 600)),
        status: BookingStatus.cancelled,
      },
    });
  }

  // Đơn của các suất sắp chiếu trong 2 ngày tới: đã thanh toán, chưa vào cửa
  const upcomingShowtimes = showtimes.filter(
    (s) =>
      s.startTime > addMinutes(now, 60) &&
      s.startTime < addMinutes(now, 2 * 24 * 60),
  );
  for (let i = 0; i < 10; i++) {
    await createBooking(prisma, {
      showtime: pick(upcomingShowtimes),
      online: random() < 0.7,
      member: random() < 0.5,
      checkIn: false,
      printed: false,
      status: BookingStatus.paid,
    });
  }

  // Số dư điểm = tổng điểm được cộng trừ tổng điểm đã dùng của các đơn đã thanh toán
  await prisma.$executeRawUnsafe(`
    UPDATE customer c SET loyalty_points = COALESCE((
      SELECT SUM(b.points_earned - b.points_used) FROM booking b
      WHERE b.customer_id = c.customer_id AND b.status = 'paid'
    ), 0)
  `);

  const counts = {
    cinemas: await prisma.cinema.count(),
    rooms: await prisma.room.count(),
    seats: await prisma.seat.count(),
    movies: await prisma.movie.count(),
    showtimes: await prisma.showtime.count(),
    employees: await prisma.employee.count(),
    customers: await prisma.customer.count(),
    bookings: await prisma.booking.count(),
    tickets: await prisma.ticket.count(),
    payments: await prisma.payment.count(),
  };
  console.log('Seed xong:', counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
