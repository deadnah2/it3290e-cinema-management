import { createContext, useContext, useEffect, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, errorText, query, request, type Pickup, type RequestOptions, type User } from './api';
import { dateOnly, venueName } from './format';
import { Brand, PageHeading, Status } from './ui';

const tokenKey = 'afterglow.session';
const ownerKey = 'afterglow.owner';
const counterPickupKey = 'afterglow.counter-pickup';
export const pendingKey = 'afterglow.pending';
export const draftKey = 'afterglow.draft';
export const ownerOf = (user: User) => user.role === 'customer'
  ? 'customer:' + user.customerId : user.role + ':' + user.employeeId + ':' + (user.cinema?.cinemaId ?? '');

type CounterPickup = {
  bookingCode: string;
  unconfirmed?: boolean;
  result?: Pickup;
  busy?: boolean;
};

interface Auth {
  user: User | null;
  loading: boolean;
  error: string;
  counterPickup: CounterPickup | null;
  setCounterPickup: Dispatch<SetStateAction<CounterPickup | null>>;
  enter: (path: string, fields: Record<string, string>) => Promise<User>;
  signOut: () => void;
  refresh: () => Promise<void>;
  authorized: <T>(path: string, options?: RequestOptions) => Promise<T>;
}
const AuthContext = createContext<Auth | null>(null);

