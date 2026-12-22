import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChartNoAxesCombined, CircleDollarSign, ScanLine, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { dateOnly, money, shortDate, today, venueName } from '../format';
import { Status, useLoad } from '../ui';
import { Grid, Title, useResource } from './controls';
import { addDays, rankedFilms, totals } from './metrics';
import type { RevenueDay, Occupancy, TopMovie } from './models';
import { query, type Cinema } from '../api';
import { useAuth } from '../auth';

export function CinemaFilter({ site, change }: { site: string; change: (site: string) => void }) {
  const sites = useResource<Cinema[]>('/cinemas');
  if (sites.error) return <Status error={sites.error} retry={sites.retry} />;
  return (
    <select aria-label="Cinema" value={site} onChange={(e) => change(e.target.value)}>
      <option value="">All cinemas</option>
      {sites.data?.map((c) => (
        <option key={c.cinemaId} value={c.cinemaId}>
          {venueName(c.name)}
        </option>
      ))}
    </select>
  );
}

type ChartDay = { day: string; revenue: number; sold: number };

function DailyPlot({ days, metric, selected, select }: {
  days: ChartDay[];
  metric: 'revenue' | 'sold';
  selected: string;
  select: (day: string) => void;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = plot.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const interactive = width >= days.length * 24;
  const Day = interactive ? 'button' : 'div';
  const max = Math.max(1, ...days.map((day) => day[metric]));
  const tickInterval = Math.max(1, Math.ceil(days.length / (width < 440 ? 4 : 7)));

  return <div className="op-plot" ref={plot}
    role={interactive ? 'group' : undefined}
    aria-label={interactive ? 'Daily chart, select a day to filter top films' : undefined}
    aria-hidden={interactive ? undefined : true}>
    {days.map((day, i) => {
      const value = metric === 'revenue' ? money(day.revenue) : String(day.sold);
      const active = day.day === selected;
      const control = interactive ? {
        type: 'button' as const,
        'aria-pressed': active,
        'aria-label': dateOnly(day.day) + ' · ' + value,
        onClick: () => select(active ? '' : day.day),
      } : {};
      return <Day className="op-plot-bar" key={day.day} data-selected={active || undefined} {...control}>
        {interactive && <span aria-hidden="true">{value}</span>}
        <i style={{ height: (100 * day[metric]) / max + '%' }} />
        {i % tickInterval === 0 && <small aria-hidden="true">{shortDate(day.day)}</small>}
      </Day>;
    })}
  </div>;
}

export function Dashboard({ admin }: { admin: boolean }) {
  const [end, setEnd] = useState(today);
  const [length, setLength] = useState(14);
  const [site, setSite] = useState('');
  const [selected, setSelected] = useState('');
  const [metric, setMetric] = useState<'revenue' | 'sold'>('revenue');
  const start = addDays(end, 1 - length);
  const { authorized } = useAuth();
  const cinemaId = admin && site ? Number(site) : undefined;
  const period = query({ from: start, to: end, cinemaId });
  const result = useLoad(period, async (signal) => {
    const [revenue, occupancy] = await Promise.all([
      authorized<RevenueDay[]>('/reports/revenue' + period + '&groupBy=day', { signal }),
      authorized<Occupancy[]>('/reports/occupancy' + period, { signal }),
    ]);
    return { revenue, occupancy };
  });
  const filter = selected ? query({ from: selected, to: selected, cinemaId }) : period;
  const ranking = useResource<TopMovie[]>('/reports/top-movies' + filter);
  const days = (result.data?.revenue ?? []).map((row) => ({
    day: row.period,
    revenue: row.ticketRevenue,
    sold: row.ticketCount,
  }));
  const active = days.find((d) => d.day === selected);
  const summary = totals(result.data?.revenue ?? [], result.data?.occupancy ?? []);
  const films = rankedFilms(ranking.data ?? [], result.data?.occupancy ?? [], selected);
  const value = (n: number) => (metric === 'revenue' ? money(n) : String(n));
  return (
    <>
      <Title title="Overview" detail="Ticket performance by screening date">
        <Link className="button primary" to={admin ? '/admin/movies' : '/manager/showtimes'}>
          {admin ? 'Manage movies' : 'Manage showtimes'} <ArrowUpRight size={17} />
        </Link>
      </Title>
      <div className="op-tools">
        {admin && (
          <CinemaFilter
            site={site}
            change={(value) => {
              setSite(value);
              setSelected('');
            }}
          />
        )}
        <select
          aria-label="Period"
          value={length}
          onChange={(e) => {
            setLength(Number(e.target.value));
            setSelected('');
          }}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
        <label>
          Ending{' '}
          <input
            type="date"
            aria-label="End date"
            value={end}
            onChange={(e) => {
              if (e.target.value) {
                setEnd(e.target.value);
                setSelected('');
              }
            }}
          />
        </label>
      </div>
      {!result.data ? (
        <Status error={result.error} retry={result.error ? result.retry : undefined} />
      ) : (
        <>
          <div className="op-stats">
            {(
              [
                [CircleDollarSign, 'Ticket revenue', money(summary.revenue), 'After discounts'],
                [Ticket, 'Tickets sold', summary.sold, summary.screenings + ' screenings'],
                [
                  ChartNoAxesCombined,
                  'Occupancy',
                  summary.occupancy + '%',
                  summary.capacity.toLocaleString('en-GB') + ' seats',
                ],
                [ScanLine, 'Checked in', summary.admitted, summary.sold - summary.admitted + ' unscanned tickets'],
              ] as const
            ).map(([Icon, label, v, note]) => (
              <article key={label}>
                <span>
                  <Icon size={17} />
                  {label}
                </span>
                <strong>{v}</strong>
                <small>{note}</small>
              </article>
            ))}
          </div>
          <section className="op-chart">
            <header>
              <div>
                <h2>{metric === 'revenue' ? 'Daily ticket revenue' : 'Daily ticket sales'}</h2>
                <small aria-live="polite">
                  {active
                    ? dateOnly(active.day) + ' · ' + value(active[metric])
                    : dateOnly(start) + ' – ' + dateOnly(end)}
                </small>
              </div>
              <div className="op-tabs">
                {(['revenue', 'sold'] as const).map((k) => (
                  <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>
                    {k === 'revenue' ? 'Revenue' : 'Tickets'}
                  </button>
                ))}
              </div>
            </header>
            <DailyPlot days={days} metric={metric} selected={selected} select={setSelected} />
            <label className="op-chart-filter">
              Filter top films by day
              <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                <option value="">Full period</option>
                {days.map((day) => <option value={day.day} key={day.day}>
                  {dateOnly(day.day)} · {value(day[metric])}
                </option>)}
              </select>
            </label>
          </section>
          <div className="op-subtitle">
            <h2>Top films</h2>
            <small>{active ? dateOnly(active.day) : 'Full period'} · by ticket revenue</small>
          </div>
          {!ranking.data ? (
            <Status error={ranking.error} retry={ranking.error ? ranking.retry : undefined} />
          ) : (
            <Grid
              headers={['Film', 'Tickets', 'Checked in', 'Occupancy', 'Revenue']}
              empty={!films.length ? 'No ticket sales for this period.' : undefined}
            >
              {films.map((f, i) => (
                <tr key={f.movieId}>
                  <td>
                    <span className="op-rank">{String(i + 1).padStart(2, '0')}</span>
                    <strong>{f.title}</strong>
                  </td>
                  <td data-label="Tickets">{f.sold}</td>
                  <td data-label="Checked in">{f.admitted}</td>
                  <td data-label="Occupancy">
                    <meter value={f.occupancy} max={100} />
                    {f.occupancy}%
                  </td>
                  <td data-label="Revenue">{money(f.revenue)}</td>
                </tr>
              ))}
            </Grid>
          )}
        </>
      )}
    </>
  );
}
