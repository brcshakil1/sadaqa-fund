import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { clearApiCache, errMsg } from './api.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('token'));
  const [authError, setAuthError] = useState('');

  const loadMe = useCallback(() => {
    if (!localStorage.getItem('token')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setAuthError('');
    api
      .get('/auth/me')
      .then((r) => setUser(r.data))
      .catch((e) => {
        // Only a real "not logged in" answer ends the session. A slow or sleeping server, a lost
        // connection or a database hiccup must NOT log people out: keep the token and let them retry.
        if (e.response && e.response.status === 401) localStorage.removeItem('token');
        else setAuthError(errMsg(e));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = async (userId, password) => {
    const r = await api.post('/auth/login', { userId, password });
    clearApiCache();
    localStorage.setItem('token', r.data.token);
    setAuthError('');
    setUser(r.data.user);
  };

  const logout = () => {
    localStorage.removeItem('token');
    clearApiCache();
    setUser(null);
  };

  return (
    <AuthCtx.Provider value={{ user, setUser, loading, authError, retryAuth: loadMe, login, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}
