import { cashOptions } from './counter/rules';
import { useLanguage } from './customer/locale';
import { useDeadline } from './customer/time';
import { activeHold, catalogQuery } from './customer/rules';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Armchair,
  ArrowRight,
  Banknote,
  Check,
  ChevronRight,
  Clock3,
  CreditCard,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import {
  ApiError,
  query,
  request,
  type Hold,
  type PaymentMethod,
  type Product,
  type Quote,
  type Schedule,
  type Seat,
  type SeatType,
  type Showtime,
  type TicketType,
} from './api';
import { draftKey, ownerOf, pendingKey, useAuth } from './auth';
import { venueName, screeningTime } from './format';
import { PageHeading, Status, useLoad } from './ui';

type Draft = { path: string; seats: Record<number, number>; products: Record<number, number> };
type Reservation = {
  owner: string;
  hold: Hold;
  show: Showtime;
  cinema: string;
  back: string;
  schedule: string;
  tickets: { label: string; type: string; price: number }[];
  products: { name: string; quantity: number; price: number }[];
  uncertain?: boolean;
  memberPhoneSuffix?: string;
};

function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export function pendingReservation() {
  return readStored<Reservation>(pendingKey);
}
const seatLabel = (seat: Seat) => seat.seatRow + seat.seatNumber;
export function useActiveReservation() {
  const { user } = useAuth();
  const saved = pendingReservation();
  const deadline = saved ? Date.parse(saved.hold.holdExpiresAt) : NaN;
  const now = useDeadline(deadline);
  return user && saved && activeHold(ownerOf(user), saved.owner, deadline, now) ? saved : null;
}

function useSeatUpdates(id: number, initial: Seat[], busy: boolean) {
  const [seats, setSeats] = useState(initial);
  const [stale, setStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setRefreshing(true);
    try {
      const latest = await request<Seat[]>('/showtimes/' + id + '/seats', { signal: controller.signal });
      if (!controller.signal.aborted) {
        setSeats(latest);
        setStale(false);
      }
      return latest;
    } catch (error) {
      if (!controller.signal.aborted) setStale(true);
      throw error;
    } finally {
      if (current.current === controller) {
        current.current = null;
        setRefreshing(false);
      }
    }
  }, [id]);
  const background = useCallback(() => {
    if (!busy && !document.hidden && !current.current) void refresh().catch(() => undefined);
  }, [busy, refresh]);
  useEffect(() => {
    const timer = window.setInterval(background, 15000);
    window.addEventListener('focus', background);
    document.addEventListener('visibilitychange', background);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', background);
      document.removeEventListener('visibilitychange', background);
    };
  }, [background]);
  useEffect(() => () => current.current?.abort(), []);
  return { seats, refresh, background, refreshing, stale };
}

const paymentIcons = { cash: Banknote, card: CreditCard, e_wallet: Wallet };

function BookingProgress({ step, staff }: { step: 'Seats' | 'Payment'; staff: boolean }) {
  const { t } = useLanguage();
  return (
    <ol className="booking-progress" aria-label={t('Booking progress', 'Tiến trình đặt vé')}>
      <li aria-current={step === 'Seats' ? 'step' : undefined}>
        {step === 'Payment' && <Check size={15} aria-hidden="true" />} {t('Seats', 'Chọn ghế')}
      </li>
      <li aria-current={step === 'Payment' ? 'step' : undefined}>
        <ChevronRight size={14} aria-hidden="true" /> {t('Payment', 'Thanh toán')}
      </li>
      <li>
        <ChevronRight size={14} aria-hidden="true" /> {staff ? 'In vé' : t('Tickets', 'Nhận vé')}
      </li>
    </ol>
  );
}

function seatPair(seat: Seat, seats: Seat[]) {
  if (!seat.isCouple) return [seat];
  const partner = seat.seatNumber % 2 ? seat.seatNumber + 1 : seat.seatNumber - 1;
  const match = seats.find((other) => other.seatRow === seat.seatRow && other.seatNumber === partner && other.isCouple);
  return match ? [seat, match] : [];
}

function availableSelection(selection: Draft['seats'], seats: Seat[], types: TicketType[]) {
  return Object.fromEntries(
    Object.entries(selection).filter(([id, type]) => {
      const seat = seats.find((item) => item.seatId === Number(id));
      if (!seat || !types.some((item) => item.ticketTypeId === type)) return false;
      const group = seatPair(seat, seats);
      return group.length && group.every((item) => item.status === 'available' && selection[item.seatId] !== undefined);
    }),
  );
}

