import { Link, NavLink, Outlet } from 'react-router-dom';
import { HOME, useAuth } from '../AuthContext.jsx';
import { ROLE } from '../labels.js';

const PANEL = { client: 'Особистий кабінет', administrator: 'Панель адміністратора', mechanic: 'Панель майстра', warehouse_manager: 'Склад' };

export default function Layout() {
  const { user, logout } = useAuth();
  // Послуги та онлайн-запис — сценарії клієнта (і гостя); у співробітників СТО лише власна панель
  const showClientPages = !user || user.role === 'client';
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">AUTOSERVICE PRO</Link>
        <nav>
          {showClientPages && <NavLink to="/services">Послуги</NavLink>}
          {showClientPages && <NavLink to="/booking">Онлайн-запис</NavLink>}
          {user && <NavLink to={HOME[user.role]}>{PANEL[user.role]}</NavLink>}
        </nav>
        <div className="userbox">
          {user ? (
            <>
              <NavLink to="/profile" className="profile-link">{user.name} <span className="muted">· {ROLE[user.role]}</span></NavLink>
              <button className="btn small" onClick={logout}>Вийти</button>
            </>
          ) : (
            <>
              <Link className="btn small" to="/login">Увійти</Link>
              <Link className="btn small primary" to="/register">Реєстрація</Link>
            </>
          )}
        </div>
      </header>
      <main className="container"><Outlet /></main>
    </>
  );
}
