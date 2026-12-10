import { useState } from 'react';
import { api, openInvoice } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Alert, Field, Modal, Pager, StatusBadge, useForm, useLoad } from '../components/ui.jsx';
import { BOOKING_STATUS, ORDER_STATUS, ROLE, TRANSITIONS, fmtDateTime, money } from '../labels.js';

const PAGE_SIZE = 8;

/** Створення наряд-замовлення на основі запису. */
function CreateOrderModal({ booking, onClose, onDone }) {
  const [f, bind] = useForm({ complaints: '' });
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try {
      const order = await api('/orders', { method: 'POST', body: { bookingId: booking.id, complaints: f.complaints } });
      onDone(order);
    } catch (err) { setError(err.message); }
  }
  return (
    <Modal title="Створення наряд-замовлення" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">{booking.contact_name} · {booking.car_model} ({booking.license_plate}) · {booking.service_name}</p>
        <Alert>{error}</Alert>
        <Field label="Скарги клієнта"><textarea rows={4} placeholder="Опишіть, що турбує клієнта" {...bind('complaints')} /></Field>
        <button className="btn primary">Створити замовлення</button>
      </form>
    </Modal>
  );
}

/** Замовлення для клієнта, який приїхав без запису (розширення UC-08): потрібен вільний пост «на зараз». */
function WalkInModal({ onClose, onDone }) {
  const [services] = useLoad(() => api('/services'), []);
  const [users] = useLoad(() => api('/users'), []);
  const clients = (users ?? []).filter((u) => u.role === 'client');
  const [f, bind, setF] = useForm({ serviceId: '', clientId: '', name: '', phone: '', email: '', carModel: '', licensePlate: '', vin: '', complaints: '' });
  const [error, setError] = useState('');

  function pickClient(e) {
    const c = clients.find((x) => String(x.id) === e.target.value);
    setF((v) => ({ ...v, clientId: e.target.value, ...(c ? { name: c.name, phone: c.phone, email: c.email } : {}) }));
  }
  async function submit(e) {
    e.preventDefault();
    setError('');
    const body = {
      serviceId: Number(f.serviceId), name: f.name, phone: f.phone, carModel: f.carModel, licensePlate: f.licensePlate, complaints: f.complaints,
      ...(f.clientId && { clientId: Number(f.clientId) }), ...(f.email && { email: f.email }), ...(f.vin && { vin: f.vin }),
    };
    try { onDone(await api('/orders/walk-in', { method: 'POST', body })); } catch (err) { setError(err.message); }
  }

  return (
    <Modal title="Замовлення без запису" onClose={onClose} wide>
      <form onSubmit={submit}>
        <p className="muted">Замовлення створюється «на зараз», якщо в межах робочого дня є вільний пост на всю тривалість послуги.</p>
        <Alert>{error}</Alert>
        <div className="row">
          <Field label="Послуга">
            <select required {...bind('serviceId')}>
              <option value="" disabled>Оберіть послугу</option>
              {(services ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.duration_min} хв)</option>)}
            </select>
          </Field>
          <Field label="Існуючий клієнт (необов’язково)">
            <select value={f.clientId} onChange={pickClient}>
              <option value="">Новий клієнт / без акаунта</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
            </select>
          </Field>
        </div>
        <div className="row">
          <Field label="Ім’я"><input required minLength={2} {...bind('name')} /></Field>
          <Field label="Телефон"><input type="tel" required placeholder="+380501234567" {...bind('phone')} /></Field>
          <Field label="Пошта (необов’язково)"><input type="email" {...bind('email')} /></Field>
        </div>
        <div className="row">
          <Field label="Марка та модель"><input required {...bind('carModel')} /></Field>
          <Field label="Державний номер"><input required {...bind('licensePlate')} /></Field>
          <Field label="VIN (необов’язково)"><input maxLength={17} {...bind('vin')} /></Field>
        </div>
        <Field label="Скарги клієнта"><textarea rows={3} {...bind('complaints')} /></Field>
        <button className="btn primary">Створити замовлення</button>
      </form>
    </Modal>
  );
}

/**
 * Призначення майстра: система показує майстрів із потрібною для послуги спеціалізацією
 * та їхнє поточне навантаження (кількість і перелік активних замовлень).
 */
