import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { Armchair, ArrowRight, Clapperboard, MapPin, Printer, QrCode, Ticket, UserRound } from 'lucide-react';
import { Account, Guard, ownerOf, Session, SignIn, staffHome, useAuth } from './auth';
import { BookSeats, Checkout, pendingReservation } from './booking';
import { CinemaDetail, Cinemas, MovieDetail, Movies, SchedulePicker } from './discovery';
import { BookingDetail, CheckIn, MyBookings, PrintTickets } from './tickets';
import { Brand, PageHeading } from './ui';
import { venueName } from './format';
import './style.css';

const Management = lazy(() => import('./management/Management'));

function ScrollToPage() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function ResumeHold() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const reservation = pendingReservation();
  if (!reservation || !user || reservation.owner !== ownerOf(user) || pathname.includes('/checkout/') ||
      (!reservation.uncertain && Date.parse(reservation.hold.holdExpiresAt) <= Date.now())) return null;
  const url = (user.role === 'customer' ? '/checkout/' : '/staff/checkout/') + reservation.hold.bookingId;
  return <div className="hold-banner"><Link to={url}>{reservation.uncertain ? 'Check booking ' : 'Resume reservation '}{reservation.hold.bookingCode} <ArrowRight size={16} /></Link></div>;
}

function CustomerLayout() {
  const { user } = useAuth();
  const customer = user?.role === 'customer';
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="container-xl header-inner">
        <Brand />
        <nav aria-label="Main navigation">
          <NavLink to="/movies"><Clapperboard size={17} /> Movies</NavLink>
          <NavLink to="/cinemas"><MapPin size={17} /> Cinemas</NavLink>
          <NavLink to="/account/bookings"><Ticket size={17} /> My tickets</NavLink>
        </nav>
        <Link className="button secondary account-link" to={customer ? '/account' : '/login'}><UserRound size={17} /> {customer ? 'Account' : 'Sign in'}</Link>
      </div>
    </header>
    <main id="main" tabIndex={-1}><ResumeHold /><Outlet /></main>
    <footer className="site-footer"><div className="container-xl footer-inner"><Brand /><div><Link to="/cinemas">Cinemas</Link><Link to="/staff/login">Staff</Link><Link to="/kiosk">Ticket kiosk</Link><a href="/posters/credits.html">Poster credits</a></div></div></footer>
  </>;
}

function StaffLayout() {
  const { user } = useAuth();
  const cinema = user?.role !== 'customer' ? user?.cinema : null;
  return <>
    <header className="site-header no-print"><div className="container-xl header-inner">
      <Brand to="/staff" />
      {cinema && <nav aria-label="Cinema operations">
        {user?.role === 'manager' && <NavLink to="/manager">Overview</NavLink>}
        <NavLink to="/staff/sales"><Armchair size={17} /> Sell tickets</NavLink>
        <NavLink to="/staff/tickets"><Printer size={17} /> Print tickets</NavLink>
        <NavLink to="/staff/check-in"><QrCode size={17} /> Check in</NavLink>
      </nav>}
      <Link className="button secondary account-link" to="/staff/account"><UserRound size={17} /> {cinema ? venueName(cinema.name) : 'Account'}</Link>
    </div></header>
    <main><ResumeHold /><Outlet /></main>
  </>;
}

function StaffSales() {
  const { user } = useAuth();
  const cinema = user?.role !== 'customer' ? user?.cinema : null;
  return <section className="container-xl section">
    <PageHeading title="Counter sales" detail={cinema ? venueName(cinema.name) : undefined} />
    {cinema && <SchedulePicker cinemaId={cinema.cinemaId} staff />}
  </section>;
}

function Missing({ staff = false }: { staff?: boolean }) {
  return <section className="container-xl section narrow"><PageHeading title="Page not found" />
    <Link className="button primary" to={staff ? '/staff' : '/movies'}>Back to home <ArrowRight size={17} /></Link>
  </section>;
}

function StaffLanding() {
  const { user } = useAuth();
  return user && user.role !== 'customer' ? <Navigate replace to={staffHome(user.role)} /> : null;
}

function App() {
  return <BrowserRouter>
    <Session>
      <ScrollToPage />
      <Routes>
        <Route element={<CustomerLayout />}>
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
        <Route path="staff/login" element={<main><SignIn staff /></main>} />
        {(['admin', 'manager'] as const).map(area => (
          <Route key={area} element={<Guard area={area} />}>
            <Route path={area + '/*'} element={
              <Suspense fallback={<main className="state">Loading…</main>}><Management area={area} /></Suspense>
            } />
          </Route>
        ))}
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
        <Route path="kiosk" element={<main><PrintTickets kiosk /></main>} />
      </Routes>
    </Session>
  </BrowserRouter>;
}

createRoot(document.getElementById('root')!).render(<App />);
