import { useState } from 'react';
import { Armchair, Ban, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useAuth } from '../auth';
import { clock, dateOnly, language, money, screeningTime, today, venueName } from '../format';
import { Status } from '../ui';
import {
  Add,
  Badge,
  Dialog,
  Edit,
  Field,
  Grid,
  SearchField,
  Select,
  Switch,
  Title,
  num,
  text,
  useResource,
} from './controls';
import type { Notify } from './Management';
import { addDays, instant, localTime, overlaps } from './metrics';
import { formats, type Employee, type HallSeat, type Room, type Screening, type Venue } from './models';

type Props = { venue: Venue; refresh: () => void; notify: Notify; title: string };
export function VenuePage({
  section,
  title,
  notify,
}: {
  section: 'showtimes' | 'staff' | 'rooms';
  title: string;
  notify: Notify;
}) {
  const result = useResource<Venue>('venue');
  if (!result.data) return <Status error={result.error} retry={result.error ? result.retry : undefined} />;
  const Page = section === 'showtimes' ? Showtimes : section === 'rooms' ? Rooms : Team;
  return <Page venue={result.data} refresh={result.retry} title={title} notify={notify} />;
}

function Showtimes({ venue, title, notify }: Props) {
  const { authorized } = useAuth();
  const [date, setDate] = useState(today);
  const [room, setRoom] = useState('');
  const [edit, setEdit] = useState<{ show?: Screening; cancel?: boolean }>();
  const result = useResource<Screening[]>('showtimes?date=' + date);
  const list = result.data?.filter((s) => !room || s.roomId === Number(room));
  const original = edit?.show;
  const locked = !!original?._count.bookings;
  async function submit(form: FormData) {
    if (edit?.cancel && original) {
      const response = await authorized<{ cancelled: number }>(
        '/management/showtimes/' + original.showtimeId + '/cancel',
        { body: {} },
      );
      notify('Screening cancelled · ' + response.cancelled + ' affected bookings');
      result.retry();
      return;
    }
    const roomId = locked ? original!.roomId : num(form, 'roomId');
    const movieId = locked ? original!.movieId : num(form, 'movieId');
    const format = locked ? original!.format : text(form, 'format');
    const startTime = locked ? original!.startTime : instant(text(form, 'startTime'));
    const nextDate = localTime(startTime).slice(0, 10);
    const movie = venue.movies.find((f) => f.movieId === movieId)!;
    const start = Date.parse(startTime);
    if (start <= Date.now()) throw 'Choose a future start time.';
    if (nextDate < movie.releaseDate.slice(0, 10)) throw 'This film opens on ' + dateOnly(movie.releaseDate) + '.';
    if (
      nextDate === date &&
      overlaps(result.data ?? [], roomId, start, start + (movie.durationMin + 15) * 60000, original?.showtimeId)
    )
      throw 'This time overlaps another screening or its 15-minute cleaning window.';
    await authorized('/management/showtimes', {
      body: {
        id: original?.showtimeId,
        movieId,
        roomId,
        format,
        startTime,
        languageVersion: text(form, 'languageVersion'),
        basePrice: num(form, 'basePrice'),
      },
    });
    if (room && Number(room) !== roomId) setRoom(String(roomId));
    if (nextDate === date) result.retry();
    else setDate(nextDate);
    notify('Showtime saved');
  }
  return (
    <>
      <Title title={title} detail="Schedule screenings in local time">
        {!!venue.rooms.length && !!venue.movies.length && <Add label="Add showtime" onClick={() => setEdit({})} />}
      </Title>
      <div className="op-tools">
        <div className="op-date">
          <button aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft size={17} />
          </button>
          <input
            aria-label="Screening date"
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <button aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight size={17} />
          </button>
        </div>
        <button className="button secondary" onClick={() => setDate(today())}>
          Today
        </button>
        <select value={room} aria-label="Filter by room" onChange={(e) => setRoom(e.target.value)}>
          <option value="">All rooms</option>
          {venue.rooms.map((r) => (
            <option key={r.roomId} value={r.roomId}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      {!list ? (
        <Status error={result.error} retry={result.error ? result.retry : undefined} />
      ) : (
        <Grid
          headers={['Start · room free', 'Film', 'Room', 'Format', 'Base price', 'Status', 'Actions']}
          empty={!list.length ? 'No screenings for this date and room.' : undefined}
        >
          {list.map((show) => {
            const upcoming = Date.parse(show.startTime) > Date.now(),
              finished = Date.parse(show.endTime) <= Date.now(),
              cancelled = show.status === 'cancelled';
            return (
              <tr key={show.showtimeId} className="op-screening">
                <td data-label="Start · room free">
                  <strong>{clock(show.startTime)}</strong> – {clock(show.endTime)}
                  {localTime(show.endTime).slice(0, 10) !== date ? ' +1' : ''}
                </td>
                <td className="op-primary-cell">
                  <strong>{show.movie.title}</strong>
                  <small>{show._count.bookings} bookings</small>
                </td>
                <td data-label="Room">{show.room.name}</td>
                <td data-label="Format">
                  {formats[show.format]}
                  <small>{language(show.languageVersion)}</small>
                </td>
                <td data-label="Price">{money(show.basePrice)}</td>
                <td data-label="Status">
                  <Badge tone={cancelled ? 'bad' : finished ? 'muted' : upcoming ? 'good' : 'warn'}>
                    {cancelled ? 'Cancelled' : finished ? 'Ended' : upcoming ? 'Scheduled' : 'In progress'}
                  </Badge>
                </td>
                <td>
                  {!finished && !cancelled ? (
                    <div className="op-edit">
                      {upcoming && (
                        <button
                          title="Edit"
                          aria-label={'Edit ' + show.movie.title}
                          onClick={() => setEdit({ show })}
                        >
                          <Pencil size={16} />
                        </button>
                      )}
                      <button
                        className="danger"
                        title="Cancel screening"
                        aria-label={'Cancel ' + show.movie.title}
                        onClick={() => setEdit({ show, cancel: true })}
                      >
                        <Ban size={16} />
                      </button>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </Grid>
      )}
      <p className="op-note">Room availability includes 15 minutes of cleaning after each film.</p>
      {edit && (
        <Dialog
          title={edit.cancel ? 'Cancel screening' : original ? 'Edit showtime' : 'Add showtime'}
          action={edit.cancel ? 'Cancel screening' : original ? 'Save changes' : 'Add showtime'}
          close={() => setEdit(undefined)}
          submit={submit}
          danger={edit.cancel}
        >
          {edit.cancel && original ? (
            <div className="full stack">
              <strong>
                {original.movie.title} · {original.room.name} · {screeningTime(original.startTime)}
              </strong>
              <p>
                This cancels {original._count.bookings} active bookings, releases holds and refunds paid orders.
                This cannot be undone.
              </p>
            </div>
          ) : (
            <ShowFields venue={venue} date={date} selectedRoom={room} original={original} locked={locked} />
          )}
        </Dialog>
      )}
    </>
  );
}

function ShowFields({
  venue,
  date,
  selectedRoom,
  original,
  locked,
}: {
  venue: Venue;
  date: string;
  selectedRoom: string;
  original?: Screening;
  locked: boolean;
}) {
  const [roomId, setRoomId] = useState(original?.roomId || Number(selectedRoom) || venue.rooms[0].roomId);
  const [movieId, setMovieId] = useState(original?.movieId || venue.movies[0].movieId);
  const [start, setStart] = useState(
    original ? localTime(original.startTime) : (date < today() ? today() : date) + 'T19:00',
  );
  const room = venue.rooms.find((r) => r.roomId === roomId)!;
  const movie = venue.movies.find((m) => m.movieId === movieId)!;
  const order = Object.keys(formats);
  const supported = Object.fromEntries(Object.entries(formats).slice(0, order.indexOf(room.roomType) + 1));
  return (
    <>
      {locked && <p className="full">Bookings exist. Room, date, film and format are locked.</p>}
      <Select
        name="movieId"
        label="Film"
        items={Object.fromEntries(venue.movies.map((m) => [m.movieId, m.title]))}
        value={movieId}
        change={(v) => setMovieId(Number(v))}
        disabled={locked}
        wide
      />
      <Select
        name="roomId"
        label="Room"
        items={Object.fromEntries(venue.rooms.map((r) => [r.roomId, r.name + ' · ' + formats[r.roomType]]))}
        value={roomId}
        change={(v) => setRoomId(Number(v))}
        disabled={locked}
      />
      <Select
        key={roomId}
        name="format"
        label="Format"
        items={supported}
        value={original?.format ?? 'F2D'}
        disabled={locked}
      />
      <label>
        Start time (UTC+7)
        <input
          type="datetime-local"
          name="startTime"
          value={start}
          required
          disabled={locked}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <Select
        name="languageVersion"
        label="Language version"
        items={{ subtitle: 'Subtitled', dubbed: 'Dubbed' }}
        value={original?.languageVersion}
      />
      <Field
        label="Base price (VND)"
        name="basePrice"
        value={original?.basePrice ?? 90000}
        type="number"
        min={1}
        wide
      />
      {start && (
        <small className="full">
          {movie.durationMin} min + 15 min cleaning · Room free at{' '}
          {screeningTime(new Date(Date.parse(instant(start)) + (movie.durationMin + 15) * 60000).toISOString())}
        </small>
      )}
    </>
  );
}

type Directory = { staff: Employee[]; cinemas?: { cinemaId: number; name: string }[] };

export function ManagerAccounts({ notify }: { notify: Notify }) {
  const result = useResource<Directory>('managers');
  if (!result.data) return <Status error={result.error} retry={result.error ? result.retry : undefined} />;
  return <Team venue={result.data} refresh={result.retry} notify={notify} title="Managers" />;
}

function Team({ venue, title, notify, refresh }: Omit<Props, 'venue'> & { venue: Directory }) {
  const { authorized } = useAuth();
  const cinemas = venue.cinemas;
  const role = cinemas ? 'manager' : 'staff';
  const names = Object.fromEntries((cinemas ?? []).map((c) => [c.cinemaId, venueName(c.name)]));
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<{ person?: Employee }>();
  const person = edit?.person;
  const staff = venue.staff.filter((s) =>
    [s.fullName, s.email, s.phone, names[s.cinemaId]]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  async function submit(form: FormData) {
    const path = cinemas
      ? '/management/cinemas/' + (person?.cinemaId ?? num(form, 'cinemaId')) + '/manager'
      : '/management/staff';
    await authorized(path, {
      body: {
        id: person?.employeeId,
        fullName: text(form, 'fullName'),
        email: text(form, 'email'),
        phone: text(form, 'phone') || null,
        hiredDate: text(form, 'hiredDate'),
        isActive: form.has('isActive'),
        password: person ? undefined : form.get('password'),
      },
    });
    notify('Account saved');
    refresh();
  }
  return (
    <>
      <Title title={title} detail={cinemas ? 'Manager access by cinema' : 'Staff accounts for your cinema'}>
        <Add label={'Add ' + role} onClick={() => setEdit({})} />
      </Title>
      <div className="op-tools">
        <SearchField value={search} change={setSearch} label="Search name, email or phone" />
      </div>
      <Grid
        headers={['Name', 'Email', 'Phone', 'Joined', 'Access', 'Actions']}
        empty={staff.length ? undefined : 'No matching accounts.'}
      >
        {staff.map((p) => (
          <tr key={p.employeeId}>
            <td>
              <strong>{p.fullName}</strong>
              {cinemas && <small>{names[p.cinemaId]}</small>}
            </td>
            <td data-label="Email">{p.email}</td>
            <td data-label="Phone">{p.phone || '—'}</td>
            <td data-label="Joined">{dateOnly(p.hiredDate)}</td>
            <td data-label="Access">
              <Badge tone={p.isActive ? 'good' : 'bad'}>{p.isActive ? 'Active' : 'Disabled'}</Badge>
            </td>
            <td>
              <Edit label={p.fullName} onClick={() => setEdit({ person: p })} />
            </td>
          </tr>
        ))}
      </Grid>
      {edit && (
        <Dialog
          title={(person ? 'Edit ' : 'Add ') + role}
          submit={submit}
          close={() => setEdit(undefined)}
          action={person ? 'Save changes' : 'Add ' + role}
        >
          {cinemas && (
            <Select
              label="Cinema"
              name="cinemaId"
              value={person?.cinemaId}
              items={names}
              disabled={!!person}
              wide
            />
          )}
          <Field label="Full name" name="fullName" value={person?.fullName} limit={100} wide />
          <Field label="Email" name="email" type="email" value={person?.email} limit={100} wide />
          <Field
            label="Phone (10 digits)"
            name="phone"
            type="tel"
            pattern="[0-9]{10}"
            value={person?.phone}
            optional
          />
          <Field
            label="Hire date"
            name="hiredDate"
            type="date"
            value={person?.hiredDate.slice(0, 10) ?? today()}
          />
          {!person && (
            <label className="full">
              Password (8 characters or more)
              <input
                name="password"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
              />
            </label>
          )}
          <Switch name="isActive" label="Allow sign-in" checked={person?.isActive ?? true} />
        </Dialog>
      )}
    </>
  );
}

const seatName = (seat: HallSeat) => seat.seatRow + seat.seatNumber;
function Rooms({ venue, title, notify, refresh }: Props) {
  const { authorized } = useAuth();
  const [edit, setEdit] = useState<{ room?: Room; seat?: HallSeat }>();
  const { room, seat } = edit ?? {};
  const [type, setType] = useState(0);
  const paired = (id: number) => venue.seatTypes.some((t) => t.seatTypeId === id && t.isCouple);
  async function submit(form: FormData) {
    if (seat) {
      await authorized('/management/seats/' + seat.seatId, {
        body: { seatTypeId: num(form, 'seatTypeId'), isActive: form.has('isActive') },
      });
    } else {
      await authorized('/management/rooms', {
        body: {
          id: room?.roomId,
          name: text(form, 'name'),
          roomType: text(form, 'roomType'),
          ...(!room
            ? { rows: num(form, 'rows'), columns: num(form, 'columns'), seatTypeId: num(form, 'seatTypeId') }
            : {}),
        },
      });
    }
    notify(seat ? 'Seat layout updated' : 'Room saved');
    refresh();
  }
  return (
    <>
      <Title title={title} detail="Select a seat to change its type or availability">
        <Add label="Add room" onClick={() => setEdit({})} />
      </Title>
      <div className="op-rooms">
        {venue.rooms.map((r) => (
          <article key={r.roomId}>
            <header>
              <div>
                <h2>
                  {r.name} <Badge>{formats[r.roomType]}</Badge>
                </h2>
                <small>
                  {r.seats.filter((s) => s.isActive).length} active · {r.seats.length} total
                </small>
              </div>
              <Edit label={r.name} onClick={() => setEdit({ room: r })} />
            </header>
            <div className="op-seat-scroll">
              <div className="op-map">
                <div>Screen</div>
                {[...new Set(r.seats.map((s) => s.seatRow))].map((row) => (
                  <div key={row}>
                    <strong>{row}</strong>
                    {r.seats
                      .filter((s) => s.seatRow === row)
                      .map((s) => {
                        const t = venue.seatTypes.find((item) => item.seatTypeId === s.seatTypeId)!;
                        const label =
                          r.name + ' ' + seatName(s) + ' · ' + t.name + (s.isActive ? '' : ' · Out of service');
                        return (
                          <button
                            key={s.seatId}
                            title={label}
                            aria-label={label}
                            className={!s.isActive ? 'off' : t.isCouple ? 'pair' : t.surcharge ? 'premium' : ''}
                            onClick={() => {
                              setType(t.seatTypeId);
                              setEdit({ room: r, seat: s });
                            }}
                          >
                            {s.isActive ? s.seatNumber : '×'}
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
            <div className="op-legend">
              <span>
                <Armchair size={15} /> Standard
              </span>
              <span>Premium</span>
              <span>Couple</span>
              <span>× Out of service</span>
            </div>
          </article>
        ))}
      </div>
      {edit && (
        <Dialog
          title={seat ? 'Edit seat ' + seatName(seat) : room ? 'Edit room' : 'Add room'}
          close={() => setEdit(undefined)}
          submit={submit}
          action={room ? 'Save changes' : 'Add room'}
        >
          {seat ? (
            <>
              <Select
                name="seatTypeId"
                label="Seat type"
                items={Object.fromEntries(venue.seatTypes.map((t) => [t.seatTypeId, t.name]))}
                value={seat.seatTypeId}
                change={(v) => setType(Number(v))}
                wide
              />
              <Switch name="isActive" label="Available for bookings" checked={seat.isActive} />
              {(paired(type) || paired(seat.seatTypeId)) && (
                <p className="full">
                  This also changes seat {seat.seatRow}
                  {seat.seatNumber + (seat.seatNumber % 2 ? 1 : -1)} to keep the pair together.
                </p>
              )}
            </>
          ) : (
            <>
              <Field name="name" label="Room name" value={room?.name} limit={20} />
              <Select name="roomType" label="Screen format" items={formats} value={room?.roomType} />
              {!room ? (
                <>
                  <Field name="rows" label="Rows" type="number" min={1} max={26} value={8} />
                  <Field name="columns" label="Seats per row" type="number" min={1} max={50} value={12} />
                  <Select
                    name="seatTypeId"
                    label="Default seat type"
                    items={Object.fromEntries(
                      venue.seatTypes.filter((t) => !t.isCouple).map((t) => [t.seatTypeId, t.name]),
                    )}
                    wide
                  />
                </>
              ) : (
                <p className="full">The existing seating plan stays in place.</p>
              )}
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