export function BookSeats({ staff = false }: { staff?: boolean }) {
  const { t } = useLanguage();
  const { showtimeId } = useParams();
  const [params] = useSearchParams();
  const auth = useAuth();
  const location = useLocation();
  const path = location.pathname + location.search;
  const cinemaId =
    staff && auth.user?.role !== 'customer' ? auth.user?.cinema?.cinemaId : Number(params.get('cinemaId'));
  const date = params.get('date');
  const movieId = params.get('movieId');
  const backParams = new URLSearchParams(catalogQuery(new URLSearchParams(params.get('filters') ?? '')));
  if (date) backParams.set('date', date);
  if (staff)
    for (const key of ['search', 'format', 'version']) {
      const value = params.get(key);
      if (value) backParams.set(key, value);
    }
  const scheduleURL =
    (staff ? '/staff/sales' : movieId ? '/movies/' + movieId : cinemaId ? '/cinemas/' + cinemaId : '/cinemas') +
    '?' +
    backParams +
    (staff ? '' : '#lich-chieu');
  const valid = /^\d+$/.test(showtimeId ?? '') && date && /^\d{4}-\d{2}-\d{2}$/.test(date) && cinemaId;

  const data = useLoad(path + '|' + cinemaId, async (signal) => {
    if (!valid) return null;
    const [venues, seats, ticketTypes, seatTypes, products] = await Promise.all([
      request<Schedule[]>('/showtimes' + query({ date, cinemaId }), { signal }),
      request<Seat[]>('/showtimes/' + showtimeId + '/seats', { signal }),
      request<TicketType[]>('/ticket-types', { signal }),
      request<SeatType[]>('/seat-types', { signal }),
      request<Product[]>('/products', { signal }),
    ]);
    const venue = venues.find((item) => item.cinemaId === cinemaId);
    const show = venue?.showtimes.find((item) => item.showtimeId === Number(showtimeId));
    return venue && show ? { venue, show, seats, ticketTypes, seatTypes, products } : null;
  });

  return (
    <section className="container-xl section">
      <Link className="text-link" to={scheduleURL}>
        {t('← Back to showtimes', '← Quay lại lịch chiếu')}
      </Link>
      {data.error != null ? (
        <Status error={data.error} retry={data.retry} />
      ) : data.data === undefined ? (
        <Status />
      ) : !data.data ? (
        <Status>
          {t(
            'This screening is no longer available. Choose another showtime.',
            'Suất chiếu này không còn mở bán. Hãy chọn suất khác.',
          )}
        </Status>
      ) : (
        <OrderBuilder key={path} {...data.data} staff={staff} path={path} schedule={scheduleURL} />
      )}
    </section>
  );
}

