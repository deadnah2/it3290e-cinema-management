import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Camera, CheckCircle2, MapPin, Printer, QrCode, Ticket, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, errorText, request, type Admission, type BookingRow, type Order, type Pickup } from './api';
import { ownerOf, pendingKey, useAuth } from './auth';
import { pendingReservation } from './booking';
import { catalogLabel, venueName, money, paymentNames, screeningTime } from './format';
import { Brand, PageHeading, Poster, Status, useLoad } from './ui';

function TicketQR({ code }: { code: string }) {
  return <div className="qr"><QRCodeSVG value={code} size={144} marginSize={3} level="M" title={'Admission code ' + code} /><code>{code}</code></div>;
}

export function MyBookings() {
  const auth = useAuth();
  const list = useLoad('my-bookings', signal => auth.authorized<BookingRow[]>('/me/bookings', { signal }));
  return <section className="container-xl section narrow"><PageHeading title="My tickets" />
    {list.error != null ? <Status error={list.error} retry={list.retry} /> : !list.data ? <Status /> :
      list.data.length ? <div className="stack">{list.data.map(order => <Link className="panel order-row" key={order.bookingCode} to={'/account/bookings/' + encodeURIComponent(order.bookingCode)}>
        <Poster title={order.title} src={order.posterUrl} />
        <div><h2>{order.title}</h2><p>{venueName(order.cinemaName)} · {order.roomName}</p><p>{screeningTime(order.startTime)} · {order.ticketCount} tickets</p>
          {order.status === 'paid' && <p>{order.checkedInCount} of {order.ticketCount} checked in</p>}
          <code>{order.bookingCode}</code></div>
        <div><span className="pill">{order.status === 'paid' ? 'Paid' : 'Cancelled / refunded'}</span><strong>{money(order.totalAmount)}</strong></div>
      </Link>)}</div> : <div className="state"><p>You don’t have any tickets yet.</p><Link className="button primary" to="/movies">Browse movies</Link></div>}
  </section>;
}

function useDeadline(deadline?: number) {
  const [, refresh] = useState(0);
  const remaining = deadline === undefined ? undefined : deadline - Date.now();
  useEffect(() => {
    if (remaining === undefined || remaining <= 0) return;
    // A screening can be further away than the browser's maximum timer delay.
    const timer = setTimeout(() => refresh(value => value + 1), Math.min(remaining, 86400000));
    return () => clearTimeout(timer);
  }, [remaining]);
  return remaining !== undefined && remaining <= 0;
}

