import { useRef, useState } from 'react';
import { Armchair, ArrowRight, Camera, CircleCheck, CircleX, Clock3, MapPin, ScanLine, Ticket } from 'lucide-react';
import { ApiError, type Admission } from '../api';
import { useAuth } from '../auth';
import { screeningTime, venueName } from '../format';
import { useLanguage } from '../customer/locale';
import { Scanner } from './Scanner';
import { cleanCode, codeError } from './rules';

const refusals: Record<string, [string, string]> = {
  WRONG_CINEMA: ['Vé thuộc rạp khác', 'Đối chiếu tên rạp trên vé với khách.'],
  TICKET_NOT_FOUND: ['Không tìm thấy vé', 'Kiểm tra lại mã vé hoặc thử quét lại.'],
  ALREADY_CHECKED_IN: ['Vé đã sử dụng', 'Đã soát vé'],
  TOO_EARLY: ['Chưa đến giờ vào cửa', 'Mở cửa soát vé'],
  TOO_LATE: ['Đã hết giờ vào cửa', 'Đóng cửa soát vé'],
  NOT_PAID: ['Đơn chưa thanh toán hoặc đã bị hủy', 'Hướng dẫn khách đến quầy vé để kiểm tra đơn.'],
  EMPLOYEE_INACTIVE: ['Tài khoản đã bị khóa', 'Liên hệ quản lý rạp.'],
};
function refusal(error: unknown, problem: (error: unknown) => string) {
  if (error instanceof ApiError) {
    if (!error.status || error.status >= 500)
      return {
        title: 'Chưa xác nhận được vé',
        detail: 'Kiểm tra kết nối và đối chiếu trạng thái vé trước khi cho khách vào.',
      };
    const reason = refusals[error.identifier];
    if (reason) {
      const time = error.message.match(/\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}/)?.[0];
      return { title: reason[0], detail: time ? reason[1] + ' lúc ' + time + '.' : reason[1] };
    }
  }
  return { title: 'Không thể soát vé', detail: problem(error) };
}
export function CheckIn() {
  const auth = useAuth();
  const cinema = auth.user?.role !== 'customer' ? auth.user?.cinema : null;
  const { label, problem } = useLanguage();
  const field = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState('');
  const [camera, setCamera] = useState(false);
  const [result, setResult] = useState<Admission>();
  const [error, setError] = useState<ReturnType<typeof refusal>>();
  const finished = !!(result || error);

  async function admit(value: string) {
    if (locked.current) return;
    const ticketCode = cleanCode(value);
    const issue = codeError(ticketCode, 'ticket');
    if (issue) {
      setInvalid(issue);
      return;
    }
    locked.current = true;
    setBusy(true);
    setInvalid('');
    setCamera(false);
    setCode(ticketCode);
    try {
      setResult(await auth.authorized<Admission>('/check-in', { body: { ticketCode } }));
    } catch (e) {
      setError(refusal(e, problem));
    } finally {
      setBusy(false);
    }
  }
  function next(scan = false) {
    locked.current = false;
    setCode('');
    setError(undefined);
    setResult(undefined);
    setCamera(scan);
    if (!scan) requestAnimationFrame(() => field.current?.focus());
  }
  return (
    <section className="container-xl section desk-service">
      <p className="place">
        <MapPin size={16} />
        {cinema && venueName(cinema.name)}
      </p>
      <h1>Soát vé vào cửa</h1>
      <div className="desk-panes">
        <form
          className="panel form desk-form"
          onSubmit={(e) => {
            e.preventDefault();
            void admit(code);
          }}
        >
          <h2>
            <ScanLine />
            Kiểm tra vé
          </h2>
          <label>
            Mã vé
            <input
              ref={field}
              name="ticketCode"
              className="desk-code"
              autoFocus
              required
              autoComplete="off"
              spellCheck={false}
              value={code}
              disabled={busy || finished}
              onChange={(e) => {
                setCode(cleanCode(e.target.value));
                setInvalid('');
              }}
              placeholder="10 ký tự trên vé"
            />
          </label>
          {invalid && (
            <p role="alert" className="error">
              {invalid}
            </p>
          )}
          <button className="button primary" disabled={busy || finished || !code}>
            {busy ? 'Đang kiểm tra…' : 'Soát vé'}
            <ArrowRight size={18} />
          </button>
          {camera ? (
            <Scanner kind="ticket" onRead={admit} onClose={() => setCamera(false)} />
          ) : (
            !finished && (
              <button className="button secondary" type="button" disabled={busy} onClick={() => setCamera(true)}>
                <Camera size={18} />
                Quét QR bằng camera
              </button>
            )
          )}
          <p className="desk-note">
            <Clock3 size={16} />
            Có thể soát vé từ 30 phút trước đến 30 phút sau giờ chiếu.
          </p>
        </form>
        <div
          className={'panel desk-result ' + (error ? 'denied' : result ? 'accepted' : '')}
          role={error ? 'alert' : 'status'}
        >
          {result ? (
            <>
              <CircleCheck size={52} />
              <h2>Vé hợp lệ</h2>
              <h3>{result.title}</h3>
              <div className="gate-seat">
                <strong>{result.roomName}</strong>
                <strong>
                  <Armchair size={22} /> Ghế {result.seatLabel}
                </strong>
              </div>
              <p>
                {screeningTime(result.startTime)} · {label(result.ticketType)}
              </p>
              {/hssv|sinh viên|trẻ em/i.test(result.ticketType) && (
                <strong className="eligibility">Đối chiếu thẻ học sinh, sinh viên hoặc độ tuổi của khách.</strong>
              )}
            </>
          ) : error ? (
            <>
              <CircleX size={52} />
              <h2>{error.title}</h2>
              <p>{error.detail}</p>
            </>
          ) : (
            <>
              <Ticket size={52} />
              <h2>{busy ? 'Đang kiểm tra vé…' : 'Chờ quét vé'}</h2>
              <p>Dùng máy quét, camera hoặc nhập mã trên từng vé của khách.</p>
            </>
          )}
          {finished && (
            <div className="desk-next">
              <button className="button primary" autoFocus onClick={() => next()}>
                Vé tiếp theo <ArrowRight size={18} />
              </button>
              <button className="button secondary" onClick={() => next(true)}>
                <Camera size={17} />
                Quét tiếp
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
