import { useState, type ReactNode } from 'react';
import { query } from '../api';
import { catalogLabel, dateOnly, money, screeningTime, today, venueName } from '../format';
import { Status } from '../ui';
import { Grid, Title, useResource } from './controls';
import { CinemaFilter } from './Dashboard';
import { addDays, peakHours } from './metrics';
import type { RevenueDay, Occupancy, TopMovie, TopProduct, TicketSales, NoShow, PeakHour, TopCustomer } from './models';

const reports = {
  revenue: 'Revenue',
  occupancy: 'Occupancy by screening',
  'top-movies': 'Top films',
  'top-products': 'Top concessions',
  'revenue-by-ticket-type': 'Ticket types and formats',
  'no-show': 'No-shows',
  'peak-hours': 'Peak hours',
  'top-customers': 'Top customers',
};
type Report = keyof typeof reports;

export function Reports({ admin }: { admin: boolean }) {
  const [kind, setKind] = useState<Report>('revenue');
  const [to, setTo] = useState(today);
  const [from, setFrom] = useState(() => addDays(to, -13));
  const [site, setSite] = useState('');
  const [group, setGroup] = useState('day');
  const path =
    '/reports/' +
    kind +
    query({ from, to, cinemaId: admin ? site : undefined, groupBy: kind === 'revenue' ? group : undefined });
  const allowed = (key: string) => admin || key !== 'top-customers';
  return (
    <>
      <Title title="Reports" detail="Sales and attendance by screening date" />
      <div className="op-tools">
        <select aria-label="Report" value={kind} onChange={(event) => setKind(event.target.value as Report)}>
          {Object.entries(reports)
            .filter(([key]) => allowed(key))
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
        {kind === 'revenue' && (
          <select aria-label="Group by" value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="day">Daily</option>
            <option value="month">Monthly</option>
          </select>
        )}
        {admin && <CinemaFilter site={site} change={setSite} />}
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {!from || !to || from > to ? (
        <p className="error" role="alert">
          Select a valid date range. The start cannot be later than the end.
        </p>
      ) : (
        allowed(kind) && <ReportView key={path} kind={kind} path={path} />
      )}
    </>
  );
}

function ReportView({ kind, path }: { kind: Report; path: string }) {
  switch (kind) {
    case 'revenue':
      return (
        <ReportTable<RevenueDay>
          path={path}
          note="Net sales after vouchers and loyalty points."
          headers={['Period', 'Bookings', 'Tickets', 'Ticket sales', 'Concessions', 'Total']}
          cells={(row) => [
            row.period.length === 7 ? row.period : dateOnly(row.period),
            row.bookingCount,
            row.ticketCount,
            money(row.ticketRevenue),
            money(row.productRevenue),
            money(row.totalRevenue),
          ]}
          summary={(rows) => money(rows.reduce((sum, r) => sum + r.totalRevenue, 0)) + ' total'}
        />
      );
    case 'occupancy':
      return (
        <ReportTable<Occupancy>
          path={path}
          note="All scheduled screenings, including those without sales."
          headers={['Screening', 'Cinema & room', 'Seats', 'Sold', 'Checked in', 'Occupancy']}
          cells={(row) => [
            <>
              <strong>{row.title}</strong>
              <small>{screeningTime(row.startTime)}</small>
            </>,
            venueName(row.cinemaName) + ' · ' + row.roomName,
            row.seatCount,
            row.soldCount,
            row.checkedInCount,
            row.occupancyRate + '%',
          ]}
        />
      );
    case 'top-movies':
      return (
        <ReportTable<TopMovie>
          path={path}
          note="Ranked by net ticket sales."
          headers={['Film', 'Tickets', 'Revenue']}
          cells={(row) => [row.title, row.ticketCount, money(row.revenue)]}
        />
      );
    case 'top-products':
      return (
        <ReportTable<TopProduct>
          path={path}
          note="Ranked by quantity sold. Amounts are before discounts."
          headers={['Product', 'Category', 'Units sold', 'Gross sales']}
          cells={(row) => [catalogLabel(row.name), row.category, row.quantity, money(row.amount)]}
        />
      );
    case 'revenue-by-ticket-type':
      return (
        <ReportTable<TicketSales>
          path={path}
          note="Net ticket sales by ticket type and screen format."
          headers={['Ticket type', 'Format', 'Tickets', 'Revenue']}
          cells={(row) => [catalogLabel(row.ticketTypeName), row.format, row.ticketCount, money(row.revenue)]}
        />
      );
    case 'no-show':
      return (
        <ReportTable<NoShow>
          path={path}
          note="Paid tickets left unused when check-in closed, 30 minutes after the start."
          headers={['Film', 'Tickets', 'No-shows', 'No-show rate']}
          cells={(row) => [row.title, row.ticketCount, row.noShowCount, row.noShowRate + '%']}
        />
      );
    case 'peak-hours':
      return <PeakHours path={path} />;
    case 'top-customers':
      return (
        <ReportTable<TopCustomer>
          path={path}
          note="Customers who spent more than the average for this period."
          headers={['Customer', 'Phone', 'Bookings', 'Total spent']}
          cells={(row) => [row.fullName, row.phone ?? '—', row.bookingCount, money(row.totalSpent)]}
          summary={(rows) => 'Average spend ' + money(rows[0].averageSpent)}
        />
      );
  }
}

const pageSize = 25;
function ReportTable<T>({
  path,
  note,
  headers,
  cells,
  summary,
}: {
  path: string;
  note: string;
  headers: string[];
  cells: (row: T) => ReactNode[];
  summary?: (rows: T[]) => string;
}) {
  const result = useResource<T[]>(path);
  const [offset, setOffset] = useState(0);
  const rows = result.data;
  if (!rows) return <Status error={result.error} retry={result.error ? result.retry : undefined} />;
  return (
    <>
      <div className="op-subtitle">
        <small>{note}</small>
        {rows.length > 0 && summary && <strong>{summary(rows)}</strong>}
      </div>
      <Grid headers={headers} empty={!rows.length ? 'No matching records in this period.' : undefined}>
        {rows.slice(offset, offset + pageSize).map((row, i) => (
          <tr key={offset + i}>
            {cells(row).map((value, j) => (
              <td key={headers[j]} data-label={headers[j]}>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </Grid>
      {rows.length > pageSize && (
        <nav className="op-subtitle" aria-label="Report pages">
          <button className="button secondary" disabled={!offset} onClick={() => setOffset(offset - pageSize)}>
            Previous
          </button>
          <small aria-live="polite">
            {offset + 1}–{Math.min(offset + pageSize, rows.length)} of {rows.length}
          </small>
          <button
            className="button secondary"
            disabled={offset + pageSize >= rows.length}
            onClick={() => setOffset(offset + pageSize)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  );
}

function PeakHours({ path }: { path: string }) {
  const result = useResource<PeakHour[]>(path);
  if (!result.data) return <Status error={result.error} retry={result.error ? result.retry : undefined} />;
  const matrix = peakHours(result.data);
  const max = Math.max(1, ...matrix.flat());
  return (
    <>
      <div className="op-subtitle">
        <small>Tickets by start hour. Brighter cells show busier times.</small>
      </div>
      <div className="op-heatmap">
        <table aria-label="Tickets by day and hour">
          <thead>
            <tr>
              <th scope="col">Hour</th>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <th scope="col" key={day}>
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((counts, hour) => (
              <tr key={hour}>
                <th scope="row">{String(hour).padStart(2, '0')}:00</th>
                {counts.map((count, i) => (
                  <td
                    key={i}
                    style={{
                      backgroundColor: 'rgb(255 197 129 / ' + count / max + ')',
                      color: count / max >= 0.5 ? 'var(--ink)' : 'inherit',
                    }}
                  >
                    {count}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
