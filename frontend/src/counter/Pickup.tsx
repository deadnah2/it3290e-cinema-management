import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, CheckCircle2, MapPin, Printer, RotateCcw, Ticket } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, request, type Pickup } from '../api';
import { pendingKey, useAuth } from '../auth';
import { pendingReservation } from '../booking';
import { screeningTime, venueName } from '../format';
import { useLanguage } from '../customer/locale';
import { cleanCode, codeError, type CodeKind } from './rules';
import { Scanner } from './Scanner';
import { Kiosk } from './Kiosk';

function PrintPreview({ order, reset, kiosk }: { order: Pickup; reset: () => void; kiosk: boolean }) {
  const { label, money } = useLanguage();
  return (
    <section className="print-preview desk-preview">
      <div className="no-print desk-ready">
        <div>
          <p className="place">
            <CheckCircle2 size={18} />
            Đã nhận thông tin vé
          </p>
          <h1>{order.tickets.length} vé sẵn sàng in</h1>
        </div>
        <div className="actions">
          <button className="button primary" onClick={() => window.print()}>
            <Printer size={19} />
            In vé
          </button>
          <button className="button secondary" onClick={reset}>
            {kiosk ? 'Hoàn tất' : 'Đơn tiếp theo'}
            <ArrowRight size={17} />
          </button>
          {!kiosk && (
            <Link className="text-link" to="/staff/sales" onClick={reset}>
              Bán vé mới
            </Link>
          )}
        </div>
        <p>
          Chọn “In vé” để mở hộp thoại in. Nếu đã đóng hộp thoại, bạn có thể mở lại trên màn hình này trước khi kết
          thúc.
        </p>
      </div>
      <div className="tickets-grid">
        {order.tickets.map((ticket) => (
          <article className="ticket-card print-ticket" key={ticket.ticketCode}>
            <div className="ticket-top">
              <Ticket size={20} />
              <strong>Afterglow Cinema</strong>
              <span>{order.ageRating}</span>
            </div>
            <div className="ticket-info">
              <strong>{order.title}</strong>
              <span>
                {venueName(order.cinemaName)} · {order.roomName}
              </span>
              <span>{screeningTime(order.startTime)}</span>
              <strong>
                Ghế {ticket.seatRow}
                {ticket.seatNumber} · {label(ticket.ticketType)}
              </strong>
              <span>
                {money(ticket.price)} · Đơn {order.bookingCode}
              </span>
            </div>
            <div className="qr">
              <QRCodeSVG value={ticket.ticketCode} size={144} marginSize={4} title="Mã QR vào cửa" />
              <code>{ticket.ticketCode}</code>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function PrintTickets({ kiosk = false }: { kiosk?: boolean }) {
  const auth = useAuth();
  const cinema = auth.user?.role !== 'customer' ? auth.user?.cinema : null;
  const { problem: describe } = useLanguage();
  const [kind, setKind] = useState<CodeKind>('booking');
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(false);
  const [localResult, setLocalResult] = useState<Pickup>();
  const [problem, setProblem] = useState('');
  const [localBusy, setLocalBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const current = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const reprint = kind === 'ticket';
  const counter = !kiosk && !reprint;
  const draft = auth.counterPickup;
  const value = counter ? (draft?.bookingCode ?? '') : code;
  const result = counter ? draft?.result : localResult;
  const busy = counter ? !!draft?.busy : localBusy;

  // A sale may finish while the cashier switches tabs. Keep its pickup in the staff session.
  useEffect(
    () => () => {
      if (!counter) current.current?.abort();
    },
    [counter],
  );
  function change(value: string) {
    if (busy) return;
    const normalized = cleanCode(value);
    if (counter) auth.setCounterPickup(normalized ? { bookingCode: normalized } : null);
    else setCode(normalized);
    setProblem('');
    setVerified(false);
  }
  function reset() {
    if (busy) return;
    change('');
    setCamera(false);
    setLocalResult(undefined);
    requestAnimationFrame(() => field.current?.focus());
  }
  function switchMode(next: CodeKind) {
    if (kind === next || busy) return;
    setCode('');
    setCamera(false);
    setVerified(false);
    setLocalResult(undefined);
    setProblem('');
    setKind(next);
    requestAnimationFrame(() => field.current?.focus());
  }
  async function submit() {
    if (busy || result || current.current || (reprint && !verified)) return;
    const issue = codeError(value, kind);
    if (issue) {
      setProblem(issue);
      return;
    }
    const controller = new AbortController();
    current.current = controller;
    const pending = { ...draft, bookingCode: value, busy: true };
    if (counter) auth.setCounterPickup(pending);
    else setLocalBusy(true);
    setCamera(false);
    setProblem('');
    try {
      const response = kiosk
        ? await request<Pickup>('/kiosk/pickup', { body: { bookingCode: value }, signal: controller.signal })
        : reprint
          ? await auth.authorized<Pickup>('/tickets/' + encodeURIComponent(value) + '/reprint', {
              body: {},
              signal: controller.signal,
            })
          : await auth.authorized<Pickup>('/counter/pickup', { body: { bookingCode: value } });
      if (controller.signal.aborted) return;
      if (counter)
        auth.setCounterPickup((old) =>
          old === pending ? { bookingCode: response.bookingCode, result: response } : old,
        );
      else setLocalResult(response);
      if (!kiosk && pendingReservation()?.hold.bookingCode === response.bookingCode)
        sessionStorage.removeItem(pendingKey);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (counter) auth.setCounterPickup((old) => (old === pending ? draft : old));
      const status = error instanceof ApiError ? error.status : 0;
      setProblem(
        !status || status >= 500
          ? 'Chưa xác nhận được kết quả in. Vui lòng kiểm tra tại quầy trước khi thử lại.'
          : status === 404
            ? reprint
              ? 'Không tìm thấy vé. Kiểm tra lại mã vé.'
              : 'Không tìm thấy đơn. Kiểm tra lại mã đặt vé.'
            : status === 403
              ? 'Bạn không có quyền in vé này. Hãy kiểm tra rạp trên vé.'
              : describe(error),
      );
    } finally {
      current.current = null;
      if (!controller.signal.aborted) setLocalBusy(false);
    }
  }

  const preview = result && <PrintPreview order={result} reset={reset} kiosk={kiosk} />;
  if (kiosk)
    return (
      <Kiosk value={value} change={change} problem={problem} busy={busy} reset={reset} submit={submit}>
        {preview}
      </Kiosk>
    );
  if (preview) return preview;
  return (
    <section className="container-xl section desk-service">
      <p className="place">
        <MapPin size={16} />
        {cinema && venueName(cinema.name)}
      </p>
      <h1>In vé tại quầy</h1>
      <div className="desk-panes">
        <form
          className="panel form desk-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="segmented" role="group" aria-label="Hình thức in">
            <button type="button" aria-pressed={!reprint} disabled={busy} onClick={() => switchMode('booking')}>
              Lấy vé
            </button>
            <button type="button" aria-pressed={reprint} disabled={busy} onClick={() => switchMode('ticket')}>
              In lại vé
            </button>
          </div>
          {counter && draft?.unconfirmed && (
            <p role="alert" className="error">
              Chưa xác nhận được thanh toán. Nếu đơn đã thanh toán, việc lấy vé sẽ ghi nhận lần in đầu.
            </p>
          )}
          <label>
            {reprint ? 'Mã vé' : 'Mã đặt vé'}
            <input
              ref={field}
              autoFocus
              className="desk-code"
              name={reprint ? 'ticketCode' : 'bookingCode'}
              required
              autoComplete="off"
              spellCheck={false}
              placeholder={reprint ? '10 ký tự trên vé' : '8 ký tự của đơn'}
              value={value}
              readOnly={busy}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          {reprint && (
            <label className="radio">
              <input
                type="checkbox"
                required
                disabled={busy}
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
              />
              Tôi đã xác minh khách là chủ vé
            </label>
          )}
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          <button className="button primary" disabled={busy || !value || (reprint && !verified)}>
            <Printer size={18} />
            {busy ? 'Đang xử lý…' : reprint ? 'Xác nhận in lại' : 'Lấy vé để in'}
          </button>
          {camera ? (
            <Scanner
              kind={kind}
              onRead={(v) => {
                change(v);
                setCamera(false);
              }}
              onClose={() => setCamera(false)}
            />
          ) : (
            <button type="button" className="button secondary" disabled={busy} onClick={() => setCamera(true)}>
              <Camera size={18} />
              Quét mã QR
            </button>
          )}
          {value && (
            <button type="button" className="text-link" disabled={busy} onClick={reset}>
              <RotateCcw size={15} />
              Xóa mã
            </button>
          )}
        </form>
        <div className="desk-instructions">
          <Ticket size={34} />
          <h2>{reprint ? 'In lại từng vé' : 'Nhận vé theo đơn'}</h2>
          <p>
            {reprint
              ? 'Đối chiếu thông tin khách trước khi in lại. Mã trên vé in lại giữ nguyên và chỉ dùng để vào cửa một lần.'
              : 'Mở mục Vé của tôi trên điện thoại của khách. Dùng mã đặt vé để lấy tất cả vé chưa in của đơn đã thanh toán.'}
          </p>
          <small>
            {reprint ? 'Vé đã qua cửa soát vé không thể in lại.' : 'Nếu khách mất vé đã in, chọn “In lại vé”.'}
          </small>
        </div>
      </div>
    </section>
  );
}
