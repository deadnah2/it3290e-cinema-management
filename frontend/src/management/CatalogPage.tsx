import { useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { dateOnly, money, screeningTime, today, venueName } from '../format';
import { Poster, Status, useLoad } from '../ui';
import { Add, Badge, Dialog, Edit, Field, Grid, SearchField, Select, Switch, Title, num, text } from './controls';
import { addDays, instant, localTime, validateVoucher } from './metrics';
import type { Catalog, Collection, Entry } from './models';
import { catalogPath, save } from './requests';
import type { Notify } from './Management';

const names: Record<Collection, string> = {
  movies: 'movie',
  cinemas: 'cinema',
  genres: 'genre',
  products: 'product',
  seatTypes: 'seat type',
  ticketTypes: 'ticket type',
  vouchers: 'voucher',
};
const columns: Record<Collection, string[]> = {
  movies: ['Film', 'Release', 'Rating', 'Runtime', 'Genres'],
  cinemas: ['Cinema', 'Location', 'Hotline'],
  genres: ['Name'],
  products: ['Product', 'Category', 'Unit price', 'Availability'],
  vouchers: ['Code', 'Offer', 'Valid until', 'Redemptions', 'Status'],
  seatTypes: ['Seat type', 'Surcharge', 'Pairing'],
  ticketTypes: ['Ticket type', 'Discount', 'Conditions'],
};
const productTypes = { food: 'Food', drink: 'Drink', combo: 'Combo' };
const rating = { P: 'P', K: 'K', T13: 'T13', T16: 'T16', T18: 'T18' };
function identity(row: Entry): [number, string] {
  if ('movieId' in row) return [row.movieId, row.title];
  if ('voucherId' in row) return [row.voucherId, row.code];
  if ('productId' in row) return [row.productId, row.name];
  if ('cinemaId' in row) return [row.cinemaId, row.name];
  if ('genreId' in row) return [row.genreId, row.name];
  if ('ticketTypeId' in row) return [row.ticketTypeId, row.name];
  return [row.seatTypeId, row.name];
}
function cells(row: Entry): ReactNode[] {
  if ('movieId' in row)
    return [
      <div className="op-film">
        <Poster src={row.posterUrl} title={row.title} decorative />
        <div>
          <strong>{row.title}</strong>
          <small>{row.director}</small>
        </div>
      </div>,
      dateOnly(row.releaseDate),
      <Badge>{row.ageRating}</Badge>,
      row.durationMin + ' min',
      row.genres.map((genre) => genre.name).join(', '),
    ];
  if ('voucherId' in row) {
    const expired = Date.parse(row.endDate) < Date.now();
    const upcoming = Date.parse(row.startDate) > Date.now();
    const full = row.usageLimit !== null && row.usedCount >= row.usageLimit;
    return [
      <strong>{row.code}</strong>,
      row.discountType === 'percent' ? row.discountValue + '%' : money(row.discountValue),
      screeningTime(row.endDate),
      row.usedCount + ' / ' + (row.usageLimit ?? '∞'),
      <Badge tone={expired || full ? 'muted' : upcoming ? 'warn' : 'good'}>
        {expired ? 'Expired' : full ? 'Used up' : upcoming ? 'Upcoming' : 'Active'}
      </Badge>,
    ];
  }
  if ('productId' in row)
    return [
      <strong>{row.name}</strong>,
      productTypes[row.category as keyof typeof productTypes],
      money(row.price),
      <Badge tone={row.isActive ? 'good' : 'muted'}>{row.isActive ? 'On sale' : 'Hidden'}</Badge>,
    ];
  if ('cinemaId' in row)
    return [<strong>{venueName(row.name)}</strong>, row.address + ', ' + row.city, row.hotline || '—'];
  if ('genreId' in row) return [<strong>{row.name}</strong>];
  if ('ticketTypeId' in row) return [<strong>{row.name}</strong>, money(row.discount), row.description || '—'];
  return [<strong>{row.name}</strong>, money(row.surcharge), row.isCouple ? 'Couple' : 'Single'];
}

function Fields({ kind, entry, genres }: { kind: Collection; entry?: Entry; genres: Catalog['genres'] }) {
  const name = entry && 'name' in entry ? entry.name : '';
  const title = (
    <Field
      name="name"
      label="Name"
      value={name}
      limit={kind === 'seatTypes' ? 20 : kind === 'ticketTypes' || kind === 'genres' ? 30 : 100}
      wide
    />
  );
  switch (kind) {
    case 'movies': {
      const film = entry && 'movieId' in entry ? entry : undefined;
      return (
        <>
          <Field label="Title" name="title" value={film?.title} limit={200} wide />
          <Field label="Runtime (min)" name="durationMin" value={film?.durationMin} type="number" min={1} max={1440} />
          <Field
            label="Release date"
            name="releaseDate"
            value={film?.releaseDate.slice(0, 10) ?? today()}
            type="date"
          />
          <Select name="ageRating" label="Age rating" items={rating} value={film?.ageRating} />
          <Field name="language" label="Language" value={film?.language} limit={30} optional />
          <Field name="director" label="Director" value={film?.director} limit={100} optional wide />
          <fieldset className="full op-genres">
            <legend>Genres</legend>
            {genres.map((g) => (
              <label key={g.genreId}>
                <input
                  type="checkbox"
                  name="genreIds"
                  value={g.genreId}
                  defaultChecked={film?.genres.some((m) => m.genreId === g.genreId)}
                />
                {g.name}
              </label>
            ))}
          </fieldset>
          <Field
            name="posterUrl"
            label="Poster URL or /posters/ path"
            pattern="(?:https?://|/posters/).+"
            value={film?.posterUrl}
            optional
            limit={500}
          />
          <Field name="trailerUrl" label="Trailer URL" type="url" value={film?.trailerUrl} optional limit={500} />
          <label className="full">
            Synopsis
            <textarea rows={3} name="description" maxLength={10000} defaultValue={film?.description ?? ''} />
          </label>
        </>
      );
    }
    case 'cinemas': {
      const c = entry && 'cinemaId' in entry ? entry : undefined;
      return (
        <>
          {title}
          <Field label="City" name="city" value={c?.city} limit={50} />
          <Field label="Hotline" name="hotline" type="tel" value={c?.hotline} pattern="[0-9]{8,15}" optional />
          <Field label="Address" name="address" value={c?.address} limit={255} wide />
        </>
      );
    }
    case 'products': {
      const p = entry && 'productId' in entry ? entry : undefined;
      return (
        <>
          {title}
          <Select label="Category" name="category" items={productTypes} value={p?.category} />
          <Field label="Unit price (VND)" type="number" min={1} name="price" value={p?.price} />
          {p && <Switch name="isActive" label="Available for sale" checked={p.isActive} />}
        </>
      );
    }
    case 'vouchers': {
      const v = entry && 'voucherId' in entry ? entry : undefined;
      return (
        <>
          <Field
            label="Code (3–20 uppercase letters or digits)"
            name="code"
            value={v?.code}
            limit={20}
            pattern="[A-Z0-9]{3,20}"
            wide
          />
          <Select
            label="Discount type"
            name="discountType"
            items={{ percent: 'Percentage', fixed: 'Fixed (VND)' }}
            value={v?.discountType}
          />
          <Field label="Discount value" name="discountValue" min={1} type="number" value={v?.discountValue} />
          <Field
            label="Minimum order (VND)"
            name="minOrderAmount"
            min={0}
            type="number"
            value={v?.minOrderAmount ?? 0}
          />
          <Field label="Use limit (optional)" name="usageLimit" min={1} type="number" value={v?.usageLimit} optional />
          <Field
            label="Starts (UTC+7)"
            name="startDate"
            type="datetime-local"
            value={v ? localTime(v.startDate) : today() + 'T00:00'}
          />
          <Field
            label="Ends (UTC+7)"
            name="endDate"
            type="datetime-local"
            value={v ? localTime(v.endDate) : addDays(today(), 30) + 'T23:59'}
          />
          <Field label="Description" name="description" value={v?.description} limit={255} optional wide />
        </>
      );
    }
    case 'ticketTypes': {
      const t = entry && 'ticketTypeId' in entry ? entry : undefined;
      return (
        <>
          {title}
          <Field label="Discount (VND)" type="number" min={0} name="discount" value={t?.discount ?? 0} />
          <Field label="Conditions" name="description" value={t?.description} optional limit={255} />
        </>
      );
    }
    case 'seatTypes': {
      const t = entry && 'seatTypeId' in entry ? entry : undefined;
      return (
        <>
          {title}
          <Field label="Surcharge (VND)" type="number" min={0} name="surcharge" value={t?.surcharge ?? 0} />
          <Switch label="Sold in pairs" name="isCouple" checked={t?.isCouple ?? false} />
        </>
      );
    }
    case 'genres':
      return title;
  }
}

function payload(kind: Collection, form: FormData, entry?: Entry) {
  const fields = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, text(form, k) || null]));
  const name = text(form, 'name');
  switch (kind) {
    case 'movies': {
      const genreIds = form.getAll('genreIds').map(Number);
      if (!genreIds.length) throw 'Select at least one genre.';
      return {
        genreIds,
        durationMin: num(form, 'durationMin'),
        ...fields(
          'title',
          'ageRating',
          'releaseDate',
          'language',
          'director',
          'posterUrl',
          'trailerUrl',
          'description',
        ),
      };
    }
    case 'products':
      return {
        name,
        ...fields('category'),
        price: num(form, 'price'),
        ...(entry ? { isActive: form.has('isActive') } : {}),
      };
    case 'genres':
      return { name };
    case 'cinemas':
      return { name, ...fields('city', 'address', 'hotline') };
    case 'seatTypes':
      return {
        name,
        surcharge: num(form, 'surcharge'),
        isCouple: form.has('isCouple'),
      };
    case 'ticketTypes':
      return { name, discount: num(form, 'discount'), ...fields('description') };
    case 'vouchers': {
      const startDate = instant(text(form, 'startDate')),
        endDate = instant(text(form, 'endDate'));
      const discountType = text(form, 'discountType'),
        discountValue = num(form, 'discountValue');
      const usageLimit = num(form, 'usageLimit') || null;
      const issue = validateVoucher(
        startDate,
        endDate,
        discountType === 'percent',
        discountValue,
        usageLimit,
        entry && 'voucherId' in entry ? entry.usedCount : 0,
      );
      if (issue) throw issue;
      return {
        startDate,
        endDate,
        discountType,
        discountValue,
        usageLimit,
        ...fields('code', 'description'),
        minOrderAmount: num(form, 'minOrderAmount'),
      };
    }
  }
}
export function CatalogPage({ collection, title, notify }: { collection: Collection; title: string; notify: Notify }) {
  const { authorized } = useAuth();
  const result = useLoad(collection, async (signal) => {
    const [items, genres] = await Promise.all([
      authorized<Entry[]>(catalogPath(collection, true), { signal }),
      collection === 'movies' ? authorized<Catalog['genres']>('/genres', { signal }) : [],
    ]);
    return { items, genres };
  });
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<{ entry?: Entry; remove?: boolean }>();
  if (!result.data) return <Status error={result.error} retry={result.error ? result.retry : undefined} />;
  const list = result.data.items;
  const visible = list.filter((item) => identity(item)[1].toLowerCase().includes(search.trim().toLowerCase()));
  const name = names[collection];
  async function submit(form: FormData) {
    const path = catalogPath(collection);
    if (edit?.entry && edit.remove) {
      await authorized(path + '/' + identity(edit.entry)[0], { method: 'DELETE' });
      notify('Record deleted');
    } else {
      await authorized(
        ...save(path, payload(collection, form, edit?.entry), edit?.entry ? identity(edit.entry)[0] : undefined),
      );
      if (!edit?.entry) setSearch('');
      notify('Changes saved');
    }
    result.retry();
  }
  return (
    <>
      <Title title={title} detail="Shared across all cinemas">
        <Add label={'Add ' + name} onClick={() => setEdit({})} />
      </Title>
      <div className="op-tools">
        <SearchField value={search} change={setSearch} label={'Search ' + title.toLowerCase()} />
        <small>
          {visible.length} of {list.length}
        </small>
      </div>
      <Grid
        headers={[...columns[collection], 'Actions']}
        empty={!visible.length ? (search ? 'No matching records.' : 'No entries yet.') : undefined}
      >
        {visible.map((item) => {
          const [id, label] = identity(item);
          return (
            <tr key={id}>
              {cells(item).map((cell, i) => (
                <td key={i} data-label={columns[collection][i]}>
                  {cell}
                </td>
              ))}
              <td>
                <Edit
                  label={label}
                  onClick={() => setEdit({ entry: item })}
                  remove={collection === 'products' ? undefined : () => setEdit({ entry: item, remove: true })}
                />
              </td>
            </tr>
          );
        })}
      </Grid>
      {edit && (
        <Dialog
          title={(edit.remove ? 'Delete ' : edit.entry ? 'Edit ' : 'Add ') + name}
          submit={submit}
          close={() => setEdit(undefined)}
          danger={edit.remove}
          action={edit.remove ? 'Delete' : edit.entry ? 'Save changes' : 'Add ' + name}
        >
          {edit.remove && edit.entry ? (
            <p className="full">
              Delete <strong>{identity(edit.entry)[1]}</strong> from the chain? This cannot be undone.
            </p>
          ) : (
            <Fields kind={collection} entry={edit.entry} genres={result.data.genres} />
          )}
        </Dialog>
      )}
    </>
  );
}
