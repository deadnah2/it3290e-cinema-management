import { useLanguage } from './customer/locale';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Film, RotateCcw, Ticket } from 'lucide-react';


type Result<T> = { data?: T; error?: unknown; key: string };

export function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>, { refreshOnFocus = false } = {}) {
  const [result, setResult] = useState<Result<T>>();
  const [attempt, setAttempt] = useState(0);
  const requestKey = key + '|' + attempt;
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function fetchData() {
      if (pending) return;
      pending = true;
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setResult({ data, key: requestKey });
      } catch (error) {
        if (controller.signal.aborted) return;
        // Keep an already loaded ticket available if the phone loses connectivity.
        setResult((previous) =>
          previous?.key === requestKey && previous.data !== undefined ? previous : { error, key: requestKey },
        );
      } finally {
        pending = false;
      }
    }
    function onFocus() {
      if (!document.hidden) void fetchData();
    }
    void fetchData();
    if (refreshOnFocus) {
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onFocus);
    }
    return () => {
      controller.abort();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
    // The key represents every input to the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, refreshOnFocus]);
  return { ...(result?.key === requestKey ? result : {}), retry: () => setAttempt((value) => value + 1) };
}

export function Status({ error, retry, children }: { error?: unknown; retry?: () => void; children?: ReactNode }) {
  const { t, problem } = useLanguage();
  return (
    <div className={error ? 'state state-error' : 'state'} role={error ? 'alert' : 'status'}>
      <p>{error ? problem(error) : (children ?? t('Loading…', 'Đang tải…'))}</p>
      {retry && (
        <button type="button" className="button secondary" onClick={retry}>
          <RotateCcw size={15} aria-hidden="true" /> {t('Try again', 'Thử lại')}
        </button>
      )}
    </div>
  );
}

export function Brand({ to = '/movies' }: { to?: string }) {
  return <Link className="brand" to={to} aria-label="Afterglow Cinema"><Ticket aria-hidden size={25} /><span>AFTER<span className="brand-x">GLOW</span></span></Link>;
}

export function Poster({ title, src, decorative = false, eager = false }: { title: string; src: string | null; decorative?: boolean; eager?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const variant = Array.from(title).reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % 5;
  if (src && src !== failed) return <img className="poster" src={src} alt={decorative ? '' : title} onError={() => setFailed(src)} loading={eager ? 'eager' : 'lazy'} />;
  return <div className={'poster poster-fallback poster-' + variant} aria-hidden="true"><Film size={24} /><span>{title}</span></div>;
}

export function PageHeading({ title, detail }: { title: string; detail?: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1>{detail && <p>{detail}</p>}</div>;
}
