import { useState } from 'react';
import { api } from '../api.js';
import { Alert, Badge, Field, Modal, Pager, StatusBadge, useForm, useLoad } from '../components/ui.jsx';
import { AVAILABILITY, REQUEST_STATUS, fmtDateTime, money } from '../labels.js';

const RECEIPTS_PAGE = 8;

function PartModal({ part, onClose, onDone }) {
  const [f, bind] = useForm({ name: part?.name ?? '', price: part?.price ?? '', quantity: 0, minQuantity: part?.min_quantity ?? 3 });
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const body = { name: f.name, price: Number(f.price), minQuantity: Number(f.minQuantity), ...(part ? {} : { quantity: Number(f.quantity) }) };
    try { await api(part ? `/warehouse/parts/${part.id}` : '/warehouse/parts', { method: part ? 'PUT' : 'POST', body }); onDone(); } catch (err) { setError(err.message); }
  }
  return (
    <Modal title={part ? 'Редагування запчастини' : 'Нова запчастина'} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert>{error}</Alert>
        <Field label="Назва"><input required {...bind('name')} /></Field>
        <div className="row">
          <Field label="Ціна, грн"><input type="number" min="0" step="0.01" required {...bind('price')} /></Field>
          <Field label="Мінімальний залишок"><input type="number" min="0" required {...bind('minQuantity')} /></Field>
        </div>
        {!part && <Field label="Початкова кількість"><input type="number" min="0" required {...bind('quantity')} /></Field>}
        <button className="btn primary">Зберегти</button>
      </form>
    </Modal>
  );
}

function ReceiveModal({ part, onClose, onDone }) {
  const [f, bind] = useForm({ quantity: 1, supplier: '' });
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try { await api(`/warehouse/parts/${part.id}/receive`, { method: 'POST', body: { quantity: Number(f.quantity), supplier: f.supplier } }); onDone(); } catch (err) { setError(err.message); }
  }
  return (
    <Modal title={`Надходження: ${part.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert>{error}</Alert>
        <Field label="Кількість"><input type="number" min="1" required {...bind('quantity')} /></Field>
        <Field label="Постачальник"><input {...bind('supplier')} /></Field>
        <button className="btn primary">Оформити надходження</button>
      </form>
    </Modal>
  );
}

export default function Warehouse() {
  const [parts, e1, reloadParts] = useLoad(() => api('/warehouse/parts'), []);
  const [requests, e2, reloadReq] = useLoad(() => api('/warehouse/requests'), []);
  const [receiptsPage, setReceiptsPage] = useState(1);
  const [receiptsPart, setReceiptsPart] = useState('');
  const [receipts, e3, reloadReceipts] = useLoad(
    () => api(`/warehouse/receipts?page=${receiptsPage}&pageSize=${RECEIPTS_PAGE}${receiptsPart ? `&partId=${receiptsPart}` : ''}`),
    [receiptsPage, receiptsPart]);
  const [modal, setModal] = useState(null); // {type:'part'|'receive', part?}
  const [actionError, setActionError] = useState('');

  const act = async (fn) => { try { setActionError(''); await fn(); } catch (e) { setActionError(e.message); } reloadParts(); reloadReq(); };
  const done = () => { setModal(null); reloadParts(); reloadReceipts(); };

  return (
    <>
      <div className="page-head">
        <div><h1>Склад запчастин</h1><p className="muted">Залишки, надходження та запити майстрів</p></div>
        <button className="btn primary" onClick={() => setModal({ type: 'part' })}>Додати запчастину</button>
      </div>
      <Alert>{e1 || e2 || e3 || actionError}</Alert>

      <section className="card">
        <h3>Запчастини</h3>
        {parts && (
          <div className="table-wrap"><table>
            <thead><tr><th>Назва</th><th>Кількість</th><th>Ціна</th><th>Дії</th></tr></thead>
            <tbody>
              {parts.length === 0 && <tr><td colSpan={4} className="muted">Каталог порожній. Додайте першу запчастину.</td></tr>}
              {parts.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{p.quantity} {p.is_low && <Badge tone="warn">Низький залишок</Badge>}</td>
                  <td>{money(p.price)}</td>
                  <td className="actions">
                    <button className="btn small" onClick={() => setModal({ type: 'receive', part: p })}>Надходження</button>
                    <button className="btn small" onClick={() => setModal({ type: 'part', part: p })}>Редагувати</button>
                    <button className="btn small danger" onClick={() => window.confirm(`Видалити «${p.name}» з каталогу?`) && act(() => api(`/warehouse/parts/${p.id}`, { method: 'DELETE' }))}>Видалити</button>
                  </td>
                </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h3>Запити на запчастини</h3>
        {requests && (
          <div className="table-wrap"><table>
            <thead><tr><th>Замовлення</th><th>Запчастина</th><th>К-сть</th><th>Майстер</th><th>Наявність</th><th>Статус</th><th>Дії</th></tr></thead>
            <tbody>
              {requests.length === 0 && <tr><td colSpan={7} className="muted">Запитів немає</td></tr>}
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>#{r.order_id}<div className="muted">{r.car_model}</div></td>
                  <td>{r.part_name}{r.comment && <div className="muted">{r.comment}</div>}</td>
                  <td>{r.quantity}</td><td>{r.mechanic_name}</td>
                  <td><StatusBadge status={r.availability} labels={AVAILABILITY} /> <span className="muted">(на складі {r.stock})</span></td>
                  <td><StatusBadge status={r.status} labels={REQUEST_STATUS} /></td>
                  <td className="actions">
                    {r.status === 'pending' && (
                      <>
                        <button className="btn small primary" disabled={r.availability !== 'in_stock'} onClick={() => act(() => api(`/warehouse/requests/${r.id}/approve`, { method: 'POST' }))}>Підтвердити</button>
                        <button className="btn small danger" onClick={() => { const reason = window.prompt('Причина відхилення', r.availability === 'in_stock' ? '' : 'Немає на складі'); if (reason !== null) act(() => api(`/warehouse/requests/${r.id}/reject`, { method: 'POST', body: { reason } })); }}>Відхилити</button>
                      </>
                    )}
                    {r.status === 'rejected' && r.reject_reason && <span className="muted">{r.reject_reason}</span>}
                  </td>
                </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <div className="toolbar">
          <h3>Журнал надходжень</h3>
          <select value={receiptsPart} onChange={(e) => { setReceiptsPart(e.target.value); setReceiptsPage(1); }} aria-label="Фільтр за запчастиною">
            <option value="">Усі запчастини</option>
            {(parts ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        {receipts && (
          <>
            <div className="table-wrap"><table>
              <thead><tr><th>Дата і час</th><th>Запчастина</th><th>Кількість</th><th>Постачальник</th><th>Прийняв</th></tr></thead>
              <tbody>
                {receipts.items.length === 0 && <tr><td colSpan={5} className="muted">Надходжень ще не було. Натисніть «Надходження» біля запчастини.</td></tr>}
                {receipts.items.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDateTime(r.received_at)}</td><td>{r.part_name}</td><td>+{r.quantity}</td>
                    <td>{r.supplier || <span className="muted">не вказано</span>}</td><td>{r.received_by_name}</td>
                  </tr>))}
              </tbody>
            </table></div>
            <Pager page={receiptsPage} pageSize={RECEIPTS_PAGE} total={receipts.total} onChange={setReceiptsPage} />
          </>
        )}
      </section>

      {modal?.type === 'part' && <PartModal part={modal.part} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'receive' && <ReceiveModal part={modal.part} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}
