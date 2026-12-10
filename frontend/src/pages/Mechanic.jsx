import { useState } from 'react';
import { api } from '../api.js';
import { Alert, Field, Modal, StatusBadge, useForm, useLoad } from '../components/ui.jsx';
import { MECHANIC_TARGETS, ORDER_STATUS, REQUEST_STATUS, TRANSITIONS, fmtDateTime } from '../labels.js';

function OrderModal({ orderId, onClose, onChange }) {
  const [order, error, reload] = useLoad(() => api(`/orders/${orderId}`), [orderId]);
  const [parts] = useLoad(() => api('/warehouse/parts'), []);
  const [desc, setDesc] = useState(null);
  const [f, bind, setF] = useForm({ partId: '', quantity: 1, comment: '' });
  const [msg, setMsg] = useState('');
  const [actionError, setActionError] = useState('');

  const act = async (fn, okMsg = '') => {
    try { setActionError(''); setMsg(''); await fn(); setMsg(okMsg); reload(); onChange(); } catch (e) { setActionError(e.message); }
  };
  if (!order) return <Modal title="Замовлення" onClose={onClose}><Alert>{error}</Alert><p className="muted">Завантаження…</p></Modal>;

  const targets = TRANSITIONS[order.status].filter((s) => MECHANIC_TARGETS.includes(s));
  const canRequest = ['diagnostics', 'in_progress', 'waiting_parts'].includes(order.status);

  return (
    <Modal title={`Замовлення #${order.id} · ${order.car_model}`} onClose={onClose} wide>
      <Alert>{actionError}</Alert>
      <Alert kind="success">{msg}</Alert>
      <div className="two-col">
        <div>
          <p><strong>{order.service_name}</strong><br /><span className="muted">{order.license_plate}{order.vin && ` · VIN ${order.vin}`}</span></p>
          <p className="label">Скарги клієнта</p>
          <p>{order.complaints || <span className="muted">Не вказано</span>}</p>
          <p className="label">Статус</p>
          <div className="actions">
            <StatusBadge status={order.status} labels={ORDER_STATUS} />
            {targets.map((s) => <button key={s} className="btn small" onClick={() => act(() => api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status: s } }), `Статус змінено: ${ORDER_STATUS[s]}`)}>→ {ORDER_STATUS[s]}</button>)}
          </div>
          <Field label="Опис виконаних робіт">
            <textarea rows={5} value={desc ?? order.work_description} onChange={(e) => setDesc(e.target.value)} />
          </Field>
          <button className="btn small primary" onClick={() => act(() => api(`/orders/${order.id}/work-description`, { method: 'PATCH', body: { description: desc ?? order.work_description } }), 'Опис збережено')}>Зберегти опис</button>
        </div>
        <div>
          <p className="label">Використані запчастини</p>
          {order.parts.length === 0 ? <p className="muted">Поки немає</p> : <ul>{order.parts.map((p) => <li key={p.id}>{p.name} × {p.quantity}</li>)}</ul>}
          <p className="label">Запити на запчастини</p>
          {order.requests.length === 0 ? <p className="muted">Запитів немає</p> : (
            <ul>{order.requests.map((r) => (
              <li key={r.id}>{r.part_name} × {r.quantity} <StatusBadge status={r.status} labels={REQUEST_STATUS} />
                {r.reject_reason && <div className="muted">Причина: {r.reject_reason}</div>}</li>))}
            </ul>
          )}
          {canRequest && (
            <form className="subform" onSubmit={(e) => { e.preventDefault(); act(() => api('/warehouse/requests', { method: 'POST', body: { orderId: order.id, partId: Number(f.partId), quantity: Number(f.quantity), comment: f.comment } }).then(() => setF({ partId: '', quantity: 1, comment: '' })), 'Запит надіслано на склад'); }}>
              <Field label="Запчастина">
                <select required {...bind('partId')}>
                  <option value="" disabled>Оберіть із каталогу</option>
                  {(parts ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} (на складі: {p.quantity})</option>)}
                </select>
              </Field>
              <div className="row">
                <Field label="Кількість"><input type="number" min="1" required {...bind('quantity')} /></Field>
                <Field label="Коментар"><input {...bind('comment')} /></Field>
              </div>
              <button className="btn primary small">Надіслати запит на склад</button>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function Mechanic() {
  const [orders, error, reload] = useLoad(() => api('/orders/assigned'), []);
  const [open, setOpen] = useState(null);
  const [actionError, setActionError] = useState('');

  async function changeStatus(order, status) {
    try { setActionError(''); await api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status } }); } catch (e) { setActionError(e.message); }
    reload();
  }
  const list = orders ?? [];
  const live = list.filter((o) => !['closed', 'cancelled'].includes(o.status));
  const stats = [
    ['Призначено', live.length],
    ['В роботі', list.filter((o) => o.status === 'in_progress').length],
    ['Очікують запчастин', list.filter((o) => o.status === 'waiting_parts').length],
  ];
  return (
    <>
      <div className="page-head"><div><h1>Панель майстра</h1><p className="muted">Призначені вам замовлення</p></div></div>
      <Alert>{error || actionError}</Alert>
      <div className="stats">{stats.map(([k, v]) => <div className="card stat" key={k}><span className="muted">{k}</span><strong>{v}</strong></div>)}</div>
      <section className="card">
        <h3>Активні ремонти</h3>
        {orders && live.length === 0 && <p className="muted">Призначених замовлень поки немає.</p>}
        {live.length > 0 && (
          <div className="table-wrap"><table>
            <thead><tr><th>№</th><th>Автомобіль</th><th>Послуга</th><th>Дата</th><th>Статус</th><th /></tr></thead>
            <tbody>{live.map((o) => (
              <tr key={o.id}>
                <td>#{o.id}</td><td>{o.car_model} ({o.license_plate})</td><td>{o.service_name}</td><td>{fmtDateTime(o.start_time)}</td>
                <td>
                  {(() => {
                    const next = TRANSITIONS[o.status].filter((s) => MECHANIC_TARGETS.includes(s));
                    return next.length === 0 ? <StatusBadge status={o.status} labels={ORDER_STATUS} /> : (
                      <select value={o.status} aria-label="Статус ремонту" onChange={(e) => changeStatus(o, e.target.value)}>
                        {[o.status, ...next].map((s) => <option key={s} value={s}>{ORDER_STATUS[s]}</option>)}
                      </select>
                    );
                  })()}
                </td>
                <td className="actions">
                  <button className="btn small" onClick={() => setOpen(o.id)}>Деталі</button>
                  {['diagnostics', 'in_progress', 'waiting_parts'].includes(o.status) && <button className="btn small primary" onClick={() => setOpen(o.id)}>Запит запчастин</button>}
                </td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>
      {open && <OrderModal orderId={open} onClose={() => setOpen(null)} onChange={reload} />}
    </>
  );
}
