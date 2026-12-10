import { useEffect, useState } from 'react';

export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const bind = (name) => ({
    name,
    value: values[name] ?? '',
    onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return [values, bind, setValues];
}

export const Alert = ({ kind = 'error', children }) =>
  children ? <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div> : null;

export const Badge = ({ tone = 'neutral', children }) => <span className={`badge ${tone}`}>{children}</span>;

const TONES = {
  pending: 'warn', new: 'warn', confirmed: 'info', diagnostics: 'info', in_progress: 'info', in_service: 'info',
  waiting_parts: 'warn', done: 'ok', closed: 'ok', completed: 'ok', approved: 'ok', rejected: 'bad', cancelled: 'bad',
  in_stock: 'ok', low_stock: 'warn', out_of_stock: 'bad',
};
export const StatusBadge = ({ status, labels }) => <Badge tone={TONES[status]}>{labels[status] ?? status}</Badge>;

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <h2>{title}</h2>
          <button type="button" className="btn ghost" onClick={onClose} aria-label="Закрити">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Pager({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="pager">
      <span className="muted">Записи {from}–{to} із {total}</span>
      <div>
        <button className="btn small" disabled={page <= 1} onClick={() => onChange(page - 1)}>Назад</button>
        <span className="muted"> Сторінка {page} з {pages} </span>
        <button className="btn small" disabled={page >= pages} onClick={() => onChange(page + 1)}>Далі</button>
      </div>
    </div>
  );
}

export const Field = ({ label, children, hint }) => (
  <label className="field">
    <span>{label}</span>
    {children}
    {hint && <small className="muted">{hint}</small>}
  </label>
);

/** Хук завантаження даних із перезавантаженням та станом помилки. */
export function useLoad(loader, deps) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    loader().then((d) => alive && (setData(d), setError(''))).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return [data, error, () => setTick((t) => t + 1)];
}
