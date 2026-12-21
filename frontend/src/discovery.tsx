import { useLanguage } from './customer/locale';
import { Feature, Trailer } from './customer/Feature';
import { synopsis } from './customer/synopses';
import { catalogQuery, dateForFilm, normalizeTitle, validDay } from './customer/rules';
import { ArrowRight, CalendarDays, Clock3, MapPin, Phone, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { request, query, type Cinema, type Genre, type Movie, type Schedule, type Showtime } from './api';
import { venueName, clock, dateOnly, language, today } from './format';
import { PageHeading, Poster, Status, useLoad } from './ui';

export function Movies() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const searchInput = useRef<HTMLInputElement>(null);
  const status = params.get('status') === 'coming_soon' ? 'coming_soon' : 'now_showing';
  // The router can finish a transition after the next keystroke.
  const [search, setSearch] = useState(() => params.get('search') ?? '');
  const genreId = params.get('genreId') ?? '';
  const { t, label: catalogLabel } = useLanguage();
  const { hash, search: urlSearch } = useLocation();
  useEffect(() => {
    if (window.location.search === urlSearch) setSearch(new URLSearchParams(urlSearch).get('search') ?? '');
  }, [urlSearch]);
  const endpoint = '/movies' + query({ status });
  const movies = useLoad(endpoint, (signal) => request<Movie[]>(endpoint, { signal }));
  const genres = useLoad('genres', (signal) => request<Genre[]>('/genres', { signal }));
  const term = normalizeTitle(search.trim());
  const visible = movies.data?.filter(
    (f) => (!genreId || f.genres.some((g) => String(g.genreId) === genreId)) && normalizeTitle(f.title).includes(term),
  );
  const featured = (movies.data ?? []).filter((m) => m.posterUrl).slice(0, 5);
  const queryString = catalogQuery(params);
  const movieLink = (f: Movie) => '/movies/' + f.movieId + (queryString ? '?' + queryString : '');
  const upcoming = status === 'coming_soon';
  useEffect(() => {
    if (hash === '#movies' && movies.data) document.getElementById('movies')?.scrollIntoView();
  }, [hash, movies.data]);

  function update(key: string, value: string, replace = false) {
    if (key === 'search') setSearch(value);
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    navigate({ search: next.toString(), hash: '#movies' }, { replace, preventScrollReset: true });
  }
  return (
    <>
      {featured.length > 0 && <Feature key={status} films={featured} upcoming={upcoming} link={movieLink} />}
      <section className="container-xl section" id="movies" tabIndex={-1}>
        <div className="movie-heading">
          <h2>{t('Explore movies', 'Khám phá phim')}</h2>
          {visible && (
            <small>
              {visible.length} {t(visible.length === 1 ? 'film' : 'films', 'phim')}
            </small>
          )}
        </div>

        <div className="movie-toolbar">
          <div className="segmented" role="group" aria-label={t('Movie status', 'Trạng thái phim')}>
            <button aria-pressed={status === 'now_showing'} onClick={() => update('status', 'now_showing')}>
              {t('Now showing', 'Đang chiếu')}
            </button>
            <button aria-pressed={status === 'coming_soon'} onClick={() => update('status', 'coming_soon')}>
              {t('Coming soon', 'Sắp chiếu')}
            </button>
          </div>
          <div className="filters" role="search" aria-label={t('Movies', 'Phim')}>
            <div className="search-field">
              <Search size={18} aria-hidden="true" />
              <input
                ref={searchInput}
                type="search"
                aria-label={t('Search movies', 'Tìm tên phim')}
                placeholder={t('Search movies', 'Tìm tên phim')}
                value={search}
                onChange={(event) => update('search', event.target.value, true)}
              />
              {search && (
                <button
                  className="search-clear"
                  type="button"
                  aria-label={t('Clear movie search', 'Xóa từ khóa')}
                  onClick={() => {
                    searchInput.current?.focus();
                    update('search', '', true);
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <select
              aria-label={t('Genre', 'Thể loại')}
              value={genreId}
              onChange={(event) => update('genreId', event.target.value)}
            >
              <option value="">{t('All genres', 'Tất cả thể loại')}</option>
              {genres.data?.map((genre) => (
                <option key={genre.genreId} value={genre.genreId}>
                  {catalogLabel(genre.name)}
                </option>
              ))}
            </select>
          </div>
        </div>
        {genres.error != null && <Status error={genres.error} retry={genres.retry} />}
        {movies.error != null ? (
          <Status error={movies.error} retry={movies.retry} />
        ) : !visible ? (
          <Status />
        ) : visible.length ? (
          <div className="movie-grid">
            {visible.map((movie) => (
              <Link className="movie-card" key={movie.movieId} to={movieLink(movie)}>
                <div className="poster-wrap">
                  <Poster title={movie.title} src={movie.posterUrl} decorative />
                  <span className="rating">{movie.ageRating}</span>
                </div>
                <div className="movie-card-body">
                  <div>
                    <h3>{movie.title}</h3>
                    <p>
                      {movie.genres.map((g) => catalogLabel(g.name)).join(' · ')}
                      {movie.genres.length ? ' · ' : ''}
                      {movie.durationMin} {t('min', 'phút')}
                    </p>
                    {upcoming && (
                      <small>
                        {t('Opens', 'Khởi chiếu')} {dateOnly(movie.releaseDate)}
                      </small>
                    )}
                  </div>
                  <span className="movie-arrow">
                    <ArrowRight size={17} aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="state">
            <p>
              {search || genreId
                ? t('No movies match your filters.', 'Không có phim phù hợp với bộ lọc.')
                : t('There are no films in this list yet.', 'Chưa có phim trong danh sách này.')}
            </p>
            {(search || genreId) && (
              <button
                className="button secondary"
                onClick={() => navigate({ search: query({ status }), hash: '#movies' })}
              >
                {t('Clear filters', 'Xóa bộ lọc')}
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export function Cinemas() {
  const { t } = useLanguage();
  const list = useLoad('cinemas', (signal) => request<Cinema[]>('/cinemas', { signal }));
  return (
    <section className="container-xl section">
      <PageHeading
        title={t('Cinemas', 'Rạp chiếu')}
        detail={t('Choose a cinema to see showtimes.', 'Chọn rạp để xem lịch chiếu.')}
      />
      {list.error != null ? (
        <Status error={list.error} retry={list.retry} />
      ) : !list.data ? (
        <Status />
      ) : list.data.length ? (
        <div className="tiles">
          {list.data.map((cinema) => (
            <Link className="panel venue-card" key={cinema.cinemaId} to={'/cinemas/' + cinema.cinemaId}>
              <MapPin className="accent" />
              <h2>{venueName(cinema.name)}</h2>
              <p>
                {cinema.address}, {cinema.city}
              </p>
              <span className="text-link">
                {t('View showtimes', 'Xem lịch chiếu')} <ArrowRight size={16} />
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <Status>{t('No cinemas are listed yet.', 'Chưa có rạp chiếu.')}</Status>
      )}
    </section>
  );
}

export function MovieDetail() {
  const { movieId } = useParams();
  const { t, vi, label: catalogLabel } = useLanguage();
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const catalog = catalogQuery(params);
  const back = '/movies' + (catalog ? '?' + catalog : '') + '#movies';
  const path = '/movies/' + movieId;
  const movie = useLoad(path, (signal) => request<Movie>(path, { signal }));
  useEffect(() => {
    if (hash === '#lich-chieu' && movie.data) document.getElementById('lich-chieu')?.scrollIntoView();
  }, [hash, movie.data]);
  if (!movie.data)
    return (
      <section className="container-xl section">
        <Link className="text-link" to={back}>
          ← {t('Back to movies', 'Quay lại danh sách phim')}
        </Link>
        <Status error={movie.error} retry={movie.error != null ? movie.retry : undefined} />
      </section>
    );
  const film = movie.data;
  const initial = dateForFilm(film, today());
  return (
    <section className="container-xl section">
      <Link className="text-link" to={back}>
        ← {t('Back to movies', 'Quay lại danh sách phim')}
      </Link>
      <div className="film-detail">
        <Poster title={film.title} src={film.posterUrl} decorative eager />
        <div className="film-copy">
          <PageHeading title={film.title} />
          <div className="meta">
            <span className="pill">{film.ageRating}</span>
            <span>
              <Clock3 size={16} aria-hidden="true" /> {film.durationMin} {t('min', 'phút')}
            </span>
            {film.genres.map((genre) => (
              <span key={genre.genreId}>{catalogLabel(genre.name)}</span>
            ))}
          </div>
          {film.description && <p className="film-synopsis">{synopsis(film.description, vi)}</p>}
          <dl className="details">
            {film.director && (
              <>
                <dt>{t('Director', 'Đạo diễn')}</dt>
                <dd>{film.director}</dd>
              </>
            )}
            {film.language && (
              <>
                <dt>{t('Language', 'Ngôn ngữ')}</dt>
                <dd>{catalogLabel(film.language)}</dd>
              </>
            )}
            <dt>{t('Opens at Afterglow', 'Ngày khởi chiếu')}</dt>
            <dd>{dateOnly(film.releaseDate)}</dd>
          </dl>
          <div className="actions">
            <a className="button primary" href="#lich-chieu">
              {t('Find a showtime', 'Chọn suất chiếu')} <ArrowRight size={18} aria-hidden="true" />
            </a>
            <Trailer film={film} />
          </div>
        </div>
      </div>
      <SchedulePicker movieId={film.movieId} initial={initial} release={film.releaseDate.slice(0, 10)} />
    </section>
  );
}

export function CinemaDetail() {
  const { t } = useLanguage();
  const { cinemaId } = useParams();
  const path = '/cinemas/' + cinemaId;
  const cinema = useLoad(path, (signal) => request<Cinema>(path, { signal }));
  return (
    <section className="container-xl section">
      <Link className="text-link" to="/cinemas">
        {t('← Cinemas', '← Rạp chiếu')}
      </Link>
      {cinema.data ? (
        <>
          <PageHeading title={venueName(cinema.data.name)} detail={cinema.data.address + ', ' + cinema.data.city} />
          {cinema.data.hotline && (
            <a className="text-link" href={'tel:' + cinema.data.hotline}>
              <Phone size={16} /> {cinema.data.hotline}
            </a>
          )}
          <SchedulePicker cinemaId={cinema.data.cinemaId} />
        </>
      ) : (
        <Status error={cinema.error} retry={cinema.error != null ? cinema.retry : undefined} />
      )}
    </section>
  );
}

function byMovie(shows: Showtime[]) {
  const films = new Map<number, Showtime[]>();
  for (const show of shows) {
    const group = films.get(show.movie.movieId) ?? [];
    group.push(show);
    films.set(show.movie.movieId, group);
  }
  return [...films.values()];
}

export function SchedulePicker({
  movieId,
  cinemaId,
  staff = false,
  initial,
  release,
}: {
  movieId?: number;
  cinemaId?: number;
  staff?: boolean;
  initial?: string;
  release?: string;
}) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const inputDate = params.get('date');
  const { vi, t, money } = useLanguage();
  const minDay = release && release > today() ? release : today();
  const date = validDay(inputDate, minDay) ? inputDate : (initial ?? minDay);
  const startDay = date > new Date(Date.parse(minDay) + 6 * 86400000).toISOString().slice(0, 10) ? date : minDay;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const selected = strip.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
    if (selected && strip.current) strip.current.scrollLeft = selected.offsetLeft - 12;
  }, [date]);
  const endpoint = '/showtimes' + query({ date, cinemaId, movieId });
  const schedule = useLoad(endpoint, (signal) => request<Schedule[]>(endpoint, { signal }));
  const dates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(startDay + 'T12:00:00+07:00');
    day.setUTCDate(day.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
  function setDate(value: string) {
    if (!value) return;
    const next = new URLSearchParams(params);
    next.set('date', value);
    navigate({ search: next.toString(), hash: window.location.hash }, { preventScrollReset: true });
  }
  function showLinks(shows: Showtime[], venueId: number) {
    return (
      <div className="showtimes">
        {shows.map((show) => (
          <Link
            key={show.showtimeId}
            className="showtime"
            to={
              (staff ? '/staff/sales/' : '/book/') +
              show.showtimeId +
              query({
                date,
                cinemaId: venueId,
                movieId,
                filters: movieId ? catalogQuery(params) || undefined : undefined,
              })
            }
          >
            <span className="showtime-top">
              <strong>{clock(show.startTime)}</strong>
              <ArrowRight size={16} aria-hidden="true" />
            </span>
            <span>
              {show.format} ·{' '}
              {t(language(show.languageVersion), show.languageVersion === 'dubbed' ? 'Lồng tiếng' : 'Phụ đề')}
            </span>
            <span>
              {show.roomName} · {money(show.basePrice)}
            </span>
          </Link>
        ))}
      </div>
    );
  }
  return (
    <div className="schedule" id="lich-chieu" tabIndex={-1}>
      <div className="section-top">
        <h2>{t('Showtimes', 'Lịch chiếu')}</h2>
        <label className="date-field">
          <CalendarDays size={17} aria-hidden="true" />
          <input
            type="date"
            min={minDay}
            aria-label={t('Screening date', 'Ngày chiếu')}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <div ref={strip} className="day-strip" role="group" aria-label={t('Upcoming dates', 'Ngày chiếu sắp tới')}>
        {dates.map((day) => (
          <button key={day} type="button" aria-pressed={day === date} onClick={() => setDate(day)}>
            <span>
              {day === today()
                ? t('Today', 'Hôm nay')
                : new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
                    weekday: 'short',
                    timeZone: 'Asia/Ho_Chi_Minh',
                  }).format(new Date(day + 'T12:00:00+07:00'))}
            </span>
            <strong>{dateOnly(day).slice(0, 5)}</strong>
          </button>
        ))}
      </div>
      {schedule.error != null ? (
        <Status error={schedule.error} retry={schedule.retry} />
      ) : !schedule.data ? (
        <Status />
      ) : !schedule.data.length ? (
        <Status>
          {t(
            'No showtimes on this date. Choose another day.',
            'Chưa có suất chiếu trong ngày này. Hãy chọn ngày khác.',
          )}
          {initial && initial !== date && (
            <button className="text-link" onClick={() => setDate(initial)}>
              {t('Go to ', 'Đến ngày ')}
              {dateOnly(initial)}
            </button>
          )}
        </Status>
      ) : (
        schedule.data.map((venue) =>
          movieId ? (
            <div className="panel schedule-group" key={venue.cinemaId}>
              <h3>{venueName(venue.name)}</h3>
              <p>{venue.address}</p>
              {showLinks(venue.showtimes, venue.cinemaId)}
            </div>
          ) : (
            <div className="stack" key={venue.cinemaId}>
              {byMovie(venue.showtimes).map((shows) => (
                <div className="panel schedule-group" key={shows[0].movie.movieId}>
                  <h3>
                    {shows[0].movie.title} <span className="pill">{shows[0].movie.ageRating}</span>
                  </h3>
                  {showLinks(shows, venue.cinemaId)}
                </div>
              ))}
            </div>
          ),
        )
      )}
    </div>
  );
}
