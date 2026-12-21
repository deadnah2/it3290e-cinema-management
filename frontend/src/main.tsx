import { CustomerLanguage, CounterLanguage, useLanguage } from './customer/locale';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { Armchair, ArrowRight, Clapperboard, MapPin, Printer, QrCode, Ticket, UserRound } from 'lucide-react';
import { Account, Guard, Session, SignIn, staffHome, useAuth } from './auth';
import { BookSeats, Checkout, useActiveReservation } from './booking';
import { CinemaDetail, Cinemas, MovieDetail, Movies } from './discovery';
import { BookingDetail, MyBookings } from './tickets';
import { CheckIn } from './counter/CheckIn';
import { PrintTickets } from './counter/Pickup';
import { StaffSales } from './counter/Sales';
import { Brand, PageHeading } from './ui';
import { venueName } from './format';
import './style.css';
import './customer/customer.css';
import './counter/counter.css';

const Management = lazy(() => import('./management/Management'));

function ScrollToPage() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function ResumeHold() {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const reservation = useActiveReservation();
  if (!reservation || pathname.includes('/checkout/')) return null;
  const url =
    (reservation.owner.startsWith('customer:') ? '/checkout/' : '/staff/checkout/') + reservation.hold.bookingId;
  return (
    <div className="hold-banner">
      <Link to={url}>
        {reservation.uncertain ? t('Check booking', 'Kiểm tra đơn') : t('Resume reservation', 'Tiếp tục đặt vé')}{' '}
        {reservation.hold.bookingCode} <ArrowRight size={16} />
      </Link>
    </div>
  );
}

