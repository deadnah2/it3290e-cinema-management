import { useEffect, useState } from 'react';
import {
  Armchair,
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  Clapperboard,
  Coffee,
  LayoutDashboard,
  MapPin,
  Menu,
  MonitorPlay,
  Printer,
  ScanLine,
  Settings2,
  Ticket,
  TicketPercent,
  Users,
  X,
} from 'lucide-react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { venueName } from '../format';
import { Brand } from '../ui';
import type { Area } from './models';
import { Reports } from './Reports';
import { Dashboard } from './Dashboard';
import { CatalogPage } from './CatalogPage';
import { VenuePage, EmployeeDirectory } from './VenuePage';
import './management.css';

const catalog = [
  ['movies', 'Movies', Clapperboard],
  ['products', 'Concessions', Coffee],
  ['vouchers', 'Vouchers', TicketPercent],
  ['cinemas', 'Cinemas', MapPin],
  ['genres', 'Genres', Settings2],
  ['ticketTypes', 'Ticket types', Ticket],
  ['seatTypes', 'Seat types', Armchair],
] as const;
const operations = [
  ['showtimes', 'Showtimes', CalendarDays],
  ['rooms', 'Rooms & seats', MonitorPlay],
] as const;
export type Notify = (message: string) => void;

export default function Management({ area }: { area: Area }) {
  const { user } = useAuth();
  const [menu, open] = useState(false);
  const [notice, notify] = useState('');
  const { pathname } = useLocation();
  const { '*': section } = useParams();
  useEffect(() => {
    open(false);
    notify('');
  }, [pathname]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!user || user.role === 'customer') return null;
  const admin = area === 'admin';

  const home = '/' + area;
  const title = admin ? 'Chain admin' : 'Cinema manager';
  return (
    <div className="ops" data-area={area}>
      <aside className="op-side">
        <div className="op-brand">
          <Brand to={home} />
          <button aria-label="Toggle menu" aria-controls="op-nav" aria-expanded={menu} onClick={() => open(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <div id="op-nav" className={menu ? 'open' : ''}>
          <nav aria-label="Workspace" onClick={() => open(false)}>
            <span>{title}</span>
            <NavLink to={home} end>
              <LayoutDashboard />
              Overview
            </NavLink>
            <NavLink to={home + '/reports'} data-section="reports">
              <ChartColumn />
              Reports
            </NavLink>
            {admin && (
              <>
                <span>Catalogue</span>
                {catalog.map(([key, label, Icon]) => (
                  <NavLink key={key} to={home + '/' + key} data-section={key}>
                    <Icon />
                    {label}
                  </NavLink>
                ))}
              </>
            )}
            <span>Operations</span>
            {operations.map(([key, label, Icon]) => (
              <NavLink key={key} to={home + '/' + key} data-section={key}>
                <Icon />
                {label}
              </NavLink>
            ))}
            <NavLink to={home + '/employees'} data-section="employees">
              <Users />
              {admin ? 'Employees' : 'Team'}
            </NavLink>
            {!admin && (
              <>
                <span>Front desk</span>
                <Link to="/staff/sales">
                  <Ticket />
                  Sell tickets
                </Link>
                <Link to="/staff/tickets">
                  <Printer />
                  Print tickets
                </Link>
                <Link to="/staff/check-in">
                  <ScanLine />
                  Check in
                </Link>
              </>
            )}
          </nav>
          <Link className="op-profile" to="/staff/account">
            <b>
              {user.fullName
                .split(' ')
                .map((w) => w[0])
                .slice(-2)
                .join('')}
            </b>
            <div>
              <strong>{user.fullName}</strong>
              <small>Account & sign out</small>
            </div>
          </Link>
        </div>
      </aside>
      <main data-section={section}>
        <div className="op-scope">
          <span>
            <MapPin size={15} />
            {admin ? 'All cinemas' : venueName(user.cinema?.name ?? 'My cinema')}
          </span>
          <small>Vietnam time · UTC+7</small>
        </div>
        <Routes>
          <Route index element={<Dashboard admin={admin} />} />
          <Route path="reports" element={<Reports admin={admin} />} />
          <Route path="employees" element={<EmployeeDirectory admin={admin} notify={notify} />} />
          {admin &&
            catalog.map(([key, label]) => (
              <Route
                key={key}
                path={key}
                element={<CatalogPage key={key} collection={key} title={label} notify={notify} />}
              />
            ))}
          {operations.map(([key, label]) => (
            <Route
              key={key}
              path={key}
              element={<VenuePage key={key} admin={admin} section={key} title={label} notify={notify} />}
            />
          ))}
          <Route path="*" element={<Navigate replace to={home} />} />
        </Routes>
      </main>
      {notice && (
        <div className="op-toast" role="status">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}
    </div>
  );
}
