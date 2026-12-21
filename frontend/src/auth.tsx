import { ArrowUpRight, Ticket } from 'lucide-react';
import { useLanguage } from './customer/locale';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, errorText, query, request, type Pickup, type RequestOptions, type User } from './api';
import { dateOnly, venueName } from './format';
import { Brand, PageHeading, Status } from './ui';

const tokenKey = 'afterglow.session';
const ownerKey = 'afterglow.owner';
const counterPickupKey = 'afterglow.counter-pickup';
export const pendingKey = 'afterglow.pending';
export const draftKey = 'afterglow.draft';
export const ownerOf = (user: User) =>
  user.role === 'customer'
    ? 'customer:' + user.customerId
    : user.role + ':' + user.employeeId + ':' + (user.cinema?.cinemaId ?? '');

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
    try {
      return JSON.parse(sessionStorage.getItem(counterPickupKey) ?? 'null') as CounterPickup | null;
    } catch {
      return null;
    }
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
      if (failure instanceof ApiError && failure.status === 401 && sessionStorage.getItem(tokenKey) === token)
        end(false);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        counterPickup,
        setCounterPickup,
        enter,
        signOut: () => end(true),
        refresh,
        authorized,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Session provider missing');
  return value;
}

export function Guard({ area }: { area: 'customer' | 'employee' | 'counter' | 'admin' | 'manager' }) {
  const { user, loading, error, refresh } = useAuth();
  const location = useLocation();
  const { t, describe } = useLanguage();
  const GuardContent = area === 'employee' ? 'main' : 'section';
  if (loading)
    return (
      <GuardContent className="container-xl section">
        <Status />
      </GuardContent>
    );
  if (!user && error)
    return (
      <GuardContent className="container-xl section">
        <div className="state state-error">
          <p role="alert">{describe(error)}</p>
          <button className="button secondary" onClick={() => void refresh()}>
            {t('Try again', 'Thử lại')}
          </button>
        </div>
      </GuardContent>
    );
  if (!user)
    return (
      <Navigate
        replace
        to={(area === 'customer' ? '/login' : '/staff/login') + query({ next: location.pathname + location.search })}
      />
    );
  const allowed =
    area === 'employee'
      ? user.role !== 'customer'
      : area === 'counter'
        ? user.role === 'staff' || user.role === 'manager'
        : user.role === area;
  if (allowed) return <Outlet />;
  return (
    <GuardContent className="container-xl section">
      <PageHeading title={t("You don't have access to this page", 'Bạn không có quyền truy cập trang này')} />
      <Link className="button secondary" to={user.role === 'customer' ? '/movies' : '/staff'}>
        {t('Back to your workspace', 'Về trang của bạn')}
      </Link>
    </GuardContent>
  );
}

export function staffHome(role: User['role']) {
  return role === 'admin' ? '/admin' : role === 'manager' ? '/manager' : '/staff/sales';
}

function safeDestination(value: string | null, profile: User) {
  if (
    value &&
    (profile.role === 'admin' || profile.role === 'manager') &&
    (value === '/' + profile.role || value.startsWith('/' + profile.role + '/'))
  )
    return value;
  if (value && /^\/(?:book|checkout|account|staff)(?:\/|\?|$)/.test(value)) {
    const employeeRoute = value.startsWith('/staff');
    if (profile.role === 'customer' && !employeeRoute) return value;
    if ((profile.role === 'staff' || profile.role === 'manager') && employeeRoute) return value;
  }
  if (profile.role === 'customer') return '/account';
  return staffHome(profile.role);
}

