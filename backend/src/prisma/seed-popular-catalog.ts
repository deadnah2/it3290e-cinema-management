import { PrismaClient } from '@prisma/client';

import { popularFilms } from './popular-films';

const minute = 60_000;
const day = 24 * 60 * minute;
const localOffset = 7 * 60 * minute;
const screeningTimes = [
  '10:00',
  '10:15',
  '13:30',
  '13:45',
  '17:00',
  '17:15',
  '20:30',
  '20:45',
  '22:30',
];

// skip: bỏ trống một ngày của một rạp, seed dành ngày đó cho suất demo
export async function seedPopularCatalog(
  prisma: PrismaClient,
  skip?: { date: string; cinemaId: number },
) {
  const now = new Date();
  const dates = Array.from({ length: 7 }, (_, index) =>
    new Date(now.getTime() + localOffset + index * day)
      .toISOString()
      .slice(0, 10),
  );

  return prisma.$transaction(
    async (tx) => {
      // Serialize imports and use the same room locks as the showtime trigger.
      await tx.$queryRaw`SELECT room_id FROM room ORDER BY room_id FOR UPDATE`;
      const rooms = await tx.room.findMany({
        where: { seats: { some: { isActive: true } } },
        select: { roomId: true, cinemaId: true },
        orderBy: { roomId: 'asc' },
      });
      if (!rooms.length)
        throw new Error(
          'Seed a demo database with cinemas, rooms, and seats first.',
        );

      const cinemaIds = [...new Set(rooms.map((room) => room.cinemaId))];
      const slots = dates
        .flatMap((date) =>
          screeningTimes.flatMap((time) => {
            const startTime = new Date(`${date}T${time}:00+07:00`);
            return rooms.map((room) => ({ ...room, date, startTime }));
          }),
        )
        .filter(
          (slot) =>
            slot.startTime > now &&
            !(slot.date === skip?.date && slot.cinemaId === skip.cinemaId),
        );

      const scheduled = await tx.showtime.findMany({
        where: { endTime: { gt: now }, status: 'scheduled' },
        select: { roomId: true, movieId: true, startTime: true, endTime: true },
      });
      const genreNames = [
        ...new Set(popularFilms.flatMap((film) => film.genres)),
      ];
      await tx.genre.createMany({
        data: genreNames.map((name) => ({ name })),
        skipDuplicates: true,
      });
      const genres = await tx.genre.findMany({
        where: { name: { in: genreNames } },
      });
      let addedMovies = 0;
      let addedShowtimes = 0;

      for (const film of popularFilms) {
        const { comingSoon, genres: filmGenres, ...metadata } = film;
        let movie = await tx.movie.findFirst({
          where: { title: metadata.title, posterUrl: metadata.posterUrl },
          select: { movieId: true, releaseDate: true, durationMin: true },
        });
        if (!movie) {
          movie = await tx.movie.create({
            data: {
              ...metadata,
              releaseDate: new Date(dates[comingSoon ? 3 : 0]),
              movieGenres: {
                create: genres
                  .filter((genre) =>
                    filmGenres.some((name) => name === genre.name),
                  )
                  .map((genre) => ({ genreId: genre.genreId })),
              },
            },
            select: { movieId: true, releaseDate: true, durationMin: true },
          });
          addedMovies++;
        }

        const { movieId, releaseDate, durationMin } = movie;
        for (const cinemaId of cinemaIds) {
          const cinemaRooms = rooms.filter(
            (room) => room.cinemaId === cinemaId,
          );
          if (
            scheduled.some(
              (show) =>
                show.movieId === movieId &&
                show.startTime > now &&
                cinemaRooms.some((room) => room.roomId === show.roomId),
            )
          )
            continue;

          // Existing screenings and bookings remain in place. Place the demo film in a free slot.
          const duration = (durationMin + 15) * minute;
          const firstDate = releaseDate.toISOString().slice(0, 10);
          const slot = slots.find(
            (candidate) =>
              candidate.cinemaId === cinemaId &&
              candidate.date >= firstDate &&
              !scheduled.some(
                (show) =>
                  show.roomId === candidate.roomId &&
                  show.startTime.getTime() <
                    candidate.startTime.getTime() + duration &&
                  show.endTime > candidate.startTime,
              ),
          );
          if (!slot)
            throw new Error(
              `No free demo screening slot for ${film.title} at cinema ${cinemaId} this week.`,
            );

          const endTime = new Date(slot.startTime.getTime() + duration);
          const showtime = await tx.showtime.create({
            data: {
              movieId,
              roomId: slot.roomId,
              startTime: slot.startTime,
              endTime,
              format: 'F2D',
              languageVersion: 'subtitle',
              basePrice: 90_000,
            },
            select: {
              roomId: true,
              movieId: true,
              startTime: true,
              endTime: true,
            },
          });
          scheduled.push(showtime);
          addedShowtimes++;
        }
      }
      return { films: popularFilms.length, addedMovies, addedShowtimes };
    },
    { timeout: 30_000 },
  );
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedPopularCatalog(prisma)
    .then((summary) => console.log('Popular demo catalogue:', summary))
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