function CustomerLayout() {
  const { user } = useAuth();
  const { vi, t, toggle } = useLanguage();
  const customer = user?.role === 'customer';
  return (
    <div className="customer">
      <a className="skip-link" href="#main">
        {t('Skip to content', 'Đến nội dung')}
      </a>
      <header className="site-header">
        <div className="container-xl header-inner">
          <Brand />
          <nav aria-label={t('Main navigation', 'Điều hướng chính')}>
            <NavLink to="/movies">
              <Clapperboard size={17} /> {t('Movies', 'Phim')}
            </NavLink>
            <NavLink to="/cinemas">
              <MapPin size={17} /> {t('Cinemas', 'Rạp chiếu')}
            </NavLink>
            <NavLink to="/account/bookings">
              <Ticket size={17} /> {t('My tickets', 'Vé của tôi')}
            </NavLink>
          </nav>
          <div className="viewer-controls">
            <button
              type="button"
              className="language"
              onClick={toggle}
              aria-label={t('Tiếng Việt', 'English')}
              title={t('Tiếng Việt', 'English')}
            >
              <span className={vi ? 'current' : ''}>VI</span>
              <span className={!vi ? 'current' : ''}>EN</span>
            </button>
            <Link className="button secondary account-link" to={customer ? '/account' : '/login'}>
              <UserRound size={17} /> {customer ? t('Account', 'Tài khoản') : t('Sign in', 'Đăng nhập')}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <ResumeHold />
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container-xl footer-inner">
          <Brand />
          <div>
            <Link to="/cinemas">{t('Cinemas', 'Rạp chiếu')}</Link>
            <Link to="/staff/login">{t('Staff', 'Nhân viên')}</Link>
            <Link to="/kiosk">{t('Ticket kiosk', 'Máy lấy vé')}</Link>
            <a href="/posters/credits.html">{t('Poster credits', 'Nguồn poster')}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function StaffLayout() {
  const { user } = useAuth();
  const workspace = user && (user.role === 'manager' || user.role === 'admin') ? staffHome(user.role) : null;
  const cinema = user?.role !== 'customer' ? user?.cinema : null;
  return (
    <>
      <header className="desk-header no-print">
        <div className="container-xl desk-top">
          <Brand to={workspace || '/staff/sales'} />
          <nav aria-label="Nghiệp vụ rạp">
            {workspace && <Link to={workspace}>Quản lý</Link>}
            {cinema && (
              <>
                <NavLink to="/staff/sales">
                  <Armchair size={18} /> Bán vé
                </NavLink>
                <NavLink to="/staff/tickets">
                  <Printer size={18} /> In vé
                </NavLink>
                <NavLink to="/staff/check-in">
                  <QrCode size={18} /> Soát vé
                </NavLink>
              </>
            )}
          </nav>
          <Link className="desk-account" to="/staff/account">
            <UserRound size={18} />
            <span>
              {user?.fullName.replace(/ CinemaX .+$/, '')}
              <small>{cinema ? venueName(cinema.name) : 'Quản trị chuỗi'}</small>
            </span>
          </Link>
        </div>
      </header>
      <main>
        <ResumeHold />
        <Outlet />
      </main>
    </>
  );
}

function Missing({ staff = false }: { staff?: boolean }) {
  const { t } = useLanguage();
  return (
    <section className="container-xl section narrow">
      <PageHeading title={t('Page not found', 'Không tìm thấy trang')} />
      <Link className="button primary" to={staff ? '/staff' : '/movies'}>
        {t('Back to home', 'Về trang chủ')} <ArrowRight size={17} />
      </Link>
    </section>
  );
}

function StaffLanding() {
  const { user } = useAuth();
  return <Navigate replace to={staffHome(user!.role)} />;
}

function App() {
  return (
    <BrowserRouter>
      <Session>
        <ScrollToPage />
        <Routes>
          <Route
            element={
              <CustomerLanguage>
                <CustomerLayout />
              </CustomerLanguage>
            }
          >
            <Route index element={<Navigate to="/movies" replace />} />
            <Route path="movies" element={<Movies />} />
            <Route path="movies/:movieId" element={<MovieDetail />} />
            <Route path="cinemas" element={<Cinemas />} />
            <Route path="cinemas/:cinemaId" element={<CinemaDetail />} />
            <Route path="login" element={<SignIn key="login" />} />
            <Route path="register" element={<SignIn key="register" registration />} />
            <Route path="book/:showtimeId" element={<BookSeats />} />
            <Route element={<Guard area="customer" />}>
              <Route path="checkout/:bookingId" element={<Checkout />} />
              <Route path="account" element={<Account />} />
              <Route path="account/bookings" element={<MyBookings />} />
              <Route path="account/bookings/:bookingCode" element={<BookingDetail />} />
            </Route>
            <Route path="*" element={<Missing />} />
          </Route>
          {(['admin', 'manager'] as const).map((area) => (
            <Route key={area} element={<Guard area={area} />}>
              <Route
                path={area + '/*'}
                element={
                  <Suspense fallback={<main className="state">Loading…</main>}>
                    <Management area={area} />
                  </Suspense>
                }
              />
            </Route>
          ))}
          <Route
            element={
              <CounterLanguage>
                <div className="desk">
                  <Outlet />
                </div>
              </CounterLanguage>
            }
          >
            <Route
              path="staff/login"
              element={
                <main>
                  <SignIn staff />
                </main>
              }
            />
            <Route element={<Guard area="employee" />}>
              <Route path="staff" element={<StaffLayout />}>
                <Route index element={<StaffLanding />} />
                <Route path="account" element={<Account />} />
                <Route element={<Guard area="counter" />}>
                  <Route path="sales" element={<StaffSales />} />
                  <Route path="sales/:showtimeId" element={<BookSeats staff />} />
                  <Route path="checkout/:bookingId" element={<Checkout staff />} />
                  <Route path="tickets" element={<PrintTickets />} />
                  <Route path="check-in" element={<CheckIn />} />
                </Route>
                <Route path="*" element={<Missing staff />} />
              </Route>
            </Route>
            <Route path="kiosk" element={<PrintTickets kiosk />} />
          </Route>
        </Routes>
      </Session>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