export function BookingDetail() {
  const { bookingCode } = useParams();
  const auth = useAuth();
  const endpoint = '/me/bookings/' + encodeURIComponent(bookingCode ?? '');
  const result = useLoad(endpoint, signal => auth.authorized<Order>(endpoint, { signal }));
  const pending = pendingReservation();
  const order = result.data;
  const cancelled = order?.showtime.status === 'cancelled';
  const paid = order?.status === 'paid' && !cancelled;
  const expired = useDeadline(order?.holdExpiresAt ? Date.parse(order.holdExpiresAt) : undefined);
  const closed = useDeadline(paid ? Date.parse(order.showtime.startTime) + 30 * 60000 : undefined);
  const matchingPending = pending && auth.user && pending.owner === ownerOf(auth.user) && pending.hold.bookingCode === bookingCode ? pending : null;
  useEffect(() => {
    if (order && (order.status !== 'pending' || cancelled || expired) && matchingPending) {
      sessionStorage.removeItem(pendingKey);
      void auth.refresh();
    }
  }, [order?.bookingCode, order?.status, expired, cancelled]); // Only clear the hold when its server status is resolved.

  return <section className="container-xl section narrow">
    <Link className="text-link" to="/account/bookings">← My tickets</Link>
    {!order ? <>
      {result.error != null && <PageHeading title="Booking details" />}
      <Status error={result.error} retry={result.error != null ? result.retry : undefined} />
    </> : order.status === 'pending' && !cancelled ?
      <>
        <PageHeading title={expired ? 'Seat hold expired' : 'Booking awaiting payment'} detail={order.bookingCode} />
        {expired ? <Link className="button secondary" to="/movies">Browse movies</Link> : <>
          {order.holdExpiresAt && <p>Seats held until {screeningTime(order.holdExpiresAt)}</p>}
          {matchingPending && order.holdExpiresAt &&
            <Link className="button secondary" to={'/checkout/' + matchingPending.hold.bookingId} onClick={() => {
              const hold = { ...matchingPending.hold, holdExpiresAt: order.holdExpiresAt };
              sessionStorage.setItem(pendingKey, JSON.stringify({ ...matchingPending, hold, uncertain: false }));
            }}>Resume reservation</Link>}
        </>}
      </> : <>
        <PageHeading title={order.showtime.movie.title} pageTitle={'Booking ' + order.bookingCode} detail={venueName(order.showtime.room.cinema.name) + ' · ' + order.showtime.room.name + ' · ' + screeningTime(order.showtime.startTime)} />
        <div className="panel order-code">
          <div><small>Booking reference{paid && !closed ? ' for ticket pickup' : ''}</small><code>{order.bookingCode}</code></div>
          <span className="pill">{paid ? 'Paid' : cancelled ? 'Screening cancelled' : 'Booking cancelled'}</span>
        </div>
        {paid && <div className="tickets-grid">
          {order.tickets.map(ticket => <article className="ticket-card" key={ticket.ticketCode}>
            <div className="ticket-top"><Ticket size={20} /><strong>Seat {ticket.seat.seatRow}{ticket.seat.seatNumber}</strong><span>{catalogLabel(ticket.ticketType.name)}</span></div>
            <div className="ticket-info"><strong>{order.showtime.movie.title}</strong><span>{venueName(order.showtime.room.cinema.name)} · {order.showtime.room.name}</span><span>{screeningTime(order.showtime.startTime)}</span></div>
            {ticket.checkedInAt ? <div className="state"><strong>Used</strong><p>{screeningTime(ticket.checkedInAt)}</p></div> :
              closed ? <div className="state">Check-in closed</div> : <TicketQR code={ticket.ticketCode} />}
          </article>)}
        </div>}
        <div className="panel stack">
          <h2>Receipt</h2>
          {order.tickets.map(ticket => <div className="line" key={ticket.ticketCode}><span>Seat {ticket.seat.seatRow}{ticket.seat.seatNumber} · {catalogLabel(ticket.ticketType.name)}</span><strong>{money(ticket.price)}</strong></div>)}
          {order.bookingProducts.map(item => <div className="line" key={catalogLabel(item.product.name)}><span>{catalogLabel(item.product.name)} × {item.quantity}</span><strong>{money(item.quantity * item.unitPrice)}</strong></div>)}
          {order.voucher && <div className="line"><span>Code {order.voucher.code}</span><span>−{money(order.discountAmount)}</span></div>}
          {order.pointsUsed > 0 && <div className="line"><span>{order.pointsUsed} points redeemed</span><span>−{money(order.pointsUsed * 1000)}</span></div>}
          <div className="line total"><span>Total</span><strong>{money(order.totalAmount)}</strong></div>
          {paid && order.pointsEarned > 0 && <p>+{order.pointsEarned} points earned</p>}
          {order.payments.map((payment, index) => <p key={index}>{paymentNames[payment.method]} · {money(payment.amount)}{payment.refundedAt ? ' · Refunded ' + screeningTime(payment.refundedAt) : payment.paidAt ? ' · ' + screeningTime(payment.paidAt) : ''}</p>)}
        </div>
      </>}
  </section>;
}