function OrderBuilder({
  show,
  seats: initialSeats,
  venue,
  ticketTypes,
  seatTypes,
  products,
  staff,
  path,
  schedule,
}: {
  show: Showtime;
  seats: Seat[];
  venue: Schedule;
  ticketTypes: TicketType[];
  seatTypes: SeatType[];
  products: Product[];
  staff: boolean;
  path: string;
  schedule: string;
}) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = readStored<Draft>(draftKey);
    return saved?.path === path ? saved : { path, seats: {}, products: {} };
  });
  const { t, label: catalogLabel, money, problem: errorText } = useLanguage();
  const seatStatus = {
    available: t('Available', 'Còn trống'),
    held: t('Held', 'Đang giữ'),
    sold: t('Sold', 'Đã bán'),
    inactive: t('Out of service', 'Ngừng phục vụ'),
  };
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [closed, setClosed] = useState(false);
  const submitting = useRef(false);
  const {
    seats,
    refresh: reloadSeats,
    background,
    refreshing,
    stale,
  } = useSeatUpdates(show.showtimeId, initialSeats, busy);
  const current = availableSelection(draft.seats, seats, ticketTypes);
  const selected = seats.filter((seat) => current[seat.seatId] !== undefined);
  const lost = Object.keys(draft.seats).filter((id) => current[Number(id)] === undefined);
  const chosenProducts = products.filter((product) => draft.products[product.productId] > 0);
  const ticketType = (seat: Seat) => ticketTypes.find((type) => type.ticketTypeId === current[seat.seatId]);
  const price = (seat: Seat) => Math.max(0, show.basePrice + seat.surcharge - (ticketType(seat)?.discount ?? 0));
  const subtotal =
    selected.reduce((sum, seat) => sum + price(seat), 0) +
    chosenProducts.reduce((sum, product) => sum + product.price * draft.products[product.productId], 0);
  const rows = [...new Set(seats.map((seat) => seat.seatRow))];
  const columns = [...new Set(seats.map((seat) => seat.seatNumber))].sort((a, b) => a - b);
  const checkoutPath = staff ? '/staff/checkout/' : '/checkout/';
  const activeHold = useActiveReservation();
  const [lostSeats, setLostSeats] = useState<string[]>([]);
  const showStart = Date.parse(show.startTime);
  const started = useDeadline(showStart) >= showStart;
  useEffect(() => {
    if (!lost.length) return;
    setLostSeats(
      lost
        .map((id) => seats.find((s) => s.seatId === Number(id)))
        .map((s) => (s ? seatLabel(s) : ''))
        .filter(Boolean),
    );
    // Never silently reselect a seat if somebody else's hold is later released.
    setDraft((old) => ({ ...old, seats: availableSelection(old.seats, seats, ticketTypes) }));
  }, [seats, ticketTypes, draft.seats]);

  useEffect(() => {
    if (!staff) sessionStorage.setItem(draftKey, JSON.stringify(draft));
  }, [draft, staff]);

  function toggle(seat: Seat) {
    setLostSeats([]);
    const pair = seatPair(seat, seats);
    setDraft((old) => {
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

  async function hold(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || !selected.length || activeHold || closed || Date.now() >= showStart) return;
    if (!auth.user) {
      navigate('/login' + query({ next: path }));
      return;
    }
    if (!staff && auth.user.role !== 'customer') {
      setProblem(
        t('Sign in with a customer account to book online.', 'Vui lòng đăng nhập tài khoản khách hàng để đặt vé.'),
      );
      return;
    }
    submitting.current = true;
    setBusy(true);
    setProblem('');
    try {
      const latest = await reloadSeats();
      if (Object.keys(availableSelection(current, latest, ticketTypes)).length !== selected.length) {
        setProblem(
          t(
            'Seat availability changed. Review your selection before continuing.',
            'Sơ đồ ghế đã thay đổi. Hãy kiểm tra lại trước khi tiếp tục.',
          ),
        );
        return;
      }
      const response = await auth.authorized<Hold>('/bookings', {
        body: {
          showtimeId: show.showtimeId,
          seats: selected.map((seat) => ({ seatId: seat.seatId, ticketTypeId: current[seat.seatId] })),
          products: chosenProducts.map((product) => ({
            productId: product.productId,
            quantity: draft.products[product.productId],
          })),
          ...(staff && phone.trim() ? { customerPhone: phone.trim() } : {}),
        },
      });
      const reservation: Reservation = {
        owner: ownerOf(auth.user),
        hold: response,
        show,
        cinema: venueName(venue.name),
        back: path,
        memberPhoneSuffix: staff && phone ? phone.slice(-4) : undefined,
        schedule,
        tickets: response.tickets.map((ticket) => {
          const seat = selected.find((item) => item.seatId === ticket.seatId);
          return {
            label: seat ? seatLabel(seat) : String(ticket.seatId),
            type: ticketTypes.find((type) => type.ticketTypeId === ticket.ticketTypeId)?.name ?? '',
            price: ticket.price,
          };
        }),
        products: response.bookingProducts.map((product) => ({
          name: products.find((item) => item.productId === product.productId)?.name ?? 'Snacks and drinks',
          quantity: product.quantity,
          price: product.unitPrice,
        })),
      };
      sessionStorage.setItem(pendingKey, JSON.stringify(reservation));
      if (!staff) sessionStorage.removeItem(draftKey);
      navigate(checkoutPath + response.bookingId);
    } catch (failure) {
      if (failure instanceof ApiError && failure.identifier === 'SHOWTIME_CLOSED') setClosed(true);
      if (failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)) {
        setProblem(
          t(
            'We couldn’t confirm the hold. Check the seat map before trying again.',
            'Chưa xác nhận được việc giữ ghế. Kiểm tra sơ đồ trước khi thử lại.',
          ),
        );
        await reloadSeats().catch(() => undefined);
      } else {
        setProblem(errorText(failure));
        if (failure instanceof ApiError && (failure.status === 409 || failure.identifier === 'SEAT_INACTIVE'))
          await reloadSeats().catch(() => undefined);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <BookingProgress step="Seats" staff={staff} />
      <PageHeading
        title={show.movie.title}
        detail={venueName(venue.name) + ' · ' + show.roomName + ' · ' + screeningTime(show.startTime)}
      />
      <form className="booking-layout" onSubmit={hold}>
        <div className="stack">
          <div className="panel">
            <div className="map-title">
              <h2>
                <Armchair size={21} />
                {t('Choose seats', 'Chọn ghế')}
              </h2>
              <button type="button" onClick={background} className="text-link" disabled={busy || refreshing}>
                <RefreshCw size={15} />
                {t('Refresh', 'Cập nhật')}
              </button>
            </div>
            {stale && (
              <p role="alert" className="error">
                {t('Seat data may have changed. Refresh to check availability.', 'Chưa thể cập nhật ghế. Hãy thử lại.')}
              </p>
            )}
            <p className="seat-map-hint" id="seat-map-hint">
              {t(
                'Updated every 15 seconds. Scroll across to see more seats.',
                'Sơ đồ tự cập nhật mỗi 15 giây. Vuốt ngang để xem thêm ghế.',
              )}
            </p>
            <div className="screen">{t('Screen', 'Màn hình')}</div>
            <div
              className="seat-scroll"
              role="region"
              aria-label={t('Seat map', 'Sơ đồ ghế')}
              aria-describedby="seat-map-hint"
              tabIndex={0}
            >
              <div className="seat-map">
                {rows.map((row) => (
                  <div className="seat-row" key={row}>
                    <span className="row-label">{row}</span>
                    {columns.map((column) => {
                      const seat = seats.find((item) => item.seatRow === row && item.seatNumber === column);
                      if (!seat) return <span className="seat-gap" key={column} />;
                      const pair = seatPair(seat, seats);
                      const chosen = current[seat.seatId] !== undefined;
                      const disabled =
                        started ||
                        closed ||
                        !pair.length ||
                        pair.some((item) => item.status !== 'available') ||
                        busy ||
                        !ticketTypes.length;
                      const unavailablePair = seat.isCouple && disabled && !busy && seat.status === 'available';
                      return (
                        <button
                          type="button"
                          key={column}
                          disabled={disabled}
                          aria-pressed={chosen}
                          aria-label={
                            t('Seat ', 'Ghế ') +
                            column +
                            t(', row ', ', hàng ') +
                            row +
                            ', ' +
                            catalogLabel(seat.seatType) +
                            ', ' +
                            (unavailablePair
                              ? t('Pair unavailable', 'Cặp ghế không còn trống')
                              : seatStatus[seat.status]) +
                            ', ' +
                            money(show.basePrice + seat.surcharge)
                          }
                          className={
                            'seat seat-' + seat.status + (seat.isCouple ? ' couple' : seat.surcharge ? ' vip' : '')
                          }
                          onClick={() => toggle(seat)}
                        >
                          {seat.status === 'available' && !unavailablePair ? column : <span aria-hidden="true">×</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="seat-legend">
              <span>
                <i />
                {t(' Available', ' Còn trống')}
              </span>
              <span>
                <i className="chosen" />
                {t(' Selected', ' Đã chọn')}
              </span>
              <span>
                <i className="held" />
                {t(' Held', ' Đang giữ')}
              </span>
              <span>
                <i className="unavailable" />
                {t(' Sold / Out of service', ' Đã bán / ngừng phục vụ')}
              </span>
            </div>
            <p className="muted">
              {seatTypes
                .map((type) => catalogLabel(type.name) + (type.surcharge ? ' +' + money(type.surcharge) : ''))
                .join(' · ')}
            </p>
            {!!lostSeats.length && (
              <p className="error" role="status">
                {t('No longer available', 'Ghế không còn trống')}: {lostSeats.join(', ')}.{' '}
                {t('Review your selection.', 'Hãy chọn lại ghế.')}
              </p>
            )}
            {started && (
              <p className="error" role="alert">
                {t(
                  'This screening has started. Choose another showtime.',
                  'Suất chiếu đã bắt đầu. Hãy chọn suất khác.',
                )}
              </p>
            )}
          </div>
          {selected.length > 0 && (
            <div className="panel">
              <h2>{t('Ticket type', 'Loại vé')}</h2>
              <div className="stack">
                {selected.map((seat) => (
                  <label className="ticket-option" key={seat.seatId}>
                    <strong>{seatLabel(seat)}</strong>
                    <select
                      value={current[seat.seatId]}
                      disabled={busy}
                      aria-label={t('Ticket type for seat ', 'Loại vé cho ghế ') + seatLabel(seat)}
                      onChange={(event) =>
                        setDraft((old) => ({
                          ...old,
                          seats: { ...current, [seat.seatId]: Number(event.target.value) },
                        }))
                      }
                    >
                      {ticketTypes.map((type) => (
                        <option value={type.ticketTypeId} key={type.ticketTypeId}>
                          {catalogLabel(type.name)}
                        </option>
                      ))}
                    </select>
                    <span>{money(price(seat))}</span>
                    {ticketType(seat)?.description && (
                      <small>{catalogLabel(ticketType(seat)?.description ?? '')}</small>
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}
          {products.length > 0 && (
            <div className="panel">
              <h2>
                <ShoppingBag size={20} />
                {t(' Snacks and drinks', ' Bắp nước')}
              </h2>
              {products.map((product) => (
                <div className="line product" key={product.productId}>
                  <div>
                    <strong>{catalogLabel(product.name)}</strong>
                    <small>{money(product.price)}</small>
                  </div>
                  <div className="quantity">
                    <button
                      type="button"
                      aria-label={t('Remove ', 'Giảm ') + catalogLabel(product.name)}
                      disabled={busy || !draft.products[product.productId]}
                      onClick={() =>
                        setDraft((old) => ({
                          ...old,
                          products: {
                            ...old.products,
                            [product.productId]: Math.max(0, (old.products[product.productId] ?? 0) - 1),
                          },
                        }))
                      }
                    >
                      <Minus size={17} />
                    </button>
                    <output aria-label={t('Quantity of ', 'Số lượng ') + catalogLabel(product.name)}>
                      {draft.products[product.productId] ?? 0}
                    </output>
                    <button
                      type="button"
                      aria-label={t('Add ', 'Thêm ') + catalogLabel(product.name)}
                      disabled={busy}
                      onClick={() =>
                        setDraft((old) => ({
                          ...old,
                          products: {
                            ...old.products,
                            [product.productId]: (old.products[product.productId] ?? 0) + 1,
                          },
                        }))
                      }
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <aside className="panel summary stack">
          <h2>{t('Order summary', 'Đơn đặt vé')}</h2>
          {staff && (selected.length > 0 || chosenProducts.length > 0) && (
            <button
              type="button"
              className="text-link desk-clear"
              disabled={busy}
              onClick={() => {
                setDraft({ path, seats: {}, products: {} });
                setPhone('');
                setProblem('');
                setLostSeats([]);
              }}
            >
              Bỏ chọn ghế và món
            </button>
          )}
          <p>
            {show.format} · {show.movie.ageRating} · {show.roomName}
          </p>
          <div className="seat-selection" role="status" aria-atomic="true">
            {selected.length ? (
              <>
                <span>{t(selected.length === 1 ? 'Selected seat' : 'Selected seats', 'Ghế đã chọn')}</span>
                <ul>
                  {selected.map((seat) => (
                    <li key={seat.seatId}>{seatLabel(seat)}</li>
                  ))}
                </ul>
              </>
            ) : (
              <span>{t('Choose an available seat to start.', 'Chọn ghế trống để bắt đầu.')}</span>
            )}
          </div>
          {chosenProducts.map((item) => (
            <div className="line" key={item.productId}>
              <span>
                {catalogLabel(item.name)} × {draft.products[item.productId]}
              </span>
              <span>{money(item.price * draft.products[item.productId])}</span>
            </div>
          ))}
          {staff && (
            <label>
              Số điện thoại thành viên
              <input
                type="tel"
                pattern="[0-9]{10}"
                maxLength={10}
                name="customerPhone"
                placeholder="Để trống nếu là khách vãng lai"
                autoComplete="off"
                value={phone}
                disabled={busy}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setProblem('');
                }}
              />
              <small>Nhập 10 chữ số để tích điểm. Hệ thống kiểm tra khi giữ ghế.</small>
            </label>
          )}
          <div className="line total">
            <span>{t('Subtotal', 'Tạm tính')}</span>
            <strong>{money(subtotal)}</strong>
          </div>
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          {activeHold ? (
            <Link className="button primary" to={checkoutPath + activeHold.hold.bookingId}>
              {t('Resume booking', 'Tiếp tục đặt vé')} <ArrowRight size={17} />
            </Link>
          ) : (
            <button className="button primary" disabled={busy || !selected.length || closed || started}>
              {busy
                ? t('Checking…', 'Đang kiểm tra…')
                : auth.user
                  ? t('Reserve seats', 'Giữ ghế')
                  : t('Sign in to reserve seats', 'Đăng nhập để giữ ghế')}{' '}
              <ArrowRight size={17} />
            </button>
          )}
        </aside>
        {!staff && (
          <div className="mobile-action">
            <div>
              <small>
                {t('Subtotal', 'Tạm tính')} · {selected.length} {t(selected.length === 1 ? 'seat' : 'seats', 'ghế')}
              </small>
              <strong>{money(subtotal)}</strong>
            </div>
            {activeHold ? (
              <Link className="button primary" to={checkoutPath + activeHold.hold.bookingId}>
                {t('Resume', 'Tiếp tục')}
              </Link>
            ) : (
              <button className="button primary" disabled={busy || !selected.length || closed || started}>
                {busy
                  ? t('Checking…', 'Đang kiểm tra…')
                  : auth.user
                    ? t('Reserve seats', 'Giữ ghế')
                    : t('Sign in', 'Đăng nhập')}
              </button>
            )}
          </div>
        )}
      </form>
    </>
  );
}

export function Checkout({ staff = false }: { staff?: boolean }) {
  const { t } = useLanguage();
  const { bookingId } = useParams();
  const { user } = useAuth();
  const found = pendingReservation();
  if (!found || !user || found.owner !== ownerOf(user) || String(found.hold.bookingId) !== bookingId) {
    return (
      <section className="container-xl section narrow">
        <PageHeading title={t('No active reservation found', 'Không tìm thấy đơn đang giữ ghế')} />
        <div className="actions">
          <Link className="button primary" to={staff ? '/staff/sales' : '/movies'}>
            {t('View showtimes', 'Xem lịch chiếu')}
          </Link>
          <Link className="button secondary" to={staff ? '/staff/tickets' : '/account/bookings'}>
            {staff ? 'In vé' : t('My tickets', 'Vé của tôi')}
          </Link>
        </div>
      </section>
    );
  }
  return <CheckoutOrder key={bookingId} reservation={found} staff={staff} />;
}

function CheckoutOrder({ reservation, staff }: { reservation: Reservation; staff: boolean }) {
  const { t, money, label: catalogLabel, payment, problem: errorText } = useLanguage();
  const { hold, show, cinema } = reservation;
  const auth = useAuth();
  const navigate = useNavigate();
  const [voucher, setVoucher] = useState('');
  const [points, setPoints] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(staff ? 'cash' : 'card');
  const [cash, setCash] = useState('');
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
  const quote = useLoad(canQuote ? quotePath : 'no quote', async (signal) => {
    if (!canQuote) return null;
    await new Promise<void>((resolve) => setTimeout(resolve, 180));
    if (signal.aborted) return null;
    return auth.authorized<Quote>(quotePath, { signal });
  });
  const due = quote.data?.totalAmount;
  const change = staff && method === 'cash' && cash && due !== undefined ? Number(cash) - due : undefined;
  const shortCash = change !== undefined && change < 0;
  const quoteIdentifier = quote.error instanceof ApiError ? quote.error.identifier : '';
  const voucherError = !uncertain && quoteIdentifier?.startsWith('VOUCHER_') ? errorText(quote.error) : '';
  const pointsError = !validPoints
    ? t('Enter a whole number of points, 0 or higher.', 'Nhập số điểm nguyên không âm.')
    : !uncertain && quoteIdentifier?.startsWith('POINTS_')
      ? errorText(quote.error)
      : '';
  const quoteLoading = canQuote && quote.data === undefined && quote.error == null && !uncertain;
  const destination = (code: string) => (staff ? '/staff/tickets' : '/account/bookings/' + encodeURIComponent(code));

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
    };
  }, []);

  function paid(code: string) {
    sessionStorage.removeItem(pendingKey);
    if (staff) auth.setCounterPickup({ bookingCode: code });
    navigate(destination(code), { replace: true, state: staff ? null : { paid: code } });
    if (!staff) void auth.refresh();
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (sending.current || uncertain || shortCash || !quote.data || Date.now() >= Date.parse(hold.holdExpiresAt))
      return;
    sending.current = true;
    setBusy(true);
    setProblem('');
    // Record an unconfirmed submission before navigation, refresh or connection loss.
    sessionStorage.setItem(pendingKey, JSON.stringify({ ...reservation, uncertain: true }));
    try {
      const completed = await auth.authorized<{ bookingCode: string }>('/bookings/' + hold.bookingId + '/pay', {
        body: { method, ...discounts },
      });
      paid(completed.bookingCode);
    } catch (failure) {
      if (failure instanceof ApiError && failure.identifier === 'BOOKING_NOT_PENDING') paid(hold.bookingCode);
      else if (failure instanceof ApiError && ['BOOKING_EXPIRED', 'SHOWTIME_CANCELLED'].includes(failure.identifier)) {
        sessionStorage.removeItem(pendingKey);
        navigate(failure.identifier === 'BOOKING_EXPIRED' ? reservation.back : reservation.schedule, { replace: true });
      } else if (failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)) {
        setUncertain(true);
        setProblem(
          t(
            'We couldn’t confirm payment. Check the existing booking.',
            'Chưa thể xác nhận thanh toán. Kiểm tra trạng thái đơn trước khi tiếp tục.',
          ),
        );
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

  return (
    <section className="container-xl section">
      <Link className="text-link" to={reservation.schedule}>
        {t('← Back to showtimes', '← Quay lại lịch chiếu')}
      </Link>
      <BookingProgress step="Payment" staff={staff} />
      <PageHeading
        title={t('Payment', 'Thanh toán')}
        detail={show.movie.title + ' · ' + cinema + ' · ' + screeningTime(show.startTime)}
      />
      <form onSubmit={pay} className="booking-layout">
        <div className="stack">
          <div className="panel deadline" data-state={remaining ? (remaining < 60 ? 'ending' : 'active') : 'expired'}>
            <Clock3 size={22} aria-hidden="true" />
            <div>
              <strong>
                {remaining
                  ? t('Time left to pay', 'Thời gian còn lại')
                  : t('Your seat hold expired', 'Đã hết hạn giữ ghế')}
              </strong>
              <small>
                {t('Booking reference', 'Mã đặt vé')} <code>{hold.bookingCode}</code>
              </small>
            </div>
            {remaining > 0 && <time dateTime={'PT' + remaining + 'S'}>{timer}</time>}
          </div>
          {uncertain && (
            <div className="panel stack">
              <p>
                {t('Check booking ', 'Kiểm tra đơn ')}
                {hold.bookingCode}
                {t(' before continuing.', ' trước khi tiếp tục.')}
              </p>
              <button type="button" className="button secondary" onClick={checkOrder}>
                {staff ? 'Kiểm tra đơn tại quầy in' : t('Check booking status', 'Kiểm tra đơn')}
              </button>
              {staff && remaining > 0 && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setUncertain(false);
                    setProblem('');
                    quote.retry();
                  }}
                >
                  Tiếp tục thanh toán đơn này
                </button>
              )}
            </div>
          )}
          {!remaining && !busy ? (
            <div className="panel">
              <Link
                className="button secondary"
                to={reservation.back}
                onClick={() => {
                  sessionStorage.removeItem(pendingKey);
                }}
              >
                {t('Choose seats again', 'Chọn lại ghế')}
              </Link>
            </div>
          ) : (
            <>
              <fieldset className="panel form" aria-labelledby="promotions-heading" disabled={busy || uncertain}>
                <h2 id="promotions-heading">{t('Promotions', 'Ưu đãi')}</h2>
                <div className="checkout-field">
                  <label>
                    {t('Promo code', 'Mã giảm giá')}
                    <input
                      value={voucher}
                      maxLength={20}
                      onChange={(e) => {
                        setVoucher(e.target.value.toUpperCase());
                        setProblem('');
                      }}
                      placeholder={t('Optional promo code', 'Nhập mã nếu có')}
                      aria-invalid={Boolean(voucherError)}
                      aria-describedby={voucherError ? 'promo-error' : undefined}
                    />
                  </label>
                  {voucherError && (
                    <p className="error" id="promo-error" role="alert">
                      {voucherError}
                    </p>
                  )}
                </div>
                {!staff && (
                  <div className="checkout-field">
                    <label>
                      {t('Points to redeem', 'Điểm muốn dùng')}
                      <input
                        type="number"
                        min={0}
                        max={auth.user?.role === 'customer' ? auth.user.loyaltyPoints : undefined}
                        step={1}
                        value={points}
                        onChange={(e) => {
                          setPoints(e.target.value);
                          setProblem('');
                        }}
                        aria-invalid={Boolean(pointsError)}
                        aria-describedby={pointsError ? 'points-error' : 'points-balance'}
                      />
                    </label>
                    {auth.user?.role === 'customer' && (
                      <small id="points-balance">
                        {t('Balance', 'Số dư')}: {auth.user.loyaltyPoints}{' '}
                        {t('points · 1 point = ₫1,000', 'điểm · 1 điểm = 1.000 ₫')}
                      </small>
                    )}
                    {pointsError && (
                      <p className="error" id="points-error" role="alert">
                        {pointsError}
                      </p>
                    )}
                  </div>
                )}
              </fieldset>
              <fieldset className="panel stack" aria-labelledby="payment-method-heading" disabled={busy || uncertain}>
                <h2 id="payment-method-heading">{t('Payment method', 'Phương thức thanh toán')}</h2>
                {(staff ? (['cash', 'card'] as const) : (['card', 'e_wallet'] as const)).map((value) => {
                  const Icon = paymentIcons[value];
                  return (
                    <label className="radio payment-option" key={value}>
                      <input type="radio" name="method" checked={method === value} onChange={() => setMethod(value)} />
                      <Icon size={19} aria-hidden="true" />
                      <span>
                        {payment(value)}
                        {value !== 'cash' && <small>{t('Simulated payment', 'Thanh toán giả lập')}</small>}
                      </span>
                    </label>
                  );
                })}
                {staff && method === 'cash' && due !== undefined && due > 0 && (
                  <div className="cash-tools">
                    <label>
                      Tiền khách đưa (₫)
                      <input
                        inputMode="numeric"
                        name="cashReceived"
                        autoComplete="off"
                        placeholder="Tùy chọn"
                        value={cash}
                        onChange={(e) => setCash(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      />
                    </label>
                    <div>
                      <button type="button" onClick={() => setCash(String(due))}>
                        Vừa đủ
                      </button>
                      {cashOptions(due).map((amount) => (
                        <button key={amount} type="button" onClick={() => setCash(String(amount))}>
                          {money(amount)}
                        </button>
                      ))}
                    </div>
                    {change !== undefined && (
                      <output className={shortCash ? 'error' : 'accent'}>
                        {shortCash ? 'Còn thiếu ' : 'Tiền thừa '}
                        {money(Math.abs(change))}
                      </output>
                    )}
                  </div>
                )}
              </fieldset>
            </>
          )}
        </div>
        <aside className="panel summary stack">
          <h2>{t('Order details', 'Chi tiết đơn')}</h2>
          {staff && (
            <small>
              {reservation.memberPhoneSuffix
                ? 'Thành viên · SĐT kết thúc bằng ' + reservation.memberPhoneSuffix
                : 'Khách vãng lai'}
            </small>
          )}
          {reservation.tickets.map((ticket) => (
            <div key={ticket.label} className="line">
              <span>
                {ticket.label} · {catalogLabel(ticket.type)}
              </span>
              <strong>{money(ticket.price)}</strong>
            </div>
          ))}
          {reservation.products.map((product) => (
            <div key={catalogLabel(product.name)} className="line">
              <span>
                {catalogLabel(product.name)} × {product.quantity}
              </span>
              <strong>{money(product.price * product.quantity)}</strong>
            </div>
          ))}
          {quote.data && (
            <>
              {quote.data.discountAmount > 0 && (
                <div className="line">
                  <span>{t('Promo discount', 'Giảm theo mã')}</span>
                  <span>−{money(quote.data.discountAmount)}</span>
                </div>
              )}
              {!staff && quote.data.pointsUsed > 0 && (
                <div className="line">
                  <span>
                    {quote.data.pointsUsed} {t('points redeemed', 'điểm đã dùng')}
                  </span>
                  <span>−{money(quote.data.pointsUsed * 1000)}</span>
                </div>
              )}
              {(!staff || reservation.memberPhoneSuffix) && quote.data.pointsEarned > 0 && (
                <small>
                  +{quote.data.pointsEarned} {t('points to earn', 'điểm sẽ nhận')}
                </small>
              )}
            </>
          )}
          <div className="line total">
            <span>{quote.data ? t('Total due', 'Cần trả') : t('Subtotal', 'Tạm tính')}</span>
            <strong>{money(quote.data?.totalAmount ?? hold.subtotal)}</strong>
          </div>
          {quoteLoading && <small role="status">{t('Updating total…', 'Đang cập nhật giá…')}</small>}
          {quote.error != null && !uncertain && !voucherError && !pointsError && (
            <Status error={quote.error} retry={quote.retry} />
          )}
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          <button className="button primary" disabled={busy || uncertain || shortCash || !remaining || !quote.data}>
            {busy
              ? t('Processing payment…', 'Đang xử lý…')
              : (staff ? 'Xác nhận thu' : t('Pay', 'Thanh toán')) +
                (quote.data ? ' ' + money(quote.data.totalAmount) : '')}
          </button>
        </aside>
        {!staff && remaining > 0 && (
          <div className="mobile-action">
            <div>
              <small>
                {quote.data ? t('Total due', 'Cần trả') : t('Subtotal', 'Tạm tính')} · {timer}
              </small>
              <strong>{money(quote.data?.totalAmount ?? hold.subtotal)}</strong>
            </div>
            <button className="button primary" disabled={busy || uncertain || !quote.data}>
              {busy ? t('Working…', 'Đang xử lý…') : t('Pay', 'Thanh toán')}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