export function SignIn({ staff = false, registration = false }: { staff?: boolean; registration?: boolean }) {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const next = params.get('next');
  const { t, describe } = useLanguage();
  const title = staff
    ? 'Đăng nhập nhân viên'
    : registration
      ? t('Create an account', 'Tạo tài khoản')
      : t('Sign in', 'Đăng nhập');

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
      const profile = await auth.enter(
        staff ? '/auth/staff-login' : registration ? '/auth/register' : '/auth/login',
        fields,
      );
      navigate(safeDestination(next, profile), { replace: true });
    } catch (failure) {
      setProblem(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card panel">
        {staff && <Brand to="/movies" />}
        <PageHeading title={title} />
        <form className="form" onSubmit={submit}>
          {registration && (
            <label>
              {t('Full name', 'Họ và tên')}
              <input required name="fullName" maxLength={100} autoComplete="name" />
            </label>
          )}
          {staff || registration ? (
            <label>
              Email
              <input type="email" name="email" required maxLength={100} autoComplete="email" />
            </label>
          ) : (
            <label>
              {t('Email or phone number', 'Email hoặc số điện thoại')}
              <input name="emailOrPhone" required autoComplete="username" />
            </label>
          )}
          {registration && (
            <label>
              {t('Phone number', 'Số điện thoại')}
              <input type="tel" name="phone" required pattern="[0-9]{10}" maxLength={10} autoComplete="tel" />
            </label>
          )}
          <label>
            {t('Password', 'Mật khẩu')}
            <input
              name="password"
              type="password"
              required
              minLength={registration ? 6 : undefined}
              autoComplete={registration ? 'new-password' : 'current-password'}
            />
          </label>
          {registration && (
            <div className="form-columns">
              <label>
                {t('Date of birth', 'Ngày sinh')}
                <input name="dob" type="date" autoComplete="bday" />
              </label>
              <label>
                {t('Gender', 'Giới tính')}
                <select name="gender">
                  <option value="">{t('Prefer not to say', 'Không muốn tiết lộ')}</option>
                  <option value="female">{t('Female', 'Nữ')}</option>
                  <option value="male">{t('Male', 'Nam')}</option>
                  <option value="other">{t('Other', 'Khác')}</option>
                </select>
              </label>
            </div>
          )}
          {problem && (
            <p className="error" role="alert">
              {describe(problem)}
            </p>
          )}
          <button className="button primary" disabled={busy}>
            {busy ? t('Working…', 'Đang xử lý…') : title}
          </button>
        </form>
        {!staff && (
          <Link className="text-link" to={(registration ? '/login' : '/register') + query({ next: next ?? undefined })}>
            {registration
              ? t('Already registered? Sign in', 'Đã có tài khoản? Đăng nhập')
              : t('New here? Create an account', 'Chưa có tài khoản? Đăng ký')}
          </Link>
        )}
        {next?.startsWith('/book/') && (
          <Link className="text-link" to={next}>
            {t('← Back to seat selection', '← Quay lại chọn ghế')}
          </Link>
        )}
      </div>
    </section>
  );
}

export function Account() {
  const { user, signOut } = useAuth();
  const { t, money } = useLanguage();
  if (!user) return null;
  return (
    <section className="container-xl section narrow">
      {user.role === 'customer' ? (
        <div className="member-card">
          <div>
            <div className="overline">
              <Ticket size={18} /> Afterglow · {t('Member', 'Thành viên')}
            </div>
            <h1>{user.fullName}</h1>
            <Link to="/account/bookings">
              {t('View my tickets', 'Xem vé của tôi')} <ArrowUpRight size={18} />
            </Link>
          </div>
          <div className="points">
            <span>{t('Loyalty points', 'Điểm tích lũy')}</span>
            <strong>{user.loyaltyPoints.toLocaleString()}</strong>
            <span>
              {money(user.loyaltyPoints * 1000)} · {t('Online bookings', 'Dùng khi đặt vé online')}
            </span>
          </div>
        </div>
      ) : (
        <PageHeading title={user.fullName} detail={t('Account details', 'Thông tin tài khoản')} />
      )}
      <div className="panel">
        <dl className="details">
          <dt>Email</dt>
          <dd>{user.email}</dd>
          {user.phone && (
            <>
              <dt>{t('Phone', 'Số điện thoại')}</dt>
              <dd>{user.phone}</dd>
            </>
          )}
          <dt>{t('Role', 'Vai trò')}</dt>
          <dd>
            {
              {
                customer: t('Customer', 'Khách hàng'),
                staff: t('Staff', 'Nhân viên'),
                manager: t('Manager', 'Quản lý rạp'),
                admin: t('Administrator', 'Quản trị chuỗi'),
              }[user.role]
            }
          </dd>
          {user.role === 'customer' ? (
            <>
              {user.dob && (
                <>
                  <dt>{t('Date of birth', 'Ngày sinh')}</dt>
                  <dd>{dateOnly(user.dob)}</dd>
                </>
              )}
              {user.gender && (
                <>
                  <dt>{t('Gender', 'Giới tính')}</dt>
                  <dd>
                    {{ male: t('Male', 'Nam'), female: t('Female', 'Nữ'), other: t('Other', 'Khác') }[user.gender] ??
                      user.gender}
                  </dd>
                </>
              )}
            </>
          ) : (
            user.cinema && (
              <>
                <dt>{t('Cinema', 'Rạp làm việc')}</dt>
                <dd>{venueName(user.cinema.name)}</dd>
              </>
            )
          )}
        </dl>
        <div className="actions">
          {user.role === 'customer' && (
            <Link className="button primary" to="/movies">
              {t('Browse movies', 'Chọn phim')}
            </Link>
          )}
          <button
            className="button secondary"
            onClick={() => {
              signOut();
              window.location.replace(user.role === 'customer' ? '/movies' : '/staff/login');
            }}
          >
            {t('Sign out', 'Đăng xuất')}
          </button>
        </div>
      </div>
    </section>
  );
}
