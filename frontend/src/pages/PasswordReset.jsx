import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Field, useForm } from '../components/ui.jsx';

export function ForgotPassword() {
  const [f, bind] = useForm({ email: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      const r = await api('/auth/forgot-password', { method: 'POST', body: f });
      setMsg(r.message);
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="auth">
      <Link to="/services" className="brand big">AUTOSERVICE PRO</Link>
      <form className="card" onSubmit={submit}>
        <h1>Відновлення пароля</h1>
        <p className="muted">Вкажіть пошту - ми надішлемо посилання для встановлення нового пароля.</p>
        <Alert kind="success">{msg}</Alert>
        <Alert>{error}</Alert>
        <Field label="Електронна пошта"><input type="email" required {...bind('email')} /></Field>
        <button className="btn primary block">Надіслати посилання</button>
        <Link to="/login" className="link center">Повернутися до входу</Link>
      </form>
    </div>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [f, bind] = useForm({ password: '', confirm: '' });
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (f.password !== f.confirm) { setError('Паролі не збігаються'); return; }
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token') ?? '', password: f.password } });
      navigate('/login', { state: { notice: 'Пароль змінено. Увійдіть з новим паролем.' } });
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="auth">
      <Link to="/services" className="brand big">AUTOSERVICE PRO</Link>
      <form className="card" onSubmit={submit}>
        <h1>Новий пароль</h1>
        <Alert>{error}</Alert>
        <Field label="Новий пароль" hint="Від 8 символів, містить літери та цифри"><input type="password" required minLength={8} {...bind('password')} /></Field>
        <Field label="Повторіть пароль"><input type="password" required {...bind('confirm')} /></Field>
        <button className="btn primary block">Зберегти пароль</button>
      </form>
    </div>
  );
}
