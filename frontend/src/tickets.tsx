import { useLanguage } from './customer/locale';
import { bookingState, checkInWindow, closesAt, dateInVietnam, orderState, ticketState } from './customer/rules';
import { useDeadline } from './customer/time';
import { useEffect } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MapPin, QrCode, Ticket } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { type BookingRow, type Order } from './api';
import { ownerOf, pendingKey, useAuth } from './auth';
import { pendingReservation } from './booking';
import { clock, venueName, screeningTime } from './format';
import { PageHeading, Poster, Status, useLoad } from './ui';

function TicketQR({ code }: { code: string }) {
  const { t } = useLanguage();
  return (
    <div className="qr">
      <QRCodeSVG value={code} size={144} marginSize={3} level="M" title={t('Admission code ', 'Mã vào cửa ') + code} />
      <code>{code}</code>
    </div>
  );
}

function entryTimes(start: string) {
  const open = new Date(Date.parse(start) - checkInWindow).toISOString();
  const close = new Date(closesAt(start)).toISOString();
  const format = dateInVietnam(open) === dateInVietnam(close) ? clock : screeningTime;
  return format(open) + ' – ' + format(close);
}

function useTicketLabels() {
  const { t } = useLanguage();
  return {
    upcoming: t('Upcoming', 'Sắp chiếu'),
    used: t('Used', 'Đã sử dụng'),
    expired: t('Expired', 'Hết hạn'),
    cancelled: t('Cancelled', 'Đã hủy'),
  };
}