function AssignModal({ order, onClose, onDone }) {
  const [mechanics, error] = useLoad(() => api(`/orders/mechanics?orderId=${order.id}`), [order.id]);
  const [showAll, setShowAll] = useState(false);
  const [actionError, setActionError] = useState('');

  const matching = (mechanics ?? []).filter((m) => m.matches);
  const list = showAll || matching.length === 0 ? mechanics ?? [] : matching;

  async function assign(m) {
    try { await api(`/orders/${order.id}/assign`, { method: 'PATCH', body: { mechanicId: m.id } }); onDone(); } catch (e) { setActionError(e.message); }
  }

  return (
    <Modal title={`Призначення майстра · замовлення #${order.id}`} onClose={onClose} wide>
      <p>
        <strong>{order.service_name}</strong> · {order.car_model} ({order.license_plate})<br />
        <span className="muted">Потрібна спеціалізація: {order.specialization_name ?? 'не вказана'}</span>
      </p>
      <Alert>{error || actionError}</Alert>
      {mechanics && matching.length === 0 && order.specialization_name && (
        <Alert kind="success">Майстрів із цією спеціалізацією немає - показано всіх майстрів.</Alert>
      )}
      {list.map((m) => (
        <div key={m.id} className={`mech-card${m.matches ? ' match' : ''}`}>
          <div>
            <strong>{m.name}</strong>
            <div>{m.specializations.length === 0 && <span className="muted">Спеціалізацію не вказано</span>}
              {m.specializations.map((s) => <span key={s} className={`tag${s === order.specialization_name ? ' match' : ''}`}>{s}</span>)}</div>
            <div>Активних замовлень: <span className="load">{m.active_orders}</span></div>
            {m.current_orders.length > 0 && (
              <ul>{m.current_orders.map((c) => <li key={c.id}>#{c.id} {c.service_name} - {ORDER_STATUS[c.status]}</li>)}</ul>
            )}
          </div>
          {order.mechanic_id === m.id
            ? <span className="muted">Призначений</span>
            : <button className="btn small primary" onClick={() => assign(m)}>Призначити</button>}
        </div>
      ))}
      {matching.length > 0 && !showAll && (
        <button className="btn small" onClick={() => setShowAll(true)}>Показати всіх майстрів</button>
      )}
    </Modal>
  );
}

function BookingsTab({ onOrderCreated }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [data, error, reload] = useLoad(() => api(`/bookings?page=${page}&pageSize=${PAGE_SIZE}${status ? `&status=${status}` : ''}`), [page, status]);
  const [actionError, setActionError] = useState('');
  const [creating, setCreating] = useState(null);

  const act = async (fn) => { try { setActionError(''); await fn(); reload(); } catch (e) { setActionError(e.message); } };

  return (
    <section className="card">
      <div className="toolbar">
        <h3>Онлайн-записи</h3>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Фільтр за статусом">
          <option value="">Усі статуси</option>
          {Object.entries(BOOKING_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <Alert>{error || actionError}</Alert>
      {data && (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>Клієнт та авто</th><th>Послуга</th><th>Дата і час</th><th>Статус</th><th>Дії</th></tr></thead>
            <tbody>
              {data.items.length === 0 && <tr><td colSpan={5} className="muted">Записів не знайдено</td></tr>}
              {data.items.map((b) => (
                <tr key={b.id}>
                  <td><strong>{b.contact_name}</strong><div className="muted">{b.car_model} ({b.license_plate}) · {b.contact_phone}</div></td>
                  <td>{b.service_name}</td>
                  <td>{fmtDateTime(b.start_time)}</td>
                  <td><StatusBadge status={b.status} labels={BOOKING_STATUS} /></td>
                  <td className="actions">
                    {b.status === 'confirmed' && !b.order_id && <button className="btn small primary" onClick={() => setCreating(b)}>Створити замовлення</button>}
                    {b.order_id && <span className="muted">Замовлення №{b.order_id}</span>}
                    {b.status === 'confirmed' && <button className="btn small danger" onClick={() => window.confirm('Скасувати запис?') && act(() => api(`/bookings/${b.id}/cancel`, { method: 'POST' }))}>Скасувати</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </>
      )}
      {creating && <CreateOrderModal booking={creating} onClose={() => setCreating(null)} onDone={(order) => { setCreating(null); reload(); onOrderCreated(order.id); }} />}
    </section>
  );
}

function OrdersTab({ refreshKey, openAssignFor }) {
  const [page, setPage] = useState(1);
  const [data, error, reload] = useLoad(() => api(`/orders?page=${page}&pageSize=${PAGE_SIZE}`), [page, refreshKey]);
  const [actionError, setActionError] = useState('');
  const [assigning, setAssigning] = useState(null);
  const [walkIn, setWalkIn] = useState(false);
  const [notice, setNotice] = useState('');
  const [autoOpened, setAutoOpened] = useState(null);

  // після створення замовлення одразу пропонуємо призначити майстра
  const auto = openAssignFor && autoOpened !== openAssignFor ? data?.items.find((o) => o.id === openAssignFor) : null;
  if (auto) { setAutoOpened(openAssignFor); setAssigning(auto); }

  const act = async (fn) => { try { setActionError(''); await fn(); reload(); } catch (e) { setActionError(e.message); } };

  return (
    <section className="card">
      <div className="toolbar">
        <h3>Замовлення</h3>
        <button className="btn small" onClick={() => setWalkIn(true)}>Замовлення без запису</button>
      </div>
      <Alert kind="success">{notice}</Alert>
      <Alert>{error || actionError}</Alert>
      {data && (
        <>
          <div className="table-wrap"><table>
            <thead><tr><th>№</th><th>Клієнт та авто</th><th>Послуга</th><th>Статус</th><th>Майстер</th><th>Сума</th><th>Дії</th></tr></thead>
            <tbody>
              {data.items.length === 0 && <tr><td colSpan={7} className="muted">Замовлень ще немає. Створіть замовлення на основі онлайн-запису.</td></tr>}
              {data.items.map((o) => {
                const finished = ['closed', 'cancelled'].includes(o.status);
                const options = [o.status, ...TRANSITIONS[o.status].filter((s) => s !== 'closed')];
                return (
                  <tr key={o.id}>
                    <td>#{o.id}</td>
                    <td><strong>{o.contact_name}</strong><div className="muted">{o.car_model} ({o.license_plate})</div></td>
                    <td>{o.service_name}<div className="muted">{o.specialization_name}</div></td>
                    <td>
                      {finished ? <StatusBadge status={o.status} labels={ORDER_STATUS} /> : (
                        <select value={o.status} aria-label="Статус замовлення" onChange={(e) => act(() => api(`/orders/${o.id}/status`, { method: 'PATCH', body: { status: e.target.value } }))}>
                          {options.map((s) => <option key={s} value={s}>{ORDER_STATUS[s]}</option>)}
                        </select>
                      )}
                    </td>
                    <td>
                      {o.mechanic_name ? <div>{o.mechanic_name}</div> : <span className="muted">Не призначено</span>}
                      {!['done', 'closed', 'cancelled'].includes(o.status) && (
                        <button className="btn small" onClick={() => setAssigning(o)}>{o.mechanic_name ? 'Змінити' : 'Призначити майстра'}</button>
                      )}
                    </td>
                    <td>{money(o.total)}</td>
                    <td className="actions">
                      {o.status === 'done' && !o.invoice_issued_at && (
                        <button className="btn small primary" onClick={() => act(async () => {
                          const r = await api(`/orders/${o.id}/invoice`, { method: 'POST' });
                          setNotice(r.emailed ? `Рахунок до замовлення №${o.id} сформовано й надіслано клієнту на пошту.` : `Рахунок до замовлення №${o.id} сформовано. Пошту в записі не вказано, клієнт знайде рахунок у кабінеті.`);
                        })}>Сформувати рахунок</button>
                      )}
                      {o.invoice_issued_at && <button className="btn small" onClick={() => openInvoice(o.id).catch((e) => setActionError(e.message))}>Рахунок PDF</button>}
                      {o.status === 'done' && o.invoice_issued_at && (
                        <>
                          <button className="btn small" onClick={() => act(async () => { await api(`/orders/${o.id}/invoice`, { method: 'POST' }); setNotice(`Рахунок до замовлення №${o.id} надіслано повторно.`); })}>Надіслати повторно</button>
                          <button className="btn small primary" onClick={() => window.confirm('Підтвердити оплату та закрити замовлення?') && act(() => api(`/orders/${o.id}/close`, { method: 'POST' }))}>Оплачено, закрити</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          <Pager page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </>
      )}
      {walkIn && <WalkInModal onClose={() => setWalkIn(false)} onDone={(order) => { setWalkIn(false); reload(); setAssigning(order); }} />}
      {assigning && <AssignModal order={assigning} onClose={() => setAssigning(null)} onDone={() => { setAssigning(null); reload(); }} />}
    </section>
  );
}

/** Керування користувачами: ролі, блокування та спеціалізації майстрів (п. 4.1.5.2 ТЗ). */
function SpecializationsModal({ user, onClose, onDone }) {
  const [all] = useLoad(() => api('/specializations'), []);
  const [selected, setSelected] = useState(() => new Set(user.specializations.map((s) => s.id)));
  const [error, setError] = useState('');
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function save() {
    try { await api(`/users/${user.id}/specializations`, { method: 'PUT', body: { specializationIds: [...selected] } }); onDone(); } catch (e) { setError(e.message); }
  }
  return (
    <Modal title={`Спеціалізації: ${user.name}`} onClose={onClose}>
      <Alert>{error}</Alert>
      <div className="checks">
        {(all ?? []).map((s) => (
          <label key={s.id}><input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />{s.name}</label>
        ))}
      </div>
      <button className="btn primary" onClick={save}>Зберегти</button>
    </Modal>
  );
}

function UsersTab() {
  const { user: me } = useAuth();
  const [users, error, reload] = useLoad(() => api('/users'), []);
  const [actionError, setActionError] = useState('');
  const [editing, setEditing] = useState(null);
  const act = async (fn) => { try { setActionError(''); await fn(); reload(); } catch (e) { setActionError(e.message); } };

  return (
    <section className="card">
      <h3>Користувачі</h3>
      <Alert>{error || actionError}</Alert>
      {users && (
        <div className="table-wrap"><table>
          <thead><tr><th>Ім’я</th><th>Пошта</th><th>Роль</th><th>Спеціалізації</th><th>Доступ</th></tr></thead>
          <tbody>{users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}<div className="muted">{u.phone}</div></td><td>{u.email}</td>
              <td>
                <select value={u.role} disabled={u.id === me.id} aria-label="Роль" onChange={(e) => act(() => api(`/users/${u.id}/role`, { method: 'PATCH', body: { role: e.target.value } }))}>
                  {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </td>
              <td>
                {u.role === 'mechanic' && (
                  <>
                    {u.specializations.map((s) => <span key={s.id} className="tag">{s.name}</span>)}
                    <button className="btn small" onClick={() => setEditing(u)}>Змінити</button>
                  </>
                )}
              </td>
              <td>
                <button className={`btn small${u.is_active ? ' danger' : ''}`} disabled={u.id === me.id}
                  onClick={() => act(() => api(`/users/${u.id}/active`, { method: 'PATCH', body: { active: !u.is_active } }))}>
                  {u.is_active ? 'Заблокувати' : 'Активувати'}
                </button>
              </td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      {editing && <SpecializationsModal user={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
    </section>
  );
}

export default function Admin() {
  const [tab, setTab] = useState('bookings');
  const [refreshKey, setRefreshKey] = useState(0);
  const [assignFor, setAssignFor] = useState(null);
  const tabs = { bookings: 'Записи', orders: 'Замовлення', users: 'Користувачі' };
  return (
    <>
      <div className="page-head"><div><h1>Панель адміністратора</h1><p className="muted">Записи клієнтів, замовлення та користувачі системи</p></div></div>
      <div className="tabs" role="tablist">
        {Object.entries(tabs).map(([k, v]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{v}</button>)}
      </div>
      {tab === 'bookings' && <BookingsTab onOrderCreated={(id) => { setAssignFor(id); setRefreshKey((k) => k + 1); setTab('orders'); }} />}
      {tab === 'orders' && <OrdersTab refreshKey={refreshKey} openAssignFor={assignFor} />}
      {tab === 'users' && <UsersTab />}
    </>
  );
}
