import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, openInvoice } from '../api.js';
import { Alert, StatusBadge, useLoad } from '../components/ui.jsx';
import { BOOKING_STATUS, ORDER_STATUS, fmtDateTime, money } from '../labels.js';

export default function Account() {
  const [bookings, e1, reloadBookings] = useLoad(() => api('/bookings/my'), []);
  const [orders, e2] = useLoad(() => api('/orders/my'), []);
  const [error, setError] = useState('');

  const active = (bookings ?? []).filter((b) => ['confirmed', 'in_service'].includes(b.status));

  async function cancel(b) {
    if (!window.confirm(`Скасувати запис на «${b.service_name}»?`)) return;
    try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); setError(''); reloadBookings(); } catch (e) { setError(e.message); }
  }
  return (
    <>
      <div className="page-head">
        <div><h1>Особистий кабінет</h1><p className="muted">Керуйте записами та переглядайте історію обслуговування</p></div>
        <Link to="/booking" className="btn primary">Записатися на послугу</Link>
      </div>
      <Alert>{e1 || e2 || error}</Alert>

      <section className="card">
        <h3>Активні записи</h3>
        {bookings && active.length === 0 && <p className="muted">Активних записів немає. Оберіть послугу в каталозі та запишіться на зручний час.</p>}
        {active.map((b) => (
          <div className="list-row" key={b.id}>
            <div>
              <strong>{b.service_name}</strong>
              <div className="muted">{b.car_model} ({b.license_plate}) · {fmtDateTime(b.start_time)}</div>
            </div>
            <div className="actions">
              <StatusBadge status={b.status} labels={BOOKING_STATUS} />
              {b.status === 'confirmed' && <button className="btn small danger" onClick={() => cancel(b)}>Скасувати</button>}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h3>Історія обслуговування</h3>
        {orders && orders.length === 0 && <p className="muted">Історія з’явиться після першого обслуговування.</p>}
        {orders && orders.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>Дата</th><th>Автомобіль</th><th>Послуга</th><th>Сума</th><th>Статус</th><th>Рахунок</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.id}>
                <td>{fmtDateTime(o.start_time)}</td><td>{o.car_model}</td><td>{o.service_name}</td><td>{money(o.total)}</td>
                <td><StatusBadge status={o.status} labels={ORDER_STATUS} /></td>
                <td>
                  {o.invoice_issued_at
                    ? <button className="btn small" onClick={() => openInvoice(o.id).catch((e) => setError(e.message))}>PDF</button>
                    : o.status === 'done' && <span className="muted">Рахунок формується</span>}
                </td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

    </>
  );
}
