import { ArrowRight, CalendarDays, Clock3, MapPin, Phone, Play, Search, X } from 'lucide-react';
import { useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { request, query, type Cinema, type CinemaDetails, type Genre, type Movie, type MovieDetails, type Schedule, type Showtime } from './api';
import { catalogLabel, venueName, clock, dateOnly, language, money, screeningDate, screeningTime, shortDate, today } from './format';
import { PageHeading, Poster, RouteHeading, Status, useLoad } from './ui';

export function Movies() {
  const [params, setParams] = useSearchParams();
  const searchInput = useRef<HTMLInputElement>(null);
  const status = params.get('status') === 'coming_soon' ? 'coming_soon' : 'now_showing';
  const search = params.get('search') ?? '';
  const genreId = params.get('genreId') ?? '';
  const endpoint = '/movies' + query({ status, search: search.trim(), genreId });
  const movies = useLoad(endpoint, signal => request<Movie[]>(endpoint, { signal }));
  const genres = useLoad('genres', signal => request<Genre[]>('/genres', { signal }));
  function update(key: string, value: string, replace = false) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace, preventScrollReset: true });
  }
  return <>
    <section className="hero">
      <div className="hero-body container-xl">
        <RouteHeading title="Movies">Meet me<br /><em>at the movies.</em></RouteHeading>
        <p>Find your next film and pick your seats.</p>
        <a className="button primary" href="#movies">Browse movies <ArrowRight size={18} aria-hidden="true" /></a>
      </div>
    </section>
    <section className="container-xl section" id="movies" tabIndex={-1}>
      <div className="movie-heading">
        <h2>Movies</h2>
      </div>
      <div className="movie-toolbar">
        <div className="segmented" role="group" aria-label="Movie status">
          <button aria-pressed={status === 'now_showing'} onClick={() => update('status', 'now_showing')}>Now showing</button>
          <button aria-pressed={status === 'coming_soon'} onClick={() => update('status', 'coming_soon')}>Coming soon</button>
        </div>
        <div className="filters" role="search" aria-label="Movies">
          <div className="search-field">
            <Search size={18} aria-hidden="true" />
            <input ref={searchInput} type="search" aria-label="Search movies" placeholder="Search movies" value={search} onChange={event => update('search', event.target.value, true)} />
            {search && <button className="search-clear" type="button" aria-label="Clear movie search" onClick={() => {
              searchInput.current?.focus();
              update('search', '', true);
            }}><X size={16} aria-hidden="true" /></button>}
          </div>
          <select aria-label="Genre" value={genreId} onChange={event => update('genreId', event.target.value)}>
            <option value="">All genres</option>
            {genres.data?.map(genre => <option key={genre.genreId} value={genre.genreId}>{catalogLabel(genre.name)}</option>)}
          </select>
        </div>
      </div>
      {genres.error != null && <Status error={genres.error} retry={genres.retry} />}
      {movies.error != null ? <Status error={movies.error} retry={movies.retry} /> : !movies.data ? <Status /> :
        movies.data.length ? <div className="movie-grid">{movies.data.map(movie =>
          <Link className="movie-card" key={movie.movieId} to={'/movies/' + movie.movieId}>
            <div className="poster-wrap"><Poster title={movie.title} src={movie.posterUrl} decorative /><span className="rating">{movie.ageRating}</span></div>
            <div className="movie-card-body">
              <div><h3>{movie.title}</h3><p>{movie.genres.map(g => catalogLabel(g.name)).join(' · ')}{movie.genres.length ? ' · ' : ''}{movie.durationMin} min</p></div>
              <span className="movie-arrow"><ArrowRight size={17} aria-hidden="true" /></span>
            </div>
          </Link>)}</div> :
          <div className="state"><p>{search || genreId ? 'No movies match your filters.' : 'There are no films in this list yet.'}</p>
            {(search || genreId) && <button className="button secondary" onClick={() => setParams({ status })}>Clear filters</button>}</div>}
    </section>
  </>;
}

export function Cinemas() {
  const list = useLoad('cinemas', signal => request<Cinema[]>('/cinemas', { signal }));
  return <section className="container-xl section">
    <PageHeading title="Cinemas" detail="Choose a cinema to see showtimes." />
    {list.error != null ? <Status error={list.error} retry={list.retry} /> : !list.data ? <Status /> :
      list.data.length ? <div className="tiles">{list.data.map(cinema => <Link className="panel venue-card" key={cinema.cinemaId} to={'/cinemas/' + cinema.cinemaId}>
        <MapPin className="accent" /><h2>{venueName(cinema.name)}</h2><p>{cinema.address}, {cinema.city}</p><span className="text-link">View showtimes <ArrowRight size={16} /></span>
      </Link>)}</div> : <Status>No cinemas are listed yet.</Status>}
  </section>;
}

