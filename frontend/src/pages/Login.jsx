import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HOME, useAuth } from '../AuthContext.jsx';
import { Alert, Field, useForm } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [f, bind] = useForm({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const user = await login(f.email, f.password);
      navigate(location.state?.from ?? HOME[user.role], { replace: true });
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
        <h1>Вхід до системи</h1>
        <Alert kind="success">{location.state?.notice}</Alert>
        <Alert>{error}</Alert>
        <Field label="Електронна пошта"><input type="email" required autoComplete="email" placeholder="user@gmail.com" {...bind('email')} /></Field>
        <Field label="Пароль"><input type="password" required autoComplete="current-password" {...bind('password')} /></Field>
        <Link to="/forgot-password" className="link center">Забули пароль?</Link>
        <button className="btn primary block" disabled={busy}>Увійти</button>
        <hr />
        <p className="muted center">Немає облікового запису?</p>
        <Link to="/register" className="btn block">Зареєструватися</Link>
      </form>
    </div>
  );
}
