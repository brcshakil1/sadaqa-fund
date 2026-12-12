import { useCallback, useEffect, useRef, useState } from 'react';
import { errMsg } from './api.js';

// useAsync(loader, deps)
//   Runs loader() on mount and whenever `deps` change, then gives you:
//     data     last good result (kept on screen while a new one loads, so tables do not flash)
//     loading  true while a request is running
//     error    a readable message, or ''
//     reload() refetch quietly after you changed something
//   An answer that arrives after you changed filters (or left the page) is ignored, so old data
//   can never overwrite newer data. A tab that was hidden for more than a minute refreshes itself
//   when you come back.
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const seq = useRef(0);
  const last = useRef(Date.now());
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const run = useCallback((quiet) => {
    const id = ++seq.current;
    if (!quiet) setState((s) => ({ ...s, loading: true, error: '' }));
    return Promise.resolve()
      .then(() => loaderRef.current())
      .then(
        (data) => {
          if (id !== seq.current) return;
          last.current = Date.now();
          setState({ data, loading: false, error: '' });
        },
        (e) => {
          if (id !== seq.current) return;
          setState((s) => ({ data: s.data, loading: false, error: errMsg(e) }));
        }
      );
  }, []);

  useEffect(() => {
    run(false);
    return () => {
      seq.current += 1; // forget any request still in flight
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last.current > 60000) run(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [run]);

  const reload = useCallback(() => run(true), [run]);
  const retry = useCallback(() => run(false), [run]);
  return { ...state, reload, retry };
}

// Waits `ms` after the last change before using a value (for search boxes)
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
