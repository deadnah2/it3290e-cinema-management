import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Film, RotateCcw, Ticket } from 'lucide-react';
import { errorText } from './api';

const PageFocus = createContext<((heading: HTMLHeadingElement) => void) | null>(null);

export function PageNavigation({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation();
  const navigation = useRef({ pathname, pendingFocus: false });

  useLayoutEffect(() => {
    if (navigation.current.pathname !== pathname) {
      navigation.current = { pathname, pendingFocus: !hash };
    }
  }, [pathname, hash]);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  const focusHeading = useCallback((heading: HTMLHeadingElement) => {
    if (navigation.current.pathname !== pathname || !navigation.current.pendingFocus) return;
    navigation.current.pendingFocus = false;
    heading.focus({ preventScroll: true });
  }, [pathname]);

  return <PageFocus.Provider value={focusHeading}>{children}</PageFocus.Provider>;
}

export function RouteHeading({ title, children }: { title: string; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useContext(PageFocus);

  useEffect(() => {
    document.title = title + ' | Afterglow Cinema';
  }, [title]);

  useEffect(() => {
    if (heading.current) focusHeading?.(heading.current);
  }, [focusHeading]);

  return <h1 ref={heading} tabIndex={-1}>{children ?? title}</h1>;
}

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
    {retry && <button type="button" className="button secondary" onClick={retry}><RotateCcw size={15} aria-hidden="true" /> Try again</button>}
  </div>;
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

export function PageHeading({ title, detail, pageTitle = title }: { title: string; detail?: ReactNode; pageTitle?: string }) {
  return <div className="page-heading"><RouteHeading title={pageTitle}>{title}</RouteHeading>{detail && <p>{detail}</p>}</div>;
}