export function MovieDetail() {
  const { movieId } = useParams();
  const path = '/movies/' + movieId;
  const movie = useLoad(path, signal => request<MovieDetails>(path, { signal }));
  if (!movie.data) return <section className="container-xl section">
    <Link className="text-link" to="/movies">← Back to movies</Link>
    {movie.error != null && <PageHeading title="Movie details" />}
    <Status error={movie.error} retry={movie.error != null ? movie.retry : undefined} />
  </section>;
  const film = movie.data;
  const release = film.releaseDate.slice(0, 10);
  const firstDate = film.nextShowtime ? screeningDate(film.nextShowtime) : release > today() ? release : today();
  const trailer = film.trailerUrl && /^https?:\/\//i.test(film.trailerUrl) ? film.trailerUrl : null;
  return <section className="container-xl section">
    <Link className="text-link" to="/movies">← Back to movies</Link>
    <div className="film-detail">
      <Poster title={film.title} src={film.posterUrl} decorative eager />
      <div className="film-copy">
        <PageHeading title={film.title} />
        <div className="meta"><span className="pill">{film.ageRating}</span><span><Clock3 size={16} aria-hidden="true" /> {film.durationMin} min</span>{film.genres.map(genre => <span key={genre.genreId}>{catalogLabel(genre.name)}</span>)}</div>
        {film.description && <p className="film-synopsis">{film.description}</p>}
        <dl className="details">
          {film.director && <><dt>Director</dt><dd>{film.director}</dd></>}
          {film.language && <><dt>Language</dt><dd>{catalogLabel(film.language)}</dd></>}
          <dt>Opens at Afterglow</dt><dd>{dateOnly(film.releaseDate)}</dd>
          {film.nextShowtime && <><dt>Next screening</dt><dd>{screeningTime(film.nextShowtime)}</dd></>}
        </dl>
        <div className="actions"><a className="button primary" href="#lich-chieu">Find a showtime <ArrowRight size={18} aria-hidden="true" /></a>{trailer && <a className="button secondary" href={trailer} target="_blank" rel="noreferrer"><Play size={17} aria-hidden="true" /> Watch trailer</a>}</div>
      </div>
    </div>
    <SchedulePicker movieId={film.movieId} initialDate={firstDate} />
  </section>;
}

export function CinemaDetail() {
  const { cinemaId } = useParams();
  const path = '/cinemas/' + cinemaId;
  const cinema = useLoad(path, signal => request<CinemaDetails>(path, { signal }));
  return <section className="container-xl section">
    <Link className="text-link" to="/cinemas">← Cinemas</Link>
    {cinema.data ? <>
      <PageHeading title={venueName(cinema.data.name)} detail={cinema.data.address + ', ' + cinema.data.city} />
      {cinema.data.hotline && <a className="text-link" href={'tel:' + cinema.data.hotline}><Phone size={16} /> {cinema.data.hotline}</a>}
      {cinema.data.rooms.length > 0 && <div className="actions" role="group" aria-label="Screening rooms">
        {cinema.data.rooms.map(room => <span className="pill" key={room.roomId}>{room.name} · {room.roomType}</span>)}
      </div>}
      <SchedulePicker cinemaId={cinema.data.cinemaId} />
    </> : <>
      {cinema.error != null && <PageHeading title="Cinema details" />}
      <Status error={cinema.error} retry={cinema.error != null ? cinema.retry : undefined} />
    </>}
  </section>;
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

export function SchedulePicker({ movieId, cinemaId, staff = false, initialDate = today() }: {
  movieId?: number; cinemaId?: number; staff?: boolean; initialDate?: string;
}) {
  const [params, setParams] = useSearchParams();
  const inputDate = params.get('date');
  const date = inputDate && /^\d{4}-\d{2}-\d{2}$/.test(inputDate) && Number.isFinite(Date.parse(inputDate)) &&
    inputDate >= today() ? inputDate : initialDate;
  const endpoint = '/showtimes' + query({ date, cinemaId, movieId });
  const schedule = useLoad(endpoint, signal => request<Schedule[]>(endpoint, { signal }));
  const firstDay = Date.parse(date) - Date.parse(today()) >= 7 * 86400000 ? date : today();
  const dates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(firstDay + 'T12:00:00+07:00');
    day.setUTCDate(day.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
  function setDate(value: string) {
    if (!value) return;
    const next = new URLSearchParams(params);
    next.set('date', value);
    setParams(next, { preventScrollReset: true });
  }
  function showLinks(shows: Showtime[], venueId: number) {
    return <div className="showtimes">{shows.map(show => <Link key={show.showtimeId} className="showtime" to={(staff ? '/staff/sales/' : '/book/') + show.showtimeId + query({ date, cinemaId: venueId, movieId })}>
      <span className="showtime-top"><strong>{clock(show.startTime)}</strong><ArrowRight size={16} aria-hidden="true" /></span>
      <span>{show.format} · {language(show.languageVersion)}</span><span>{show.roomName} · {money(show.basePrice)}</span>
    </Link>)}</div>;
  }
  return <div className="schedule" id="lich-chieu" tabIndex={-1}>
    <div className="section-top">
      <div><h2>Showtimes</h2><time className="schedule-date" dateTime={date}>{dateOnly(date)}</time></div>
      <label className="date-field"><CalendarDays size={17} aria-hidden="true" /><input type="date" min={today()} aria-label="Screening date" value={date} onChange={e => setDate(e.target.value)} /></label>
    </div>
    <div className="day-strip" role="group" aria-label="Upcoming dates">
      {dates.map(day => <button key={day} type="button" aria-pressed={day === date} onClick={() => setDate(day)}>
        <span>{day === today() ? 'Today' : new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(day + 'T12:00:00+07:00'))}</span>
        <strong>{shortDate(day)}</strong>
      </button>)}
    </div>
    {schedule.error != null ? <Status error={schedule.error} retry={schedule.retry} /> : !schedule.data ? <Status /> :
      !schedule.data.length ? <Status>No showtimes on this date. Choose another day.</Status> :
      schedule.data.map(venue => movieId
        ? <div className="panel schedule-group" key={venue.cinemaId}><h3>{venueName(venue.name)}</h3><p>{venue.address}</p>{showLinks(venue.showtimes, venue.cinemaId)}</div>
        : <div className="stack" key={venue.cinemaId}>{byMovie(venue.showtimes).map(shows =>
          <div className="panel schedule-group" key={shows[0].movie.movieId}><h3>{shows[0].movie.title} <span className="pill">{shows[0].movie.ageRating}</span></h3>{showLinks(shows, venue.cinemaId)}</div>)}</div>)}
  </div>;
}
