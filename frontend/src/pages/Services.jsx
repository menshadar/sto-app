import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, useLoad } from '../components/ui.jsx';
import { fmtDuration, money } from '../labels.js';

// Плейсхолдер зображення послуги: кольоровий блок із піктограмою ключа
function ServiceImage({ id }) {
  const hue = (id * 47) % 360;
  return (
    <div className="service-img" style={{ background: `hsl(${hue} 22% 88%)` }} aria-hidden="true">
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke={`hsl(${hue} 25% 40%)`} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />
      </svg>
    </div>
  );
}

export default function Services() {
  const [services, error] = useLoad(() => api('/services'), []);
  const [q, setQ] = useState('');
  const list = (services ?? []).filter((s) => `${s.name} ${s.description}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="catalog-head">
        <div>
          <h1>Каталог послуг</h1>
          <p className="muted">Професійне обслуговування та ремонт вашого автомобіля</p>
        </div>
        <input type="search" placeholder="Пошук послуг…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Пошук послуг" />
      </div>
      <Alert>{error}</Alert>
      {services && list.length === 0 && <p className="muted">За вашим запитом послуг не знайдено. Спробуйте інше слово.</p>}
      <div className="grid">
        {list.map((s) => (
          <article key={s.id} className="card service">
            <ServiceImage id={s.id} />
            <div className="service-body">
              <h3>{s.name}</h3>
              <p className="muted">{s.description}</p>
              <div className="meta">
                <div><small className="muted caps">Тривалість</small><div>{fmtDuration(s.duration_min)}</div></div>
                <div className="right"><small className="muted caps">Вартість</small><div className="price">{money(s.price)}</div></div>
              </div>
              <Link className="btn primary block" to={`/booking?service=${s.id}`}>Записатися</Link>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
