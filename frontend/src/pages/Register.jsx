import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { HOME, useAuth } from '../AuthContext.jsx';
import { Alert, Field, useForm } from '../components/ui.jsx';

export default function Register() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [f, bind] = useForm({ email: '', password: '', phone: '', name: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await api('/auth/register', { method: 'POST', body: f });
      try {
        // після успішної реєстрації одразу входимо та переходимо до особистого кабінету
        const user = await login(f.email, f.password);
        navigate(HOME[user.role], { replace: true });
      } catch {
        navigate('/login', { state: { notice: 'Реєстрацію завершено. Увійдіть, використовуючи свої дані.' } });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <Link to="/services" className="brand big">AUTOSERVICE PRO</Link>
      <form className="card" onSubmit={submit}>
        <h1>Реєстрація</h1>
        <Alert>{error}</Alert>
        <Field label="Електронна пошта"><input type="email" required autoComplete="email" placeholder="user@gmail.com" {...bind('email')} /></Field>
        <Field label="Пароль" hint="Від 8 символів, містить літери та цифри"><input type="password" required minLength={8} autoComplete="new-password" {...bind('password')} /></Field>
        <Field label="Номер телефону"><input type="tel" required autoComplete="tel" placeholder="+380501234567" {...bind('phone')} /></Field>
        <Field label="Ім’я"><input required minLength={2} autoComplete="name" {...bind('name')} /></Field>
        <button className="btn primary block" disabled={busy}>Зареєструватися</button>
        <hr />
        <p className="muted center">Уже маєте обліковий запис?</p>
        <Link to="/login" className="btn block">Увійти</Link>
      </form>
    </div>
  );
}
