import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { HOME, useAuth } from './AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import { ForgotPassword, ResetPassword } from './pages/PasswordReset.jsx';
import Services from './pages/Services.jsx';
import Booking from './pages/Booking.jsx';
import Account from './pages/Account.jsx';
import Admin from './pages/Admin.jsx';
import Mechanic from './pages/Mechanic.jsx';
import Warehouse from './pages/Warehouse.jsx';
import Profile from './pages/Profile.jsx';

function RequireRole({ roles, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <p className="muted">Завантаження…</p>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

// Послуги й онлайн-запис — лише для клієнтів і гостей; співробітників відправляємо до їхньої панелі
function ClientArea({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (user && user.role !== 'client') return <Navigate to={HOME[user.role]} replace />;
  return children;
}

function Root() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={user ? HOME[user.role] : '/services'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Root />} />
        <Route path="/services" element={<ClientArea><Services /></ClientArea>} />
        <Route path="/booking" element={<ClientArea><Booking /></ClientArea>} />
        <Route path="/profile" element={<RequireRole roles={Object.keys(HOME)}><Profile /></RequireRole>} />
        <Route path="/account" element={<RequireRole roles={['client']}><Account /></RequireRole>} />
        <Route path="/admin" element={<RequireRole roles={['administrator']}><Admin /></RequireRole>} />
        <Route path="/mechanic" element={<RequireRole roles={['mechanic']}><Mechanic /></RequireRole>} />
        <Route path="/warehouse" element={<RequireRole roles={['warehouse_manager']}><Warehouse /></RequireRole>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