function PrintPreview({ result, print }: { result: Pickup; print: () => void }) {
  return <div className="print-preview">
    <div className="actions no-print"><span role="status">{result.tickets.length} tickets ready to print</span><button className="button primary" onClick={print}><Printer size={18} /> Print tickets</button></div>
    <div className="tickets-grid">
      {result.tickets.map(ticket => <article className="ticket-card print-ticket" key={ticket.ticketCode}>
        <div className="ticket-top"><Ticket size={20} /><strong>Afterglow Cinema</strong><span>{result.ageRating}</span></div>
        <div className="ticket-info"><strong>{result.title}</strong><span>{venueName(result.cinemaName)} · {result.roomName}</span><span>{screeningTime(result.startTime)}</span>
          <strong>Seat {ticket.seatRow}{ticket.seatNumber} · {catalogLabel(ticket.ticketType)}</strong><span>{money(ticket.price)} · Booking {result.bookingCode}</span></div>
        <TicketQR code={ticket.ticketCode} />
      </article>)}
    </div>
  </div>;
}

function pickupProblem(failure: unknown) {
  return failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)
    ? 'Pickup is unconfirmed. Check with staff before trying again.'
    : errorText(failure);
}

export function PrintTickets({ kiosk = false }: { kiosk?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const state = kiosk ? null : location.state as { bookingCode?: string; unconfirmed?: boolean } | null;
  const [kioskCode, setKioskCode] = useState('');
  const [ticketCode, setTicketCode] = useState('');
  const [mode, setMode] = useState<'pickup' | 'reprint'>('pickup');
  const [verified, setVerified] = useState(false);
  const [localResult, setLocalResult] = useState<Pickup>();
  const [problem, setProblem] = useState('');
  const [localBusy, setLocalBusy] = useState(false);
  const [idle, setIdle] = useState(false);
  const [printing, setPrinting] = useState(false);
  const currentRequest = useRef<AbortController | null>(null);
  const counterSubmitting = useRef(false);
  const deadline = useRef(Date.now() + 90_000);
  const input = useRef<HTMLInputElement>(null);
  const counter = !kiosk && mode === 'pickup';
  const bookingCode = kiosk ? kioskCode : auth.counterPickup?.bookingCode ?? state?.bookingCode ?? '';
  const result = counter ? auth.counterPickup?.result : localResult;
  const busy = counter ? Boolean(auth.counterPickup?.busy) : localBusy;

  useEffect(() => {
    if (!state?.bookingCode) return;
    const draft = { bookingCode: state.bookingCode, unconfirmed: state.unconfirmed };
    auth.setCounterPickup(current => current ?? draft);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [state, auth.setCounterPickup, location.pathname, location.search, navigate]);

  function touch() {
    deadline.current = Date.now() + 90_000;
    setIdle(false);
  }
  function reset() {
    currentRequest.current?.abort();
    currentRequest.current = null;
    if (counter) auth.setCounterPickup(null);
    else if (kiosk) setKioskCode('');
    else {
      setTicketCode('');
      setVerified(false);
    }
    setLocalResult(undefined);
    setProblem('');
    setLocalBusy(false);
    touch();
    input.current?.focus();
  }

  useEffect(() => {
    if (!kiosk || printing) return;
    const interval = window.setInterval(() => {
      const remaining = deadline.current - Date.now();
      if (remaining <= 0) reset();
      else if (remaining <= 15_000) setIdle(true);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [kiosk, printing]);
  useEffect(() => () => currentRequest.current?.abort(), []);

  function print() {
    touch();
    setPrinting(true);
    try { window.print(); }
    finally { setPrinting(false); touch(); }
  }

  async function submitCounterPickup() {
    const draft = auth.counterPickup;
    if (counterSubmitting.current || !draft || draft.busy || draft.result || !draft.bookingCode.trim()) return;
    const pendingPickup = { ...draft, busy: true };
    counterSubmitting.current = true;
    auth.setCounterPickup(pendingPickup);
    setProblem('');
    try {
      const response = await auth.authorized<Pickup>('/counter/pickup', {
        body: { bookingCode: draft.bookingCode.trim().toUpperCase() },
      });
      auth.setCounterPickup(current => current === pendingPickup
        ? { bookingCode: response.bookingCode, result: response } : current);
      const pending = pendingReservation();
      if (pending?.hold.bookingCode === response.bookingCode) sessionStorage.removeItem(pendingKey);
    } catch (failure) {
      auth.setCounterPickup(current => current === pendingPickup ? draft : current);
      setProblem(pickupProblem(failure));
    } finally {
      counterSubmitting.current = false;
    }
  }

  function switchMode(next: 'pickup' | 'reprint') {
    if (mode === next) return;
    setTicketCode('');
    setVerified(false);
    setLocalResult(undefined);
    setProblem('');
    setMode(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (counter) {
      await submitCounterPickup();
      return;
    }
    if (currentRequest.current || (mode === 'reprint' && !verified)) return;
    const code = bookingCode.trim().toUpperCase();
    const replacement = ticketCode.trim().toUpperCase();
    const controller = new AbortController();
    currentRequest.current = controller;
    setLocalResult(undefined);
    setProblem('');
    setLocalBusy(true);
    touch();
    try {
      const response = kiosk
        ? await request<Pickup>('/kiosk/pickup', { body: { bookingCode: code }, signal: controller.signal })
        : await auth.authorized<Pickup>('/tickets/' + encodeURIComponent(replacement) + '/reprint', { body: {}, signal: controller.signal });
      if (controller.signal.aborted) return;
      setLocalResult(response);
      const pending = pendingReservation();
      if (!kiosk && pending?.hold.bookingCode === response.bookingCode) sessionStorage.removeItem(pendingKey);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setProblem(pickupProblem(failure));
      }
    } finally {
      if (currentRequest.current === controller) {
        currentRequest.current = null;
        setLocalBusy(false);
      }
    }
  }

  return <section className={kiosk ? 'container-xl section narrow kiosk' : 'container-xl section narrow'} onKeyDown={kiosk && !idle ? touch : undefined}>
    <div className="no-print">
      {kiosk && <Brand to="/kiosk" />}
      <PageHeading title={kiosk ? 'Ticket kiosk' : 'Ticket printing'} detail={kiosk ? 'Enter the booking reference from your paid order.' : undefined} />
      {!kiosk && <div className="segmented print-modes" role="group" aria-label="Ticket printing actions">
        <button disabled={busy} aria-pressed={mode === 'pickup'} onClick={() => switchMode('pickup')}>Pick up tickets</button>
        <button disabled={busy} aria-pressed={mode === 'reprint'} onClick={() => switchMode('reprint')}>Reprint ticket</button>
      </div>}
      {counter && auth.counterPickup?.unconfirmed && <div className="state"><p>Payment is unconfirmed. Successful pickup marks the tickets as printed.</p></div>}
      <form className="panel form" onSubmit={submit}>
        {mode === 'pickup' ? <label>Booking reference<input ref={input} name="bookingCode" autoComplete="off" required maxLength={16} value={bookingCode} readOnly={busy || Boolean(result)} onChange={event => {
          const value = event.target.value;
          if (kiosk) { setKioskCode(value); touch(); }
          else auth.setCounterPickup(value ? { bookingCode: value } : null);
        }} /></label> :
          <>
            <label>Ticket code<input ref={input} name="ticketCode" autoComplete="off" required maxLength={20} value={ticketCode} onChange={event => setTicketCode(event.target.value)} /></label>
            <label className="radio"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} /> I verified the ticket holder in person</label>
          </>}
        {problem && <p className="error" role="alert">{problem}</p>}
        <button className="button primary" disabled={busy || Boolean(result) || (mode === 'reprint' && !verified)}>
          {busy ? 'Working…' : mode === 'pickup' ? 'Get printable tickets' : 'Confirm reprint'}
        </button>
      </form>
      {idle && <div className="state" role="status"><p>The kiosk will reset in 15 seconds.</p><button className="button secondary" onClick={touch}>Continue</button></div>}
    </div>
    {result && <PrintPreview result={result} print={print} />}
    {(result || busy || problem || (mode === 'pickup' ? bookingCode : ticketCode)) &&
      <button className="button secondary no-print" disabled={counter && busy} onClick={reset}>{kiosk ? 'Finish' : counter ? 'Start another pickup' : 'Start another reprint'}</button>}
  </section>;
}

const refusalTitles: Record<string, string> = {
  WRONG_CINEMA: 'Ticket belongs to another cinema', TICKET_NOT_FOUND: 'Ticket not found', ALREADY_CHECKED_IN: 'Ticket already used',
  TOO_EARLY: 'Too early for check-in', TOO_LATE: 'Check-in has closed', NOT_PAID: 'Booking is unpaid',
  EMPLOYEE_INACTIVE: 'Employee account inactive',
};

export function CheckIn() {
  const auth = useAuth();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Admission>();
  const [failure, setFailure] = useState<{ title: string; message: string }>();
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cycle, setCycle] = useState(0);
  const locked = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const perform = useRef<(value: string) => void>(() => undefined);

  async function admit(value: string) {
    const ticketCode = value.trim().toUpperCase();
    if (!ticketCode || locked.current) return;
    locked.current = true;
    setCamera(false);
    setBusy(true);
    setCode(ticketCode);
    try {
      setResult(await auth.authorized<Admission>('/check-in', { body: { ticketCode } }));
    } catch (error) {
      const uncertain = error instanceof ApiError && (error.status === 0 || error.status >= 500);
      const title = error instanceof ApiError ? refusalTitles[error.identifier] : undefined;
      setFailure({ title: uncertain ? 'Check-in unconfirmed' : title ?? 'Check-in failed', message: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { perform.current = value => void admit(value); });
  useEffect(() => {
    if (!camera || !video.current) return;
    const element = video.current;
    let stopped = false;
    let controls: { stop: () => void } | undefined;
    void import('@zxing/browser').then(async ({ BrowserQRCodeReader }) => {
      if (stopped) return;
      const reader = new BrowserQRCodeReader();
      controls = await reader.decodeFromVideoDevice(undefined, element, (decoded, _error, scanner) => {
        if (!decoded || stopped) return;
        const value = decoded.getText().trim();
        if (!/^[A-Za-z0-9]{10}$/.test(value)) return;
        scanner.stop();
        perform.current(value);
      });
      if (stopped) controls.stop();
    }).catch(() => {
      if (stopped) return;
      setCameraError('Camera unavailable. Type the ticket code or use a scanner.');
      setCamera(false);
    });
    return () => { stopped = true; controls?.stop(); };
  }, [camera, cycle]);

  function next() {
    setResult(undefined);
    setFailure(undefined);
    setCode('');
    setCycle(value => value + 1);
    locked.current = false;
    requestAnimationFrame(() => field.current?.focus());
  }

  return <section className="container-xl section narrow">
    <PageHeading title="Check in" detail="Scan the QR code or enter the ticket code." />
    <form className="panel form" onSubmit={event => { event.preventDefault(); void admit(code); }}>
      <label>Ticket code<input ref={field} autoFocus required maxLength={20} autoComplete="off" value={code} disabled={locked.current} onChange={event => setCode(event.target.value)} /></label>
      <div className="actions">
        <button className="button primary" disabled={locked.current}>{busy ? 'Checking…' : 'Check ticket'} <QrCode size={19} /></button>
        <button type="button" className="button secondary" disabled={locked.current} onClick={() => { setCameraError(''); setCamera(value => !value); }}><Camera size={19} /> {camera ? 'Turn camera off' : 'Open camera'}</button>
      </div>
      {camera && <video className="scan-video" ref={video} muted playsInline />}
      {cameraError && <p className="error" role="alert">{cameraError}</p>}
    </form>
    {result && <div className="panel scan-success stack" role="status">
      <h2><CheckCircle2 /> Ticket accepted</h2><strong>{result.title}</strong>
      <p><MapPin size={16} /> {result.roomName} · Seat {result.seatLabel} · {screeningTime(result.startTime)}</p>
      <p>{catalogLabel(result.ticketType)}</p>
      {/hssv|sinh viên|trẻ em/i.test(result.ticketType) && <p>Check the guest’s eligibility for this ticket type.</p>}
    </div>}
    {failure && <div className="panel scan-failure stack" role="alert"><h2><XCircle /> {failure.title}</h2><p>{failure.message}</p></div>}
    {(result || failure) && <button className="button primary" onClick={next}>Scan next ticket</button>}
  </section>;
}