export function Session({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [counterPickup, setCounterPickup] = useState<CounterPickup | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(counterPickupKey) ?? 'null') as CounterPickup | null; }
    catch { return null; }
  });

  useEffect(() => {
    if (counterPickup) {
      const { bookingCode, unconfirmed, result } = counterPickup;
      sessionStorage.setItem(counterPickupKey, JSON.stringify({ bookingCode, unconfirmed, result }));
    } else {
      sessionStorage.removeItem(counterPickupKey);
    }
  }, [counterPickup]);

  function accept(profile: User) {
    const owner = ownerOf(profile);
    const previous = sessionStorage.getItem(ownerKey);
    if (previous && previous !== owner) {
      sessionStorage.removeItem(pendingKey);
      sessionStorage.removeItem(draftKey);
      setCounterPickup(null);
    }
    sessionStorage.setItem(ownerKey, owner);
    setUser(profile);
  }

  function end(clear: boolean) {
    sessionStorage.removeItem(tokenKey);
    if (clear) {
      sessionStorage.removeItem(pendingKey);
      sessionStorage.removeItem(draftKey);
      sessionStorage.removeItem(ownerKey);
      setCounterPickup(null);
    }
    setToken(null);
    setUser(null);
    setLoading(false);
    setError('');
  }

  async function authorized<T>(path: string, options: RequestOptions = {}) {
    if (!token) throw new ApiError(401, '', 'Please sign in.');
    try {
      return await request<T>(path, { ...options, token });
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401 && sessionStorage.getItem(tokenKey) === token) end(false);
      throw failure;
    }
  }

  async function refresh() {
    try {
      const profile = await authorized<User>('/auth/me');
      if (sessionStorage.getItem(tokenKey) === token) {
        accept(profile);
        setError('');
      }
    } catch (failure) {
      if (sessionStorage.getItem(tokenKey) === token) setError(errorText(failure));
    } finally {
      if (sessionStorage.getItem(tokenKey) === token) setLoading(false);
    }
  }

  useEffect(() => {
    if (token && !user) void refresh();
    // Load once when a previous tab session is restored.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function enter(path: string, fields: Record<string, string>) {
    const response = await request<{ accessToken: string }>(path, { body: fields });
    const profile = await request<User>('/auth/me', { token: response.accessToken });
    sessionStorage.setItem(tokenKey, response.accessToken);
    setToken(response.accessToken);
    accept(profile);
    setError('');
    setLoading(false);
    return profile;
  }

  return <AuthContext.Provider value={{ user, loading, error, counterPickup, setCounterPickup, enter, signOut: () => end(true), refresh, authorized }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Session provider missing');
  return value;
}

export function Guard({ area }: { area: 'customer' | 'employee' | 'counter' | 'admin' | 'manager' }) {
  const { user, loading, error, refresh } = useAuth();
  const location = useLocation();
  const GuardContent = area === 'employee' ? 'main' : 'section';
  if (loading) return <GuardContent className="container-xl section"><Status /></GuardContent>;
  if (!user && error) return <GuardContent className="container-xl section"><div className="state state-error"><p role="alert">{error}</p><button className="button secondary" onClick={() => void refresh()}>Try again</button></div></GuardContent>;
  if (!user) return <Navigate replace to={(area === 'customer' ? '/login' : '/staff/login') + query({ next: location.pathname + location.search })} />;
  const allowed = area === 'employee' ? user.role !== 'customer'
    : area === 'counter' ? user.role === 'staff' || user.role === 'manager' : user.role === area;
  if (allowed) return <Outlet />;
  return <GuardContent className="container-xl section"><PageHeading title="You don't have access to this page" />
    <Link className="button secondary" to={user.role === 'customer' ? '/movies' : staffHome(user.role)}>Back to your workspace</Link></GuardContent>;
}

export function staffHome(role: Exclude<User['role'], 'customer'>) {
  return role === 'staff' ? '/staff/sales' : '/' + role;
}

function safeDestination(value: string | null, profile: User) {
  if (value && /^\/(?:book|checkout|account|staff)(?:\/|\?|$)/.test(value)) {
    const employeeRoute = value.startsWith('/staff');
    if (profile.role === 'customer' && !employeeRoute) return value;
    if ((profile.role === 'staff' || profile.role === 'manager') && employeeRoute) return value;
  }
  if (profile.role === 'customer') return '/account';
  const home = staffHome(profile.role);
  if (value && (value === home || value.startsWith(home + '/') || value.startsWith(home + '?'))) return value;
  return home;
}

export function SignIn({ staff = false, registration = false }: { staff?: boolean; registration?: boolean }) {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const next = params.get('next');
  const title = staff ? 'Staff sign-in' : registration ? 'Create an account' : 'Sign in';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem('');
    const fields: Record<string, string> = {};
    for (const [key, value] of new FormData(event.currentTarget)) {
      const input = String(value);
      if (input) fields[key] = key === 'password' ? input : input.trim();
    }
    try {
      const profile = await auth.enter(staff ? '/auth/staff-login' : registration ? '/auth/register' : '/auth/login', fields);
      navigate(safeDestination(next, profile), { replace: true });
    } catch (failure) {
      setProblem(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-page">
    <div className="auth-card panel">
      {staff && <Brand />}
      <PageHeading title={title} />
      <form className="form" onSubmit={submit}>
        {registration && <label>Full name<input required name="fullName" maxLength={100} autoComplete="name" /></label>}
        {staff || registration
          ? <label>Email<input type="email" name="email" required maxLength={100} autoComplete="email" /></label>
          : <label>Email or phone number<input name="emailOrPhone" required autoComplete="username" /></label>}
        {registration && <label>Phone number<input type="tel" name="phone" required pattern="[0-9]{10}" maxLength={10} autoComplete="tel" /></label>}
        <label>Password<input name="password" type="password" required minLength={registration ? 6 : undefined} autoComplete={registration ? 'new-password' : 'current-password'} /></label>
        {registration && <div className="form-columns">
          <label>Date of birth<input name="dob" type="date" autoComplete="bday" /></label>
          <label>Gender<select name="gender"><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></label>
        </div>}
        {problem && <p className="error" role="alert">{problem}</p>}
        <button className="button primary" disabled={busy}>{busy ? 'Working…' : title}</button>
      </form>
      {!staff && <Link className="text-link" to={(registration ? '/login' : '/register') + query({ next: next ?? undefined })}>{registration ? 'Already registered? Sign in' : 'New here? Create an account'}</Link>}
      {next?.startsWith('/book/') && <Link className="text-link" to={next}>← Back to seat selection</Link>}
    </div>
  </section>;
}

export function Account() {
  const { user, signOut } = useAuth();
  if (!user) return null;
  return <section className="container-xl section narrow">
    <PageHeading title={user.fullName} detail="Account details" pageTitle="Account" />
    <div className="panel">
      <dl className="details">
        <dt>Email</dt><dd>{user.email}</dd>
        {user.phone && <><dt>Phone</dt><dd>{user.phone}</dd></>}
        <dt>Role</dt><dd>{{ customer: 'Customer', staff: 'Staff', manager: 'Manager', admin: 'Administrator' }[user.role]}</dd>
        {user.role === 'customer' ? <>
          <dt>Loyalty points</dt><dd>{user.loyaltyPoints.toLocaleString('en-GB')}</dd>
          {user.dob && <><dt>Date of birth</dt><dd>{dateOnly(user.dob)}</dd></>}
          {user.gender && <><dt>Gender</dt><dd>{{ male: 'Male', female: 'Female', other: 'Other' }[user.gender] ?? user.gender}</dd></>}
        </> : user.cinema && <><dt>Cinema</dt><dd>{venueName(user.cinema.name)}</dd></>}
      </dl>
      <div className="actions">
        {user.role === 'customer' && <Link className="button primary" to="/account/bookings">My tickets</Link>}
        {(user.role === 'admin' || user.role === 'manager') && <Link className="button primary" to={staffHome(user.role)}>Overview</Link>}
        <button className="button secondary" onClick={() => {
          signOut();
          window.location.replace(user.role === 'customer' ? '/movies' : '/staff/login');
        }}>Sign out</button>
      </div>
    </div>
  </section>;
}
