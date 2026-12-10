import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Alert, Field, useForm } from '../components/ui.jsx';
import { ROLE } from '../labels.js';

/** Перегляд і редагування профілю — доступно всім авторизованим користувачам. */
export default function Profile() {
  const { user, setUser } = useAuth();
  const [f, bind] = useForm({ name: user.name, phone: user.phone });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try { setUser(await api('/users/me', { method: 'PATCH', body: f })); setMsg('Профіль збережено'); } catch (err) { setError(err.message); }
  }

  return (
    <>
      <div className="page-head"><div><h1>Мій профіль</h1><p className="muted">Особисті дані облікового запису</p></div></div>
      <form className="card narrow-form" onSubmit={save}>
        <Alert kind="success">{msg}</Alert>
        <Alert>{error}</Alert>
        <div className="row">
          <Field label="Електронна пошта"><input value={user.email} disabled /></Field>
          <Field label="Роль"><input value={ROLE[user.role]} disabled /></Field>
        </div>
        <div className="row">
          <Field label="Ім’я"><input required minLength={2} {...bind('name')} /></Field>
          <Field label="Телефон"><input type="tel" required {...bind('phone')} /></Field>
        </div>
        <button className="btn primary">Зберегти зміни</button>
      </form>
    </>
  );
}
