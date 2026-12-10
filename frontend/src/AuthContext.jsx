import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const IDLE_MS = 15 * 60 * 1000; // автоматичний вихід після 15 хв неактивності (НФВ)

export const HOME = {
  client: '/account',
  administrator: '/admin',
  mechanic: '/mechanic',
  warehouse_manager: '/warehouse',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const clear = useCallback(() => {
    localStorage.removeItem('token');
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* сесія вже недійсна */ }
    clear();
  }, [clear]);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    if (!localStorage.getItem('token')) { setReady(true); return; }
    api('/users/me').then(setUser).catch(clear).finally(() => setReady(true));
  }, [clear]);

  useEffect(() => {
    if (!user) return undefined;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(clear, IDLE_MS); };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [user, clear]);

  const login = async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    localStorage.setItem('token', data.token);
    setUser(data.user);
    return data.user;
  };

  return <AuthContext.Provider value={{ user, setUser, ready, login, logout }}>{children}</AuthContext.Provider>;
}
