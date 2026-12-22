import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMatch } from 'react-router-dom';
import { ApiError, errorText } from '../api';
import { useAuth } from '../auth';
import { RouteHeading, useLoad } from '../ui';

export function useResource<T>(path: string) {
  const { authorized } = useAuth();
  return useLoad(path, (signal) => authorized<T>(path, { signal }));
}

export function Title({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  const area = useMatch('/admin/*') ? 'Admin' : 'Manager';
  return (
    <div className="op-title">
      <div>
        <RouteHeading title={title + ' · ' + area}>{title}</RouteHeading>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </div>
  );
}
export function Add({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="button primary" onClick={onClick}>
      <Plus size={17} />
      {label}
    </button>
  );
}
export function SearchField({ value, change, label }: { value: string; change: (s: string) => void; label: string }) {
  return (
    <label className="op-search">
      <Search size={17} />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'good' | 'muted' | 'warn' | 'bad' }) {
  return <span className={'op-badge ' + tone}>{children}</span>;
}
export function Edit({ label, onClick, remove }: { label: string; onClick: () => void; remove?: () => void }) {
  return (
    <div className="op-edit">
      <button aria-label={'Edit ' + label} title="Edit" onClick={onClick}>
        <Pencil size={16} />
      </button>
      {remove && (
        <button className="danger" aria-label={'Delete ' + label} title="Delete" onClick={remove}>
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );
}
export function Grid({ headers, children, empty }: { headers: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="op-table">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="op-empty">{empty}</p>}
    </div>
  );
}
export function text(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim();
}
export function num(data: FormData, key: string) {
  return Number(data.get(key));
}
export function Field({
  name,
  label,
  value,
  type = 'text',
  optional = false,
  min,
  max,
  limit,
  pattern,
  disabled = false,
  wide = false,
}: {
  name: string;
  label: string;
  value?: string | number | null;
  type?: string;
  optional?: boolean;
  min?: number | string;
  max?: number | string;
  limit?: number;
  pattern?: string;
  disabled?: boolean;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'full' : ''}>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value ?? ''}
        required={!optional}
        disabled={disabled}
        min={min}
        max={max}
        maxLength={limit}
        pattern={pattern}
        autoComplete={type === 'password' ? 'new-password' : 'off'}
      />
    </label>
  );
}
export function Select({
  label,
  name,
  value,
  items,
  change,
  disabled = false,
  wide = false,
}: {
  label: string;
  name: string;
  value?: number | string;
  items: Record<string, string>;
  change?: (v: string) => void;
  disabled?: boolean;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'full' : ''}>
      {label}
      <select name={name} required defaultValue={value} disabled={disabled} onChange={(e) => change?.(e.target.value)}>
        {Object.entries(items).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Switch({
  name,
  label,
  checked,
  disabled = false,
}: {
  name: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="op-check full">
      <input name={name} type="checkbox" defaultChecked={checked} disabled={disabled} />
      {label}
    </label>
  );
}
export function Dialog({
  title,
  children,
  submit,
  close,
  action = 'Save changes',
  danger = false,
}: {
  title: string;
  children: ReactNode;
  submit: (form: FormData) => Promise<void>;
  close: () => void;
  action?: string;
  danger?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function dismiss() {
    ref.current?.close();
    close();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await submit(data);
      dismiss();
    } catch (err) {
      setError(typeof err === 'string' ? err : err instanceof ApiError && err.detail ? err.detail : errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="op-dialog"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) dismiss();
      }}
    >
      <form onSubmit={save}>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" disabled={busy} aria-label="Close" onClick={dismiss}>
            <X size={21} />
          </button>
        </header>
        <fieldset className="op-fields" disabled={busy}>
          {children}
        </fieldset>
        <footer>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="button secondary" onClick={dismiss} disabled={busy}>
            Back
          </button>
          <button type="submit" className={'button ' + (danger ? 'op-danger' : 'primary')} disabled={busy}>
            {busy ? 'Saving…' : action}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
