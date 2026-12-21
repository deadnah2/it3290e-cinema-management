import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CBadRequestException } from '@shared/custom-http-exception';

import { IJwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

import { CurrentUser } from '@src/decorators/current-user.decorator';
import { JwtAuth } from '@src/decorators/jwt-auth.decorator';
import { Roles } from '@src/decorators/roles.decorator';
import { TransformResponseInterceptor } from '@src/interceptors/transform-response.interceptor';
import { PrismaService } from '@src/prisma/prisma.service';

import { PeriodDto } from './management.dto';

@Controller('management')
@ApiTags('Reports')
@ApiBearerAuth()
@JwtAuth()
@Roles('manager', 'admin')
@UseInterceptors(TransformResponseInterceptor)
export class ReportsController {
  constructor(private readonly db: PrismaService) {}
  @Get('report')
  report(@CurrentUser() user: IJwtPayload, @Query() { from, to }: PeriodDto) {
    const start = new Date(from + 'T00:00:00+07:00');
    const until = new Date(
      new Date(to + 'T00:00:00+07:00').getTime() + 86400000,
    );
    if (until <= start || until.getTime() - start.getTime() > 31 * 86400000)
      throw new CBadRequestException('Report', 'Khoảng ngày không hợp lệ');
    // Một dòng mỗi phim, rạp và ngày chiếu. Cộng doanh thu sau khi nhóm vé theo suất.
    return this.db.$queryRaw`
    WITH shows AS (
      SELECT * FROM v_showtime_occupancy
      WHERE start_time >= ${start} AND start_time < ${until}
      AND (${user.role === 'admin'} OR cinema_id=${user.cinemaId}::int)
    ), totals AS (
      SELECT t.showtime_id, sum(t.revenue) AS revenue
      FROM v_ticket_revenue t JOIN shows s USING (showtime_id)
      GROUP BY t.showtime_id
    )
    SELECT to_char(s.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,
      c.cinema_id AS "cinemaId", c.name AS cinema, m.movie_id AS "movieId", m.title,
      count(*)::int AS screenings, sum(s.seat_count)::int AS capacity,
      sum(s.sold_count)::int AS sold, sum(s.checked_in_count)::int AS admitted,
      coalesce(sum(t.revenue),0)::float8 AS revenue
    FROM shows s JOIN cinema c USING (cinema_id) JOIN movie m USING (movie_id)
    LEFT JOIN totals t USING (showtime_id)
    GROUP BY 1,2,3,4,5 ORDER BY 1,2,4`;
  }
}
