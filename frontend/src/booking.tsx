import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Armchair, ArrowRight, Banknote, Check, ChevronLeft, ChevronRight, Clock3, CreditCard, Minus, Plus, ShoppingBag, Wallet } from 'lucide-react';
import { ApiError, errorText, query, request, type Hold, type PaymentMethod, type Product, type Quote, type Schedule, type Seat, type SeatType, type Showtime, type TicketType } from './api';
import { draftKey, ownerOf, pendingKey, useAuth } from './auth';
import { catalogLabel, venueName, money, paymentNames, screeningTime } from './format';
import { PageHeading, Status, useLoad } from './ui';

type Draft = { path: string; seats: Record<number, number>; products: Record<number, number> };
type Reservation = {
  owner: string; hold: Hold; show: Showtime; cinema: string; back: string; schedule: string;
  tickets: { label: string; type: string; price: number }[];
  products: { name: string; quantity: number; price: number }[];
  uncertain?: boolean;
};

function readStored<T>(key: string): T | null {
  try { return JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null; }
  catch { return null; }
}

export function pendingReservation() { return readStored<Reservation>(pendingKey); }
const seatLabel = (seat: Seat) => seat.seatRow + seat.seatNumber;
const seatStatus = { available: 'Available', held: 'Held', sold: 'Sold', inactive: 'Out of service' };
const paymentIcons = { cash: Banknote, card: CreditCard, e_wallet: Wallet };

function BookingProgress({ step, staff }: { step: 'Seats' | 'Payment'; staff: boolean }) {
  return <ol className="booking-progress" aria-label="Booking progress">
    <li aria-current={step === 'Seats' ? 'step' : undefined}>{step === 'Payment' && <Check size={15} aria-hidden="true" />} Seats</li>
    <li aria-current={step === 'Payment' ? 'step' : undefined}><ChevronRight size={14} aria-hidden="true" /> Payment</li>
    <li><ChevronRight size={14} aria-hidden="true" /> {staff ? 'Pickup' : 'Tickets'}</li>
  </ol>;
}

function seatPair(seat: Seat, seats: Seat[]) {
  if (!seat.isCouple) return [seat];
  const partner = seat.seatNumber % 2 ? seat.seatNumber + 1 : seat.seatNumber - 1;
  const match = seats.find(other => other.seatRow === seat.seatRow && other.seatNumber === partner && other.isCouple);
  return match ? [seat, match] : [];
}

function availableSelection(selection: Draft['seats'], seats: Seat[], types: TicketType[]) {
  return Object.fromEntries(Object.entries(selection).filter(([id, type]) => {
    const seat = seats.find(item => item.seatId === Number(id));
    if (!seat || !types.some(item => item.ticketTypeId === type)) return false;
    const group = seatPair(seat, seats);
    return group.length && group.every(item => item.status === 'available' && selection[item.seatId] !== undefined);
  }));
}

type SeatRange = { first: number; last: number; canGoLeft: boolean; canGoRight: boolean };

