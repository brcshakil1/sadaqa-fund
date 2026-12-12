import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Light / Dark mode. The choice is saved in localStorage ("sadaqah-theme") and applied to
// <html data-theme="..."> - index.html applies it before the first paint, this keeps it in sync.
const KEY = 'sadaqah-theme';
const ThemeCtx = createContext({ theme: 'light', toggle: () => {} });
export const useTheme = () => useContext(ThemeCtx);

const readSaved = () => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'dark' || v === 'light') return v;
  } catch {
    /* private mode / blocked storage: fall back to light */
  }
  return 'light';
};

const apply = (t) => {
  document.documentElement.setAttribute('data-theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#090d0b' : '#ffffff');
};

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(readSaved);

  useEffect(() => {
    apply(theme);
  }, [theme]);

  // Keep several open tabs in step
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === KEY && (e.newValue === 'dark' || e.newValue === 'light')) setTheme(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* ignore: the theme still changes for this visit */
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
