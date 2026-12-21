import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Film, RotateCcw, Ticket } from 'lucide-react';
import { errorText } from './api';

type Result<T> = { data?: T; error?: unknown; key: string };

export function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<Result<T>>();
  const [attempt, setAttempt] = useState(0);
  const requestKey = key + '|' + attempt;
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      data => { if (!controller.signal.aborted) setResult({ data, key: requestKey }); },
      error => { if (!controller.signal.aborted) setResult({ error, key: requestKey }); },
    );
    return () => controller.abort();
    // The key represents every input to the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);
  return { ...(result?.key === requestKey ? result : {}), retry: () => setAttempt(value => value + 1) };
}

export function Status({ error, retry, children }: { error?: unknown; retry?: () => void; children?: ReactNode }) {
  return <div className={error ? 'state state-error' : 'state'} role={error ? 'alert' : 'status'}>
    <p>{error ? errorText(error) : children ?? 'Loading…'}</p>
    {retry && <button className="button secondary" onClick={retry}><RotateCcw size={15} /> Try again</button>}
  </div>;
}

export function Brand({ to = '/movies' }: { to?: string }) {
  return <Link className="brand" to={to} aria-label="Afterglow Cinema"><Ticket aria-hidden size={25} /><span>AFTER<span className="brand-x">GLOW</span></span></Link>;
}

export function Poster({ title, src }: { title: string; src: string | null }) {
  const [failed, setFailed] = useState<string>();
  const variant = Array.from(title).reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % 5;
  if (src && src !== failed) return <img className="poster" src={src} alt={title} onError={() => setFailed(src)} loading="lazy" />;
  return <div className={'poster poster-fallback poster-' + variant} aria-hidden="true"><Film size={24} /><span>{title}</span></div>;
}

export function PageHeading({ title, detail }: { title: string; detail?: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1>{detail && <p>{detail}</p>}</div>;
}
