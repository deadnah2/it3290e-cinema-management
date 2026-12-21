import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Delete, Expand, Minimize, QrCode, ScanLine, Ticket, X } from 'lucide-react';
import { Brand } from '../ui';
import { Scanner } from './Scanner';
import { cleanCode, lengths, remainingIdle } from './rules';

const rows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const idleMs = 90_000;

type Props = {
  value: string;
  change: (value: string) => void;
  busy: boolean;
  problem: string;
  reset: () => void;
  submit: () => void;
  children?: ReactNode;
};

function Fullscreen() {
  const [full, setFull] = useState(!!document.fullscreenElement);
  const [error, setError] = useState(false);
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (!document.fullscreenEnabled) return null;
  async function toggle() {
    setError(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setError(true);
    }
  }
  return (
    <button className="button secondary" onClick={toggle}>
      {full ? <Minimize size={19} /> : <Expand size={19} />}
      {error ? 'Thử lại' : full ? 'Thu nhỏ' : 'Toàn màn hình'}
    </button>
  );
}

export function Kiosk({ value, change, busy, problem, reset, submit, children }: Props) {
  const [scan, setScan] = useState(false);
  const [count, setCount] = useState<number>();
  const deadline = useRef(Date.now() + idleMs);
  const printing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const warning = useRef<HTMLDialogElement>(null);
  const hasSession = Boolean(scan || value || problem || children);
  function touch() {
    deadline.current = Date.now() + idleMs;
    setCount(undefined);
  }
  function finish() {
    setScan(false);
    reset();
    touch();
    requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    if (!hasSession || busy) return;
    touch();
    function tick() {
      if (printing.current) return;
      const left = remainingIdle(deadline.current, Date.now());
      if (!left) finish();
      else if (left <= 15) setCount(left);
    }
    const before = () => {
      printing.current = true;
    };
    const after = () => {
      printing.current = false;
      touch();
    };
    const interval = window.setInterval(tick, 1000);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [hasSession, busy]);
  useEffect(() => {
    if (count !== undefined) warning.current?.showModal();
    else warning.current?.close();
  }, [count !== undefined]);
  function edit(next: string) {
    touch();
    change(cleanCode(next));
  }
  return (
    <main
      className="terminal"
      onPointerDown={count === undefined ? touch : undefined}
      onKeyDown={count === undefined ? touch : undefined}
    >
      <header className="terminal-header no-print">
        <Brand to="/kiosk" />
        <Fullscreen />
      </header>
      {children || (
        <div className="terminal-body">
          <div className="terminal-intro">
            <div className="place">
              <Ticket size={20} /> Máy lấy vé tự động
            </div>
            <h1>
              Lấy vé <em>tại rạp</em>
            </h1>
            <p>
              Mở <strong>Vé của tôi</strong> trên điện thoại. Nhập mã đặt vé hoặc quét mã QR lấy vé của đơn đã thanh
              toán.
            </p>
            {scan ? (
              <Scanner
                kind="booking"
                onRead={(v) => {
                  edit(v);
                  setScan(false);
                  input.current?.focus();
                }}
                onClose={() => setScan(false)}
              />
            ) : (
              <button
                type="button"
                className="button secondary terminal-scan"
                disabled={busy}
                onClick={() => setScan(true)}
              >
                <ScanLine size={24} />
                Quét mã QR lấy vé
              </button>
            )}
          </div>
          <form
            className="terminal-pad"
            onSubmit={(event) => {
              event.preventDefault();
              setScan(false);
              submit();
            }}
          >
            <label htmlFor="booking-ref">
              Mã đặt vé{' '}
              <small>
                {value.length} / {lengths.booking}
              </small>
            </label>
            <div className="terminal-input">
              <input
                autoFocus
                ref={input}
                id="booking-ref"
                name="bookingCode"
                className="desk-code"
                autoComplete="off"
                inputMode="none"
                spellCheck={false}
                readOnly={busy}
                placeholder="8 ký tự"
                value={value}
                onChange={(e) => edit(e.target.value)}
                aria-describedby="terminal-msg"
              />
              {value ? (
                <button
                  type="button"
                  disabled={busy}
                  aria-label="Xóa mã"
                  onClick={() => {
                    edit('');
                    input.current?.focus();
                  }}
                >
                  <X />
                </button>
              ) : (
                <QrCode size={22} />
              )}
            </div>
            <div id="terminal-msg" role={problem ? 'alert' : 'status'} className={problem ? 'error' : ''}>
              {problem || 'Chỉ lấy vé lần đầu. Nếu cần in lại, vui lòng đến quầy.'}
            </div>
            <fieldset disabled={busy} className="terminal-keys" aria-label="Bàn phím nhập mã">
              {rows.map((row, i) => (
                <div key={row}>
                  {[...row].map((key) => (
                    <button
                      type="button"
                      key={key}
                      onClick={() => {
                        edit(value + key);
                        input.current?.focus();
                      }}
                      disabled={value.length >= lengths.booking}
                    >
                      {key}
                    </button>
                  ))}
                  {i === rows.length - 1 && (
                    <button
                      type="button"
                      aria-label="Xóa ký tự cuối"
                      disabled={!value}
                      onClick={() => {
                        edit(value.slice(0, -1));
                        input.current?.focus();
                      }}
                    >
                      <Delete />
                    </button>
                  )}
                </div>
              ))}
            </fieldset>
            <button className="button primary" disabled={busy || !value}>
              {busy ? 'Đang lấy vé…' : 'Lấy vé'} <ArrowRight size={21} />
            </button>
          </form>
        </div>
      )}
      <dialog className="terminal-warning no-print" ref={warning} onCancel={touch} aria-label="Sắp kết thúc phiên">
        <h2>Bạn còn ở đây không?</h2>
        <p>Máy sẽ xóa thông tin trên màn hình sau {count} giây.</p>
        <div className="actions">
          <button className="button primary" onClick={touch}>
            Tiếp tục
          </button>
          <button className="button secondary" onClick={finish}>
            Kết thúc
          </button>
        </div>
      </dialog>
    </main>
  );
}
