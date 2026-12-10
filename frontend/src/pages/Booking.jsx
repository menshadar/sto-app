import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Alert, Field, useForm } from '../components/ui.jsx';
import { fmtDuration, money } from '../labels.js';

const today = () => new Date().toLocaleDateString('sv-SE');

export default function Booking() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState(params.get('service') ?? '');
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [time, setTime] = useState('');
  const [slotsError, setSlotsError] = useState('');
  const [f, bind] = useForm({ carModel: '', licensePlate: '', vin: '', name: '', phone: '', email: '', notes: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/services').then(setServices).catch((e) => setError(e.message)); }, []);

  const loadSlots = () => {
    if (!serviceId || !date) return Promise.resolve();
    return api(`/bookings/slots?serviceId=${serviceId}&date=${date}`)
      .then((r) => { setSlots(r.slots); setSlotsError(''); })
      .catch((e) => { setSlots([]); setSlotsError(e.message); });
  };
  useEffect(() => { setTime(''); loadSlots(); }, [serviceId, date]); // eslint-disable-line react-hooks/exhaustive-deps

  const service = services.find((s) => String(s.id) === String(serviceId));

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const body = {
        serviceId: Number(serviceId), date, time,
        carModel: f.carModel, licensePlate: f.licensePlate,
        ...(f.vin && { vin: f.vin }),
        ...(f.phone && { phone: f.phone }),
        ...(!user && { name: f.name, ...(f.email && { email: f.email }) }),
        ...(f.notes && { notes: f.notes }),
      };
      setDone(await api('/bookings', { method: 'POST', body }));
    } catch (err) {
      setError(err.message);
      if (err.code === 'SLOT_TAKEN') { setTime(''); await loadSlots(); } // слот зайняли — показуємо актуальні
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card narrow">
        <h1>Запис створено</h1>
        <p>Ви записані на «{done.service_name}» на {date.split('-').reverse().join('.')} о {time}. Підтвердження також надійде на вашу пошту, якщо ви її вказали.</p>
        {user ? <Link className="btn primary" to="/account">Перейти до кабінету</Link> : <Link className="btn primary" to="/services">До каталогу послуг</Link>}
      </div>
    );
  }

  return (
    <>
      <div className="page-head"><div><h1>Запис на обслуговування</h1><p className="muted">Оберіть послугу, дату й зручний час.</p></div></div>
      <form className="booking" onSubmit={submit}>
        <div>
          <section className="card">
            <h3>Послуга, дата та час</h3>
            <div className="row">
              <Field label="Послуга">
                <select required value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                  <option value="" disabled>Оберіть послугу</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Дата"><input type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            </div>
            <p className="label">Доступний час {service && <span className="muted">· тривалість {fmtDuration(service.duration_min)}</span>}</p>
            <Alert>{slotsError}</Alert>
            <div className="slots" role="radiogroup" aria-label="Доступний час">
              {slots.map((s) => (
                <button type="button" key={s} role="radio" aria-checked={time === s} className={`slot${time === s ? ' active' : ''}`} onClick={() => setTime(s)}>{s}</button>
              ))}
            </div>
            {serviceId && !slotsError && slots.length === 0 && <p className="muted">На цю дату вільного часу немає. Оберіть інший день.</p>}
          </section>

          <section className="card">
            <h3>Автомобіль і контакти</h3>
            <div className="row">
              <Field label="Марка та модель"><input required placeholder="Toyota Camry" {...bind('carModel')} /></Field>
              <Field label="Державний номер"><input required placeholder="AA1234BB" {...bind('licensePlate')} /></Field>
            </div>
            <div className="row">
              <Field label="VIN (необов’язково)"><input maxLength={17} {...bind('vin')} /></Field>
              <Field label="Телефон" hint={user ? 'Залиште порожнім, щоб використати номер із профілю' : undefined}>
                <input type="tel" required={!user} placeholder="+380501234567" {...bind('phone')} />
              </Field>
            </div>
            {!user && (
              <div className="row">
                <Field label="Ім’я"><input required minLength={2} {...bind('name')} /></Field>
                <Field label="Електронна пошта (для підтвердження)"><input type="email" {...bind('email')} /></Field>
              </div>
            )}
            <Field label="Додаткові побажання"><textarea rows={3} {...bind('notes')} /></Field>
          </section>
        </div>

        <aside className="card summary">
          <h3>Ваш запис</h3>
          <dl>
            <dt>Послуга</dt><dd>{service?.name ?? '-'}</dd>
            <dt>Дата</dt><dd>{date.split('-').reverse().join('.')}</dd>
            <dt>Час</dt><dd>{time || '-'}</dd>
          </dl>
          <div className="total"><span>Орієнтовна вартість</span><strong>{service ? money(service.price) : '-'}</strong></div>
          <Alert>{error}</Alert>
          <button className="btn primary block" disabled={busy || !time}>Підтвердити запис</button>
          {!user && <p className="muted small-text">Маєте акаунт? <Link to="/login" state={{ from: '/booking' }} className="link">Увійдіть</Link>, щоб бачити історію записів.</p>}
        </aside>
      </form>
    </>
  );
}
