import { ArrowUpRight, CalendarDays, Clapperboard, MapPin, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { request, query, type Schedule } from '../api';
import { useAuth } from '../auth';
import { clock, dateOnly, today, venueName } from '../format';
import { Poster, Status, useLoad } from '../ui';
import { normalizeTitle, validDay } from '../customer/rules';
import { useLanguage } from '../customer/locale';
import { daysFrom, groupByFilm } from './rules';

const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function StaffSales() {
  const { user } = useAuth();
  const cinema = user?.role !== 'customer' ? user?.cinema : null;
  const { money } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [now, setNow] = useState(Date.now);
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [format, setFormat] = useState(params.get('format') ?? '');
  const [version, setVersion] = useState(params.get('version') ?? '');
  const current = today();
  const raw = params.get('date');
  const date = validDay(raw, current) ? raw : current;
  const week = daysFrom(current);
  const days = week.includes(date) ? week : daysFrom(date);
  const url = '/showtimes' + query({ cinemaId: cinema?.cinemaId, date });
  const data = useLoad(url, (signal) => request<Schedule[]>(url, { signal }), { refreshOnFocus: true });
  const shows = (data.data?.find((c) => c.cinemaId === cinema?.cinemaId)?.showtimes ?? []).filter(
    (show) => Date.parse(show.startTime) > now,
  );
  const term = normalizeTitle(search.trim());
  const filtered = shows.filter(
    (show) =>
      (!format || format === show.format) &&
      (!version || version === show.languageVersion) &&
      normalizeTitle(show.movie.title + ' ' + show.roomName).includes(term),
  );
  const groups = groupByFilm(filtered);
  const filters = { search: search || undefined, format: format || undefined, version: version || undefined };
  const hasFilters = Boolean(search || format || version);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 10000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  function pick(value: string) {
    if (validDay(value, current)) setParams({ date: value });
  }
  function clear() {
    setSearch('');
    setFormat('');
    setVersion('');
  }
  if (!cinema) return <Status>Chưa có rạp được phân công.</Status>;
  return (
    <section className="container-xl section pos" id="lich-chieu">
      <div className="pos-title">
        <div>
          <p className="place">
            <MapPin size={16} />
            {venueName(cinema.name)}
          </p>
          <h1>Bán vé tại quầy</h1>
        </div>
        <label className="desk-date">
          <CalendarDays size={17} />
          <input
            type="date"
            aria-label="Ngày chiếu"
            min={current}
            value={date}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
      </div>
      <div className="counter-days" role="group" aria-label="Lịch chiếu 7 ngày">
        {days.map((day) => (
          <button type="button" key={day} aria-pressed={date === day} onClick={() => pick(day)}>
            <span>{day === current ? 'Hôm nay' : day === week[1] ? 'Ngày mai' : weekday.format(new Date(day))}</span>
            <strong>{dateOnly(day).slice(0, 5)}</strong>
          </button>
        ))}
      </div>
      <div className="desk-filters" role="search" aria-label="Tìm suất chiếu">
        <div className="search-field">
          <Search size={18} />
          <input
            type="search"
            aria-label="Tìm phim hoặc phòng"
            placeholder="Tìm phim hoặc phòng…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" aria-label="Xóa từ khóa" onClick={() => setSearch('')}>
              <X size={16} />
            </button>
          )}
        </div>
        <select aria-label="Định dạng" value={format} onChange={(e) => setFormat(e.target.value)}>
          <option value="">Mọi định dạng</option>
          {['2D', '3D', 'IMAX'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select aria-label="Phiên bản" value={version} onChange={(e) => setVersion(e.target.value)}>
          <option value="">Mọi phiên bản</option>
          <option value="subtitle">Phụ đề</option>
          <option value="dubbed">Lồng tiếng</option>
        </select>
        {data.data && (
          <span className="desk-count" role="status">
            {groups.length} phim · {filtered.length} suất
          </span>
        )}
      </div>
      {!data.data ? (
        <Status error={data.error} retry={data.error ? data.retry : undefined} />
      ) : groups.length === 0 ? (
        <div className="panel state">
          <Clapperboard size={32} />
          <p>{shows.length ? 'Không có suất phù hợp với bộ lọc.' : 'Ngày này không còn suất đang mở bán.'}</p>
          {hasFilters && (
            <button className="text-link" onClick={clear}>
              Xóa bộ lọc
            </button>
          )}
          {!shows.length && (
            <button className="text-link" onClick={() => pick(daysFrom(date)[1])}>
              Xem ngày tiếp theo
            </button>
          )}
        </div>
      ) : (
        <div className="desk-films">
          {groups.map((group) => {
            const film = group[0].movie;
            return (
              <article key={film.movieId} className="desk-film">
                <Poster title={film.title} src={film.posterUrl} decorative eager={group === groups[0]} />
                <div className="desk-film-info">
                  <span className="pill">{film.ageRating}</span>
                  <h2>{film.title}</h2>
                </div>
                <div className="desk-times">
                  {group.map((show) => (
                    <Link
                      className="desk-show"
                      key={show.showtimeId}
                      to={'/staff/sales/' + show.showtimeId + query({ date, ...filters })}
                      aria-label={[
                        film.title,
                        clock(show.startTime),
                        show.roomName,
                        show.format,
                        show.languageVersion === 'dubbed' ? 'Lồng tiếng' : 'Phụ đề',
                        money(show.basePrice),
                      ].join(' · ')}
                    >
                      <span>
                        <strong>{clock(show.startTime)}</strong>
                        <b>{show.roomName}</b>
                        <ArrowUpRight size={15} />
                      </span>
                      <small>
                        {show.format} · {show.languageVersion === 'dubbed' ? 'Lồng tiếng' : 'Phụ đề'}
                      </small>
                      <span>{money(show.basePrice)}</span>
                    </Link>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
