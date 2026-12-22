import { useState } from 'react';
import { Armchair, Ban, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { query, type Cinema } from '../api';
import { useAuth } from '../auth';
import { clock, dateOnly, language, money, screeningTime, today, venueName } from '../format';
import { Status, useLoad } from '../ui';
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
import type { Employee, HallSeat, Room, Screening, Venue, ScreenFormat } from './models';
import { save, showtimePath } from './requests';

const roomFormats: ScreenFormat[] = ['2D', '3D', 'IMAX'];
function formatOptions(max: ScreenFormat = 'IMAX') {
  return Object.fromEntries(roomFormats.slice(0, roomFormats.indexOf(max) + 1).map((value) => [value, value]));
}

type Props = { venue: Venue; refresh: () => void; notify: Notify; title: string };
type VenueProps = { section: 'showtimes' | 'rooms'; title: string; notify: Notify };
export function VenuePage({ admin, ...props }: VenueProps & { admin: boolean }) {
  return admin ? <SelectVenue {...props} /> : <VenueDetails {...props} />;
}

function SelectVenue(props: VenueProps) {
  const sites = useResource<Cinema[]>('/cinemas');
  const [selected, setSelected] = useState<number>();
  if (!sites.data) return <>
    {sites.error != null && <Title title={props.title} />}
    <Status error={sites.error} retry={sites.error ? sites.retry : undefined} />
  </>;
  if (!sites.data.length) return <>
    <Title title={props.title} />
    <Status>Add a cinema before setting up rooms and showtimes.</Status>
  </>;
  const cinemaId = selected ?? sites.data[0].cinemaId;
  return (
    <>
      <div className="op-tools">
        <label>
          Cinema
          <select value={cinemaId} onChange={(e) => setSelected(Number(e.target.value))}>
            {sites.data.map((site) => (
              <option key={site.cinemaId} value={site.cinemaId}>
                {venueName(site.name)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <VenueDetails key={cinemaId} {...props} cinemaId={cinemaId} />
    </>
  );
}

function VenueDetails({ section, cinemaId, title, notify }: VenueProps & { cinemaId?: number }) {
  const { authorized } = useAuth();
  const result = useLoad<Venue>(section + query({ cinemaId }), async (signal) => {
    const [rooms, seatTypes, movies] = await Promise.all([
      authorized<Room[]>('/manage/rooms' + query({ cinemaId }), { signal }),
      section === 'rooms' ? authorized<Venue['seatTypes']>('/seat-types', { signal }) : [],
      section === 'showtimes' ? authorized<Venue['movies']>('/movies', { signal }) : [],
    ]);
    return { rooms, seatTypes, movies, cinemaId };
  });
  if (!result.data) return <>
    {result.error != null && <Title title={title} />}
    <Status error={result.error} retry={result.error ? result.retry : undefined} />
  </>;
  const Page = section === 'showtimes' ? Showtimes : Rooms;
  return <Page venue={result.data} refresh={result.retry} title={title} notify={notify} />;
}

function Showtimes({ venue, title, notify }: Props) {
  const { authorized } = useAuth();
  const [date, setDate] = useState(today);
  const [room, setRoom] = useState('');
  const [edit, setEdit] = useState<{ show?: Screening; cancel?: boolean }>();
  const result = useResource<Screening[]>(showtimePath(date, venue.cinemaId));
  const list = result.data?.filter((s) => !room || s.roomId === Number(room));
  const original = edit?.show;
  const locked = !!original?.ticketCount;
  async function submit(form: FormData) {
    if (edit?.cancel && original) {
      const response = await authorized<{ cancelledCount: number }>('/showtimes/' + original.showtimeId + '/cancel', {
        method: 'POST',
      });
      notify('Screening cancelled · ' + response.cancelledCount + ' affected bookings');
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
    await authorized(
      ...save(
        '/showtimes',
        {
          ...(locked ? {} : { movieId, roomId, format, startTime }),
          languageVersion: text(form, 'languageVersion'),
          basePrice: num(form, 'basePrice'),
        },
        original?.showtimeId,
      ),
    );
    if (room && Number(room) !== roomId) setRoom(String(roomId));
    if (nextDate === date) result.retry();
    else setDate(nextDate);
    notify('Showtime saved');
  }
  return (
    <>
      <Title title={title} detail={dateOnly(date) + ' · Vietnam time'}>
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
          empty={
            !list.length
              ? !venue.rooms.length
                ? 'Add a room before scheduling a screening.'
                : !venue.movies.length
                  ? 'Add a movie before scheduling a screening.'
                  : 'No screenings for this date and room.'
              : undefined
          }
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
                  <strong>{show.title}</strong>
                  <small>{show.ticketCount} tickets</small>
                </td>
                <td data-label="Room">{show.roomName}</td>
                <td data-label="Format">
                  {show.format}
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
                        <button title="Edit" aria-label={'Edit ' + show.title} onClick={() => setEdit({ show })}>
                          <Pencil size={16} />
                        </button>
                      )}
                      <button
                        className="danger"
                        title="Cancel screening"
                        aria-label={'Cancel ' + show.title}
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
                {original.title} · {original.roomName} · {screeningTime(original.startTime)}
              </strong>
              <p>
                This affects {original.ticketCount} tickets. Holds will be released and paid orders refunded. This
                cannot be undone.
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
  const supported = formatOptions(room.roomType);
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
        items={Object.fromEntries(venue.rooms.map((r) => [r.roomId, r.name + ' · ' + r.roomType]))}
        value={roomId}
        change={(v) => setRoomId(Number(v))}
        disabled={locked}
      />
      <Select
        key={roomId}
        name="format"
        label="Format"
        items={supported}
        value={original && original.format in supported ? original.format : '2D'}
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
          Starts {screeningTime(instant(start))} ·{' '}
          {movie.durationMin} min + 15 min cleaning · Room free at{' '}
          {screeningTime(new Date(Date.parse(instant(start)) + (movie.durationMin + 15) * 60000).toISOString())}
        </small>
      )}
    </>
  );
}

type Directory = { staff: Employee[]; cinemas?: { cinemaId: number; name: string }[] };

export function EmployeeDirectory({ admin, notify }: { admin: boolean; notify: Notify }) {
  const { authorized } = useAuth();
  const [role, setRole] = useState<Employee['role']>(admin ? 'manager' : 'staff');
  const result = useLoad<Directory>(admin ? 'employees' : 'team', async (signal) => {
    const [staff, cinemas] = await Promise.all([
      authorized<Employee[]>('/employees', { signal }),
      admin ? authorized<Cinema[]>('/cinemas', { signal }) : undefined,
    ]);
    return { staff, cinemas };
  });
  if (!result.data) return <>
    {result.error != null && <Title title={admin ? 'Employees' : 'Team'} />}
    <Status error={result.error} retry={result.error ? result.retry : undefined} />
  </>;
  return (
    <Team
      role={role}
      setRole={setRole}
      venue={result.data}
      refresh={result.retry}
      notify={notify}
      title={admin ? 'Employees' : 'Team'}
    />
  );
}

function Team({
  venue,
  title,
  notify,
  refresh,
  role,
  setRole,
}: Omit<Props, 'venue'> & { venue: Directory; role: Employee['role']; setRole: (r: Employee['role']) => void }) {
  const { authorized } = useAuth();
  const cinemas = venue.cinemas;
  const names = Object.fromEntries((cinemas ?? []).map((c) => [c.cinemaId, venueName(c.name)]));
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<{ person?: Employee }>();
  const person = edit?.person;
  const staff = venue.staff.filter(
    (s) =>
      s.role === role &&
      [s.fullName, s.email, s.phone, names[s.cinemaId]].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  );
  async function submit(form: FormData) {
    const password = form.get('password');
    const nextRole = form.get('role') === 'manager' ? 'manager' : 'staff';
    await authorized(
      ...save(
        '/employees',
        {
          fullName: text(form, 'fullName'),
          email: text(form, 'email'),
          phone: text(form, 'phone') || null,
          hiredDate: text(form, 'hiredDate'),
          ...(person ? { isActive: form.has('isActive') } : {}),
          ...(password ? { password } : {}),
          ...(cinemas ? { role: nextRole, cinemaId: num(form, 'cinemaId') } : {}),
        },
        person?.employeeId,
      ),
    );
    if (cinemas) setRole(nextRole);
    notify('Account saved');
    refresh();
  }
  return (
    <>
      <Title
        title={title}
        detail={cinemas ? 'Managers and staff across all cinemas' : 'Staff accounts for your cinema'}
      >
        {(!cinemas || cinemas.length > 0) && <Add label={'Add ' + role} onClick={() => setEdit({})} />}
      </Title>
      <div className="op-tools">
        {cinemas && (
          <select
            aria-label="Role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value === 'manager' ? 'manager' : 'staff');
              setSearch('');
            }}
          >
            <option value="manager">Managers</option>
            <option value="staff">Staff</option>
          </select>
        )}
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
          {cinemas && <Select label="Cinema" name="cinemaId" value={person?.cinemaId} items={names} wide />}
          {cinemas && (
            <Select
              name="role"
              label="Role"
              value={person?.role ?? role}
              items={{ manager: 'Manager', staff: 'Staff' }}
              wide
            />
          )}
          <Field label="Full name" name="fullName" value={person?.fullName} limit={100} wide />
          <Field label="Email" name="email" type="email" value={person?.email} limit={100} wide />
          <Field label="Phone (10 digits)" name="phone" type="tel" pattern="[0-9]{10}" value={person?.phone} optional />
          <Field label="Hire date" name="hiredDate" type="date" value={person?.hiredDate.slice(0, 10) ?? today()} />
          <label className="full">
            {person ? 'New password (leave blank to keep current)' : 'Password (at least 6 characters)'}
            <input
              name="password"
              type="password"
              required={!person}
              minLength={6}
              maxLength={72}
              autoComplete="new-password"
            />
          </label>
          {person && <Switch name="isActive" label="Allow sign-in" checked={person.isActive} />}
          {person && cinemas && <small className="full">Changing the role or cinema requires a new sign-in.</small>}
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
      await authorized('/seats/' + seat.seatId, {
        method: 'PATCH',
        body: { seatTypeId: num(form, 'seatTypeId'), isActive: form.has('isActive') },
      });
    } else {
      await authorized(
        ...save(
          '/rooms',
          {
            name: text(form, 'name'),
            roomType: text(form, 'roomType'),
            ...(!room
              ? {
                  cinemaId: venue.cinemaId,
                  rows: num(form, 'rows'),
                  columns: num(form, 'columns'),
                  seatTypeId: num(form, 'seatTypeId'),
                }
              : {}),
          },
          room?.roomId,
        ),
      );
    }
    notify(seat ? 'Seat layout updated' : 'Room saved');
    refresh();
  }
  return (
    <>
      <Title title={title} detail="Select a seat to change its type or availability">
        <Add label="Add room" onClick={() => setEdit({})} />
      </Title>
      {!venue.rooms.length && <Status>No rooms yet. Add a room to set up its seats.</Status>}
      <div className="op-rooms">
        {venue.rooms.map((r) => (
          <article key={r.roomId}>
            <header>
              <div>
                <h2>
                  {r.name} <Badge>{r.roomType}</Badge>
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
              <Select name="roomType" label="Screen format" items={formatOptions()} value={room?.roomType} />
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