function SeatViewport({ columns, children }: { columns: number[]; children: ReactNode }) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<SeatRange | null>(null);

  const measure = useCallback(() => {
    const element = viewport.current!;
    const row = element.querySelector('.seat-row');
    if (!row || element.scrollWidth - element.clientWidth <= 1) {
      setRange(null);
      return;
    }

    const left = row.firstElementChild!.getBoundingClientRect().right;
    const right = element.getBoundingClientRect().left + element.clientWidth;
    const visible = Array.from(row.children).slice(1).flatMap((seat, index) => {
      const bounds = seat.getBoundingClientRect();
      return bounds.left >= left - 1 && bounds.right <= right + 1 ? [index] : [];
    });
    if (!visible.length) return;

    const first = visible[0];
    const last = visible[visible.length - 1];
    const canGoLeft = element.scrollLeft > 1;
    const canGoRight = element.scrollWidth - element.clientWidth - element.scrollLeft > 1;
    setRange(old => old && old.first === first && old.last === last &&
      old.canGoLeft === canGoLeft && old.canGoRight === canGoRight
      ? old : { first, last, canGoLeft, canGoRight });
  }, []);

  useLayoutEffect(() => {
    const element = viewport.current!;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(element.firstElementChild!);
    return () => observer.disconnect();
  }, [measure]);

  function move(direction: -1 | 1) {
    if (!range || !(direction < 0 ? range.canGoLeft : range.canGoRight)) return;
    const element = viewport.current!;
    const [, first, second] = element.querySelector('.seat-row')!.children;
    const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    element.scrollBy({ left: direction * stride * Math.max(1, range.last - range.first) });
  }

  return <>
    {range && <div className="seat-map-controls" role="group" aria-label="Seat map navigation">
      <button className="button secondary" type="button" aria-label="Scroll seats left" aria-controls={id}
        aria-disabled={!range.canGoLeft} onClick={() => move(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>
      <p id={id + '-range'} role="status">Seats {columns[range.first]}{range.first !== range.last && '–' + columns[range.last]} of {columns.at(-1)}</p>
      <button className="button secondary" type="button" aria-label="Scroll seats right" aria-controls={id}
        aria-disabled={!range.canGoRight} onClick={() => move(1)}><ChevronRight size={19} aria-hidden="true" /></button>
    </div>}
    <div className="screen">Screen</div>
    <div className="seat-scroll" id={id} ref={viewport} onScroll={measure} role="region"
      aria-label="Seat map" aria-describedby={range ? id + '-range' : undefined} tabIndex={0}>
      <div className="seat-map">{children}</div>
    </div>
  </>;
}

export function BookSeats({ staff = false }: { staff?: boolean }) {
  const { showtimeId } = useParams();
  const [params] = useSearchParams();
  const auth = useAuth();
  const location = useLocation();
  const path = location.pathname + location.search;
  const cinemaId = staff && auth.user?.role !== 'customer' ? auth.user?.cinema?.cinemaId : Number(params.get('cinemaId'));
  const date = params.get('date');
  const movieId = params.get('movieId');
  const scheduleURL = (staff ? '/staff/sales' : movieId ? '/movies/' + movieId : cinemaId ? '/cinemas/' + cinemaId : '/cinemas') + query({ date: date ?? undefined });
  const valid = /^\d+$/.test(showtimeId ?? '') && date && /^\d{4}-\d{2}-\d{2}$/.test(date) && cinemaId;

  const data = useLoad(path + '|' + cinemaId, async signal => {
    if (!valid) return null;
    const [venues, seats, ticketTypes, seatTypes, products] = await Promise.all([
      request<Schedule[]>('/showtimes' + query({ date, cinemaId }), { signal }),
      request<Seat[]>('/showtimes/' + showtimeId + '/seats', { signal }),
      request<TicketType[]>('/ticket-types', { signal }),
      request<SeatType[]>('/seat-types', { signal }),
      request<Product[]>('/products', { signal }),
    ]);
    const venue = venues.find(item => item.cinemaId === cinemaId);
    const show = venue?.showtimes.find(item => item.showtimeId === Number(showtimeId));
    return venue && show ? { venue, show, seats, ticketTypes, seatTypes, products } : null;
  });

  return <section className="container-xl section"><Link className="text-link" to={scheduleURL}>← Back to showtimes</Link>
    {data.error != null ? <><PageHeading title="Choose seats" /><Status error={data.error} retry={data.retry} /></> : data.data === undefined ? <Status /> : !data.data
      ? <><PageHeading title="Screening unavailable" /><Status>This screening is no longer available. Choose another showtime.</Status></>
      : <OrderBuilder key={path} {...data.data} staff={staff} path={path} schedule={scheduleURL} />}
  </section>;
}

function OrderBuilder({ show, seats: initialSeats, venue, ticketTypes, seatTypes, products, staff, path, schedule }: {
  show: Showtime; seats: Seat[]; venue: Schedule; ticketTypes: TicketType[];
  seatTypes: SeatType[]; products: Product[]; staff: boolean; path: string; schedule: string;
}) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = readStored<Draft>(draftKey);
    return saved?.path === path ? saved : { path, seats: {}, products: {} };
  });
  const [seats, setSeats] = useState(initialSeats);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [closed, setClosed] = useState(false);
  const submitting = useRef(false);
  const current = availableSelection(draft.seats, seats, ticketTypes);
  const selected = seats.filter(seat => current[seat.seatId] !== undefined);
  const lost = Object.keys(draft.seats).filter(id => current[Number(id)] === undefined);
  const chosenProducts = products.filter(product => draft.products[product.productId] > 0);
  const ticketType = (seat: Seat) => ticketTypes.find(type => type.ticketTypeId === current[seat.seatId]);
  const price = (seat: Seat) => Math.max(0, show.basePrice + seat.surcharge - (ticketType(seat)?.discount ?? 0));
  const subtotal = selected.reduce((sum, seat) => sum + price(seat), 0)
    + chosenProducts.reduce((sum, product) => sum + product.price * draft.products[product.productId], 0);
  const rows = [...new Set(seats.map(seat => seat.seatRow))];
  const columns = [...new Set(seats.map(seat => seat.seatNumber))].sort((a, b) => a - b);
  const checkoutPath = staff ? '/staff/checkout/' : '/checkout/';
  const previous = pendingReservation();
  const activeHold = auth.user && previous?.owner === ownerOf(auth.user) &&
    (previous.uncertain || Date.parse(previous.hold.holdExpiresAt) > Date.now()) ? previous : null;

  useEffect(() => {
    if (!staff) sessionStorage.setItem(draftKey, JSON.stringify(draft));
  }, [draft, staff]);

  function toggle(seat: Seat) {
    const pair = seatPair(seat, seats);
    setDraft(old => {
      const next = { ...current };
      const remove = current[seat.seatId] !== undefined;
      for (const item of pair) {
        if (remove) delete next[item.seatId];
        else next[item.seatId] = ticketTypes[0].ticketTypeId;
      }
      return { ...old, seats: next };
    });
    setProblem('');
  }

  async function reloadSeats() {
    const latest = await request<Seat[]>('/showtimes/' + show.showtimeId + '/seats');
    setSeats(latest);
    return latest;
  }

  async function hold(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || !selected.length || activeHold || closed) return;
    if (!auth.user) {
      navigate('/login' + query({ next: path }));
      return;
    }
    if (!staff && auth.user.role !== 'customer') {
      setProblem('Sign in with a customer account to book online.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setProblem('');
    try {
      const latest = await reloadSeats();
      if (Object.keys(availableSelection(current, latest, ticketTypes)).length !== selected.length) {
        setProblem('Seat availability changed. Review your selection before continuing.');
        return;
      }
      const response = await auth.authorized<Hold>('/bookings', { body: {
        showtimeId: show.showtimeId,
        seats: selected.map(seat => ({ seatId: seat.seatId, ticketTypeId: current[seat.seatId] })),
        products: chosenProducts.map(product => ({ productId: product.productId, quantity: draft.products[product.productId] })),
        ...(staff && phone.trim() ? { customerPhone: phone.trim() } : {}),
      } });
      const reservation: Reservation = {
        owner: ownerOf(auth.user), hold: response, show, cinema: venueName(venue.name), back: path, schedule,
        tickets: response.tickets.map(ticket => {
          const seat = selected.find(item => item.seatId === ticket.seatId);
          return { label: seat ? seatLabel(seat) : String(ticket.seatId), type: ticketTypes.find(type => type.ticketTypeId === ticket.ticketTypeId)?.name ?? '', price: ticket.price };
        }),
        products: response.bookingProducts.map(product => ({
          name: products.find(item => item.productId === product.productId)?.name ?? 'Snacks and drinks',
          quantity: product.quantity, price: product.unitPrice,
        })),
      };
      sessionStorage.setItem(pendingKey, JSON.stringify(reservation));
      if (!staff) sessionStorage.removeItem(draftKey);
      navigate(checkoutPath + response.bookingId);
    } catch (failure) {
      if (failure instanceof ApiError && failure.identifier === 'SHOWTIME_CLOSED') setClosed(true);
      if (failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)) {
        setProblem('We couldn’t confirm the hold. Check the seat map before trying again.');
        await reloadSeats().catch(() => undefined);
      } else {
        setProblem(errorText(failure));
        if (failure instanceof ApiError && (failure.status === 409 || failure.identifier === 'SEAT_INACTIVE')) await reloadSeats().catch(() => undefined);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <>
    <BookingProgress step="Seats" staff={staff} />
    <PageHeading title={show.movie.title} pageTitle={'Choose seats for ' + show.movie.title} detail={venueName(venue.name) + ' · ' + show.roomName + ' · ' + screeningTime(show.startTime)} />
    <form className="booking-layout" onSubmit={hold}>
      <div className="stack">
        <div className="panel">
          <h2><Armchair size={21} /> Choose seats</h2>
          <SeatViewport columns={columns}>
            {rows.map(row => <div className="seat-row" key={row}><span className="row-label">{row}</span>
              {columns.map(column => {
                const seat = seats.find(item => item.seatRow === row && item.seatNumber === column);
                if (!seat) return <span className="seat-gap" key={column} />;
                const pair = seatPair(seat, seats);
                const chosen = current[seat.seatId] !== undefined;
                const disabled = !pair.length || pair.some(item => item.status !== 'available') || busy || !ticketTypes.length;
                const unavailablePair = seat.isCouple && disabled && !busy && seat.status === 'available';
                return <button type="button" key={column} disabled={disabled} aria-pressed={chosen}
                  aria-label={'Seat ' + column + ', row ' + row + ', ' + seat.seatType + ', ' + (unavailablePair ? 'Pair unavailable' : seatStatus[seat.status]) + ', ' + money(show.basePrice + seat.surcharge)}
                  className={'seat seat-' + seat.status + (seat.isCouple ? ' couple' : seat.surcharge ? ' vip' : '')}
                  onClick={() => toggle(seat)}>
                  {seat.status === 'available' && !unavailablePair ? <>{column}{chosen && <Check size={12} aria-hidden="true" />}</>
                    : <span aria-hidden="true">×</span>}
                </button>;
              })}
            </div>)}
          </SeatViewport>
          <div className="seat-legend"><span><i /> Available</span><span><i className="chosen"><Check size={11} aria-hidden="true" /></i> Selected</span><span><i className="held" /> Held</span><span><i className="unavailable" /> Sold / Out of service</span></div>
          <p className="muted">{seatTypes.map(type => type.name + (type.surcharge ? ' +' + money(type.surcharge) : '')).join(' · ')}</p>
          {lost.length > 0 && <p className="error" role="status">Seats changed: {lost.map(id => seats.find(seat => seat.seatId === Number(id))).map(seat => seat ? seatLabel(seat) : '').filter(Boolean).join(', ')}. Review your selection.</p>}
        </div>
        {selected.length > 0 && <div className="panel"><h2>Ticket type</h2><div className="stack">
          {selected.map(seat => <label className="ticket-option" key={seat.seatId}>
            <strong>{seatLabel(seat)}</strong>
            <select value={current[seat.seatId]} disabled={busy} aria-label={'Ticket type for seat ' + seatLabel(seat)} onChange={event => setDraft(old => ({ ...old, seats: { ...current, [seat.seatId]: Number(event.target.value) } }))}>
              {ticketTypes.map(type => <option value={type.ticketTypeId} key={type.ticketTypeId}>{catalogLabel(type.name)}</option>)}
            </select>
            <span>{money(price(seat))}</span>
            {ticketType(seat)?.description && <small>{catalogLabel(ticketType(seat)?.description ?? '')}</small>}
          </label>)}</div>
        </div>}
        {products.length > 0 && <div className="panel"><h2><ShoppingBag size={20} /> Snacks and drinks</h2>
          {products.map(product => <div className="line product" key={product.productId}>
            <div><strong>{catalogLabel(product.name)}</strong><small>{money(product.price)}</small></div>
            <div className="quantity">
              <button type="button" aria-label={'Remove ' + catalogLabel(product.name)} disabled={busy || !draft.products[product.productId]} onClick={() => setDraft(old => ({ ...old, products: { ...old.products, [product.productId]: Math.max(0, (old.products[product.productId] ?? 0) - 1) } }))}><Minus size={17} /></button>
              <output aria-label={'Quantity of ' + catalogLabel(product.name)}>{draft.products[product.productId] ?? 0}</output>
              <button type="button" aria-label={'Add ' + catalogLabel(product.name)} disabled={busy} onClick={() => setDraft(old => ({ ...old, products: { ...old.products, [product.productId]: (old.products[product.productId] ?? 0) + 1 } }))}><Plus size={17} /></button>
            </div>
          </div>)}
        </div>}
      </div>
      <aside className="panel summary stack">
        <h2>Order summary</h2>
        <p>{show.format} · {show.movie.ageRating} · {show.roomName}</p>
        <div className="seat-selection" role="status" aria-atomic="true">
          {selected.length ? <><span>{selected.length === 1 ? 'Selected seat' : 'Selected seats'}</span>
            <ul>{selected.map(seat => <li key={seat.seatId}>{seatLabel(seat)}</li>)}</ul></>
            : <span>Choose an available seat to start.</span>}
        </div>
        {chosenProducts.map(item => <div className="line" key={item.productId}><span>{catalogLabel(item.name)} × {draft.products[item.productId]}</span><span>{money(item.price * draft.products[item.productId])}</span></div>)}
        {staff && <label>Member phone number<input type="tel" pattern="[0-9]{10}" maxLength={10} placeholder="Optional" value={phone} disabled={busy} onChange={event => setPhone(event.target.value)} /></label>}
        <div className="line total"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
        {problem && <p className="error" role="alert">{problem}</p>}
        {activeHold
          ? <Link className="button primary" to={checkoutPath + activeHold.hold.bookingId}>Resume booking <ArrowRight size={17} /></Link>
          : <button className="button primary" disabled={busy || !selected.length || closed}>{busy ? 'Checking…' : auth.user ? 'Reserve seats' : 'Sign in to reserve seats'} <ArrowRight size={17} /></button>}
      </aside>
      {!staff && <div className="mobile-action">
        <div><small>Subtotal · {selected.length} {selected.length === 1 ? 'seat' : 'seats'}</small><strong>{money(subtotal)}</strong></div>
        {activeHold ? <Link className="button primary" to={checkoutPath + activeHold.hold.bookingId}>Resume</Link>
          : <button className="button primary" disabled={busy || !selected.length || closed}>{busy ? 'Checking…' : auth.user ? 'Reserve seats' : 'Sign in'}</button>}
      </div>}
    </form>
  </>;
}

export function Checkout({ staff = false }: { staff?: boolean }) {
  const { bookingId } = useParams();
  const { user } = useAuth();
  const found = pendingReservation();
  if (!found || !user || found.owner !== ownerOf(user) || String(found.hold.bookingId) !== bookingId) {
    return <section className="container-xl section narrow"><PageHeading title="No active reservation found" />
      <div className="actions"><Link className="button primary" to={staff ? '/staff/sales' : '/movies'}>View showtimes</Link>
        <Link className="button secondary" to={staff ? '/staff/tickets' : '/account/bookings'}>{staff ? 'Print tickets' : 'My tickets'}</Link></div>
    </section>;
  }
  return <CheckoutOrder key={bookingId} reservation={found} staff={staff} />;
}

function CheckoutOrder({ reservation, staff }: { reservation: Reservation; staff: boolean }) {
  const { hold, show, cinema } = reservation;
  const auth = useAuth();
  const navigate = useNavigate();
  const [voucher, setVoucher] = useState('');
  const [points, setPoints] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(staff ? 'cash' : 'card');
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(Boolean(reservation.uncertain));
  const [problem, setProblem] = useState('');
  const sending = useRef(false);
  const remaining = Math.max(0, Math.ceil((Date.parse(hold.holdExpiresAt) - now) / 1000));
  const timer = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0');
  const pointsAmount = staff ? 0 : Number(points);
  const validPoints = Number.isSafeInteger(pointsAmount) && pointsAmount >= 0;
  const discounts = { voucherCode: voucher.trim() || undefined, points: pointsAmount };
  const quotePath = '/bookings/' + hold.bookingId + '/quote' + query(discounts);
  const canQuote = Boolean(remaining && validPoints);
  const quote = useLoad(canQuote ? quotePath : 'no quote', async signal => {
    if (!canQuote) return null;
    await new Promise<void>(resolve => setTimeout(resolve, 180));
    if (signal.aborted) return null;
    return auth.authorized<Quote>(quotePath, { signal });
  });
  const quoteIdentifier = quote.error instanceof ApiError ? quote.error.identifier : '';
  const voucherError = !uncertain && quoteIdentifier?.startsWith('VOUCHER_') ? errorText(quote.error) : '';
  const pointsError = !validPoints ? 'Enter a whole number of points, 0 or higher.'
    : !uncertain && quoteIdentifier?.startsWith('POINTS_') ? errorText(quote.error) : '';
  const quoteLoading = canQuote && quote.data === undefined && quote.error == null && !uncertain;
  const destination = (code: string) => staff ? '/staff/tickets' : '/account/bookings/' + encodeURIComponent(code);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', tick); };
  }, []);

  function paid(code: string) {
    sessionStorage.removeItem(pendingKey);
    if (staff) auth.setCounterPickup({ bookingCode: code });
    navigate(destination(code), { replace: true });
    if (!staff) void auth.refresh();
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (sending.current || !quote.data || Date.now() >= Date.parse(hold.holdExpiresAt)) return;
    sending.current = true;
    setBusy(true);
    setProblem('');
    // Record an unconfirmed submission before navigation, refresh or connection loss.
    sessionStorage.setItem(pendingKey, JSON.stringify({ ...reservation, uncertain: true }));
    try {
      const completed = await auth.authorized<{ bookingCode: string }>('/bookings/' + hold.bookingId + '/pay', { body: { method, ...discounts } });
      paid(completed.bookingCode);
    } catch (failure) {
      if (failure instanceof ApiError && failure.identifier === 'BOOKING_NOT_PENDING') paid(hold.bookingCode);
      else if (failure instanceof ApiError && ['BOOKING_EXPIRED', 'SHOWTIME_CANCELLED'].includes(failure.identifier)) {
        sessionStorage.removeItem(pendingKey);
        navigate(failure.identifier === 'BOOKING_EXPIRED' ? reservation.back : reservation.schedule, { replace: true });
      } else if (failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)) {
        setUncertain(true);
        setProblem('We couldn’t confirm payment. Check the existing booking.');
      } else {
        sessionStorage.setItem(pendingKey, JSON.stringify({ ...reservation, uncertain: false }));
        setUncertain(false);
        setProblem(errorText(failure));
        quote.retry();
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function checkOrder() {
    if (staff) auth.setCounterPickup({ bookingCode: hold.bookingCode, unconfirmed: true });
    navigate(destination(hold.bookingCode));
  }

  // Release the held seats now instead of waiting for the hold to expire
  async function cancel() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem('');
    try {
      await auth.authorized('/bookings/' + hold.bookingId + '/cancel', { method: 'POST' });
      sessionStorage.removeItem(pendingKey);
      navigate(reservation.back, { replace: true });
    } catch (failure) {
      // 409: already paid or cancelled elsewhere, so this page no longer holds any seats
      if (failure instanceof ApiError && failure.status === 409) {
        sessionStorage.removeItem(pendingKey);
        navigate(reservation.back, { replace: true });
      } else setProblem(errorText(failure));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <section className="container-xl section">
    <Link className="text-link" to={reservation.schedule}>← Back to showtimes</Link>
    <BookingProgress step="Payment" staff={staff} />
    <PageHeading title="Payment" detail={show.movie.title + ' · ' + cinema + ' · ' + screeningTime(show.startTime)} />
    <form onSubmit={pay} className="booking-layout">
      <div className="stack">
        <div className="panel deadline" data-state={remaining ? remaining < 60 ? 'ending' : 'active' : 'expired'}>
          <Clock3 size={22} aria-hidden="true" /><div><strong>{remaining ? 'Time left to pay' : 'Your seat hold expired'}</strong><small>Booking reference <code>{hold.bookingCode}</code></small></div>
          {remaining > 0 && <time dateTime={'PT' + remaining + 'S'}>{timer}</time>}
          {remaining > 0 && !uncertain && <button type="button" className="button secondary" disabled={busy} onClick={cancel}>Cancel booking</button>}
        </div>
        {uncertain && <div className="panel stack">
          <p>Check booking {hold.bookingCode} before continuing.</p>
          <button type="button" className="button secondary" onClick={checkOrder}>{staff ? 'Check at ticket pickup' : 'Check booking status'}</button>
          {staff && remaining > 0 && <button type="button" className="button secondary" onClick={() => {
            setUncertain(false);
            setProblem('');
            quote.retry();
          }}>Continue paying for this booking</button>}
        </div>}
        {!remaining && !busy ? <div className="panel"><Link className="button secondary" to={reservation.back} onClick={() => {
          sessionStorage.removeItem(pendingKey);
        }}>Choose seats again</Link></div> : <>
          <fieldset className="panel form" aria-labelledby="promotions-heading" disabled={busy || uncertain}>
            <h2 id="promotions-heading">Promotions</h2>
            <div className="checkout-field">
              <label>Promo code<input value={voucher} maxLength={20} onChange={e => { setVoucher(e.target.value); setProblem(''); }} placeholder="Optional promo code"
                aria-invalid={Boolean(voucherError)} aria-describedby={voucherError ? 'promo-error' : undefined} /></label>
              {voucherError && <p className="error" id="promo-error" role="alert">{voucherError}</p>}
            </div>
            {!staff && <div className="checkout-field">
              <label>Points to redeem<input type="number" min={0} max={auth.user?.role === 'customer' ? auth.user.loyaltyPoints : undefined} step={1} value={points} onChange={e => { setPoints(e.target.value); setProblem(''); }}
                aria-invalid={Boolean(pointsError)} aria-describedby={pointsError ? 'points-error' : 'points-balance'} /></label>
              {auth.user?.role === 'customer' && <small id="points-balance">Balance: {auth.user.loyaltyPoints} points · 1 point = ₫1,000</small>}
              {pointsError && <p className="error" id="points-error" role="alert">{pointsError}</p>}
            </div>}
          </fieldset>
          <fieldset className="panel stack" aria-labelledby="payment-method-heading" disabled={busy || uncertain}>
            <h2 id="payment-method-heading">Payment method</h2>
            {(staff ? ['cash', 'card'] as const : ['card', 'e_wallet'] as const).map(value => {
              const Icon = paymentIcons[value];
              return <label className="radio payment-option" key={value}>
                <input type="radio" name="method" checked={method === value} onChange={() => setMethod(value)} />
                <Icon size={19} aria-hidden="true" /><span>{paymentNames[value]}{value !== 'cash' && <small>Simulated payment</small>}</span>
              </label>;
            })}
          </fieldset>
        </>}
      </div>
      <aside className="panel summary stack">
        <h2>Order details</h2>
        {reservation.tickets.map(ticket => <div key={ticket.label} className="line"><span>{ticket.label} · {catalogLabel(ticket.type)}</span><strong>{money(ticket.price)}</strong></div>)}
        {reservation.products.map(product => <div key={catalogLabel(product.name)} className="line"><span>{catalogLabel(product.name)} × {product.quantity}</span><strong>{money(product.price * product.quantity)}</strong></div>)}
        {quote.data && <>
          {quote.data.discountAmount > 0 && <div className="line"><span>Promo discount</span><span>−{money(quote.data.discountAmount)}</span></div>}
          {!staff && quote.data.pointsUsed > 0 && <div className="line"><span>{quote.data.pointsUsed} points redeemed</span><span>−{money(quote.data.pointsUsed * 1000)}</span></div>}
          {quote.data.pointsEarned > 0 && <small>+{quote.data.pointsEarned} points earned</small>}
        </>}
        <div className="line total"><span>{quote.data ? 'Total due' : 'Subtotal'}</span><strong>{money(quote.data?.totalAmount ?? hold.subtotal)}</strong></div>
        {quoteLoading && <small role="status">Updating total…</small>}
        {quote.error != null && !uncertain && !voucherError && !pointsError && <Status error={quote.error} retry={quote.retry} />}
        {problem && <p className="error" role="alert">{problem}</p>}
        <button className="button primary" disabled={busy || uncertain || !remaining || !quote.data}>
          {busy ? 'Processing payment…' : 'Pay' + (quote.data ? ' ' + money(quote.data.totalAmount) : '')}
        </button>
      </aside>
      {!staff && remaining > 0 && <div className="mobile-action">
        <div><small>{quote.data ? 'Total due' : 'Subtotal'} · {timer}</small><strong>{money(quote.data?.totalAmount ?? hold.subtotal)}</strong></div>
        <button className="button primary" disabled={busy || uncertain || !quote.data}>{busy ? 'Working…' : 'Pay'}</button>
      </div>}
    </form>
  </section>;
}