export function MyBookings() {
  const auth = useAuth();
  const { t, money } = useLanguage();
  const labels = useTicketLabels();
  const list = useLoad('my-bookings', (signal) => auth.authorized<BookingRow[]>('/me/bookings', { signal }), {
    refreshOnFocus: true,
  });
  const rows = list.data ?? [];
  const [params, setParams] = useSearchParams();
  const filters = { all: t('All', 'Tất cả'), ...labels };
  const selected = params.get('status') ?? 'all';
  const filter = Object.hasOwn(filters, selected) ? selected : 'all';
  const next = rows
    .map((row) => closesAt(row.startTime) + 1)
    .filter((d) => d > Date.now())
    .sort((a, b) => a - b)[0];
  const now = useDeadline(next);
  const items = rows.filter((row) => !Object.hasOwn(labels, filter) || bookingState(row, now) === filter);
  return (
    <section className="container-xl section ticket-list">
      <PageHeading title={t('My tickets', 'Vé của tôi')} />
      <div className="ticket-tabs" role="group" aria-label={t('Filter tickets', 'Lọc vé')}>
        {Object.entries(filters).map(([key, name]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => setParams(key === 'all' ? {} : { status: key })}
          >
            {name}
            <span>{key === 'all' ? rows.length : rows.filter((row) => bookingState(row, now) === key).length}</span>
          </button>
        ))}
      </div>
      {list.error != null ? (
        <Status error={list.error} retry={list.retry} />
      ) : !list.data ? (
        <Status />
      ) : items.length ? (
        <div className="stack">
          {items.map((order) => {
            const status = bookingState(order, now);
            return (
              <Link
                className="panel order-row"
                key={order.bookingCode}
                to={'/account/bookings/' + encodeURIComponent(order.bookingCode)}
                state={{ filter }}
              >
                <Poster title={order.title} src={order.posterUrl} decorative />
                <div>
                  <h2>{order.title}</h2>
                  <p>
                    {venueName(order.cinemaName)} · {order.roomName}
                  </p>
                  <p>
                    {screeningTime(order.startTime)} · {order.ticketCount}{' '}
                    {t(order.ticketCount === 1 ? 'ticket' : 'tickets', 'vé')}
                  </p>
                  <code>{order.bookingCode}</code>
                </div>
                <div>
                  <span className={'pill ' + status}>{labels[status]}</span>
                  <strong>{money(order.totalAmount)}</strong>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="state">
          <p>{t('No tickets in this list.', 'Chưa có vé trong mục này.')}</p>
          <Link className="button primary" to="/movies">
            {t('Browse movies', 'Chọn phim')}
          </Link>
        </div>
      )}
    </section>
  );
}

export function BookingDetail() {
  const { bookingCode } = useParams();
  const { state } = useLocation();
  const auth = useAuth();
  const { t, label, money, payment } = useLanguage();
  const labels = useTicketLabels();
  const endpoint = '/me/bookings/' + encodeURIComponent(bookingCode ?? '');
  const result = useLoad(endpoint, (signal) => auth.authorized<Order>(endpoint, { signal }), { refreshOnFocus: true });
  const order = result.data;
  const pending = pendingReservation();
  const matching =
    pending && auth.user && pending.owner === ownerOf(auth.user) && pending.hold.bookingCode === bookingCode
      ? pending
      : null;
  const expiry = order?.holdExpiresAt ?? matching?.hold.holdExpiresAt;
  const now = useDeadline(
    order?.status === 'paid' ? closesAt(order.showtime.startTime) + 1 : expiry ? Date.parse(expiry) : undefined,
  );
  const status = order && orderState(order, now, expiry);
  useEffect(() => {
    if (status && status !== 'pending' && matching) {
      sessionStorage.removeItem(pendingKey);
      void auth.refresh();
    }
  }, [order?.bookingCode, status]);
  const back =
    '/account/bookings' + (state?.filter && Object.hasOwn(labels, state.filter) ? '?status=' + state.filter : '');
  const arrived = state?.paid === bookingCode;
  return (
    <section className="container-xl section narrow ticket-detail">
      <Link className="text-link" to={back}>
        ← {t('My tickets', 'Vé của tôi')}
      </Link>
      {!order ? (
        <Status error={result.error} retry={result.error != null ? result.retry : undefined} />
      ) : status === 'pending' || status === 'expired' ? (
        <>
          <PageHeading
            title={
              status === 'expired'
                ? t('Your seat hold expired', 'Đã hết hạn giữ ghế')
                : t('Booking awaiting payment', 'Đơn đang chờ thanh toán')
            }
            detail={order.bookingCode}
          />
          <div className="panel stack">
            <strong>
              {order.showtime.movie.title} · {screeningTime(order.showtime.startTime)}
            </strong>
            {status === 'expired' ? (
              <>
                <p>
                  {t(
                    'The payment window has closed. Choose seats again to make a new reservation.',
                    'Đã hết thời gian thanh toán. Bạn có thể chọn lại ghế để tạo đơn mới.',
                  )}
                </p>
                <Link className="button primary" to={matching?.back ?? '/movies'}>
                  {t('Choose seats again', 'Chọn lại ghế')}
                </Link>
              </>
            ) : matching && Date.parse(matching.hold.holdExpiresAt) > now ? (
              <Link
                className="button primary"
                to={'/checkout/' + matching.hold.bookingId}
                onClick={() => sessionStorage.setItem(pendingKey, JSON.stringify({ ...matching, uncertain: false }))}
              >
                {t('Resume reservation', 'Tiếp tục đặt vé')}
              </Link>
            ) : (
              <button className="button secondary" onClick={result.retry}>
                {t('Check status', 'Kiểm tra trạng thái')}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {status === 'paid' && arrived && (
            <div className="payment-success" role="status">
              <CheckCircle2 size={32} />
              <div>
                <strong>{t('Payment successful', 'Thanh toán thành công')}</strong>
                <p>{t('Your tickets are saved in My tickets.', 'Vé đã được lưu trong mục Vé của tôi.')}</p>
              </div>
              <strong>{money(order.totalAmount)}</strong>
            </div>
          )}
          <PageHeading
            title={order.showtime.movie.title}
            detail={
              venueName(order.showtime.room.cinema.name) +
              ' · ' +
              order.showtime.room.name +
              ' · ' +
              screeningTime(order.showtime.startTime)
            }
          />
          <div className="panel order-code">
            <div>
              <small>
                {status === 'paid' ? t('Booking reference for pickup', 'Mã đặt vé') : t('Booking reference', 'Mã đơn')}
              </small>
              <code>{order.bookingCode}</code>
            </div>
            <span className={'pill ' + (status === 'paid' ? 'upcoming' : 'cancelled')}>
              {status === 'paid' ? t('Paid', 'Đã thanh toán') : t('Screening cancelled', 'Suất chiếu đã bị hủy')}
            </span>
          </div>
          {status === 'paid' && (
            <>
              {order.tickets.some(
                (ticket) => ticketState(order.showtime.startTime, !!ticket.checkedInAt, now) === 'upcoming',
              ) && (
                <details className="pickup-qr">
                  <summary>
                    <QrCode size={19} />
                    {t('Pickup QR for the kiosk or counter', 'Mã QR lấy vé tại máy hoặc quầy')}
                  </summary>
                  <QRCodeSVG
                    value={order.bookingCode}
                    size={168}
                    marginSize={4}
                    title={t('Booking reference', 'Mã đặt vé')}
                  />
                  <p>
                    {t(
                      'Use the individual ticket codes below to enter the auditorium.',
                      'Khi vào phòng chiếu, dùng mã riêng trên từng vé bên dưới.',
                    )}
                  </p>
                </details>
              )}
              <p className="window-note">
                <MapPin size={15} />
                <span>
                  {order.showtime.room.cinema.address}
                  <br />
                  {t('Check-in', 'Soát vé')} {entryTimes(order.showtime.startTime)}
                </span>
              </p>
              <div className="tickets-grid">
                {order.tickets.map((ticket) => {
                  const state = ticketState(order.showtime.startTime, !!ticket.checkedInAt, now);
                  return (
                    <article className="ticket-card" key={ticket.ticketCode}>
                      <div className="ticket-top">
                        <Ticket size={20} />
                        <strong>
                          {t('Seat', 'Ghế')} {ticket.seat.seatRow}
                          {ticket.seat.seatNumber}
                        </strong>
                        <span>{label(ticket.ticketType.name)}</span>
                      </div>
                      <div className="ticket-info">
                        <strong>{order.showtime.movie.title}</strong>
                        <span>
                          {venueName(order.showtime.room.cinema.name)} · {order.showtime.room.name}
                        </span>
                        <span>{screeningTime(order.showtime.startTime)}</span>
                      </div>
                      {state === 'upcoming' ? (
                        <TicketQR code={ticket.ticketCode} />
                      ) : (
                        <div className="state">
                          <strong>{labels[state]}</strong>
                          <p>
                            {ticket.checkedInAt
                              ? screeningTime(ticket.checkedInAt)
                              : t('Check-in has closed.', 'Đã kết thúc giờ soát vé.')}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
          {(order.tickets.length > 0 || order.payments.length > 0) && (
            <div className="panel stack">
              <h2>{t('Receipt', 'Chi tiết thanh toán')}</h2>
              {order.tickets.map((ticket) => (
                <div className="line" key={ticket.ticketCode}>
                  <span>
                    {t('Seat', 'Ghế')} {ticket.seat.seatRow}
                    {ticket.seat.seatNumber} · {label(ticket.ticketType.name)}
                  </span>
                  <strong>{money(ticket.price)}</strong>
                </div>
              ))}
              {order.bookingProducts.map((item) => (
                <div className="line" key={item.product.name}>
                  <span>
                    {label(item.product.name)} × {item.quantity}
                  </span>
                  <strong>{money(item.quantity * item.unitPrice)}</strong>
                </div>
              ))}
              {order.voucher && (
                <div className="line">
                  <span>
                    {t('Code', 'Mã')} {order.voucher.code}
                  </span>
                  <span>−{money(order.discountAmount)}</span>
                </div>
              )}
              {order.pointsUsed > 0 && (
                <div className="line">
                  <span>
                    {order.pointsUsed} {t('points redeemed', 'điểm đã dùng')}
                  </span>
                  <span>−{money(order.pointsUsed * 1000)}</span>
                </div>
              )}
              <div className="line total">
                <span>{t('Total', 'Tổng cộng')}</span>
                <strong>{money(order.totalAmount)}</strong>
              </div>
              {status === 'paid' && order.pointsEarned > 0 && (
                <p>
                  +{order.pointsEarned} {t('points earned', 'điểm tích lũy')}
                </p>
              )}
              {order.payments.map((p, index) => (
                <p key={index}>
                  {payment(p.method)} · {money(p.amount)}
                  {p.refundedAt
                    ? t(' · Refunded ', ' · Đã hoàn ') + screeningTime(p.refundedAt)
                    : p.paidAt
                      ? ' · ' + screeningTime(p.paidAt)
                      : ''}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
