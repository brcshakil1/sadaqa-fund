import axios from 'axios';

const baseURL = import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL || '/api';
const api = axios.create({ baseURL, timeout: 30000 });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem('token');
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

// ---------------------------------------------------------------------------
// Small read cache for GET requests.
//  - the same request made twice at once (two components, React StrictMode) is sent only once
//  - a repeated request within `ttl` ms is answered from memory
//  - ANY successful change (POST / PUT / PATCH / DELETE) empties the cache, so lists are never
//    out of date after you add, edit or delete something
//  - errors are never cached
// ---------------------------------------------------------------------------
const cache = new Map();
const inflight = new Map();
let generation = 0;

export const clearApiCache = () => {
  generation += 1;
  cache.clear();
  inflight.clear();
};

export const getCached = (url, params, ttl = 15000) => {
  const key = url + '?' + JSON.stringify(params || {});
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.data);
  if (inflight.has(key)) return inflight.get(key);
  const gen = generation;
  const p = api
    .get(url, { params })
    .then((r) => {
      if (gen === generation) cache.set(key, { t: Date.now(), data: r.data });
      return r.data;
    })
    .finally(() => {
      if (gen === generation) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
};

api.interceptors.response.use(
  (r) => {
    if (r.config && r.config.method && r.config.method.toLowerCase() !== 'get') clearApiCache();
    return r;
  },
  (err) => {
    const isLogin = err.config && err.config.url && err.config.url.includes('/auth/login');
    if (err.response && err.response.status === 401 && !isLogin) {
      localStorage.removeItem('token');
      clearApiCache();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const errMsg = (e) =>
  (e.response && e.response.data && e.response.data.message) ||
  (e.code === 'ECONNABORTED' ? 'The server took too long to answer. Please try again.' : null) ||
  (e.code === 'ERR_NETWORK' ? 'Cannot reach the server. If it was idle, wait a minute and try again.' : e.message) ||
  'Something went wrong';

export default api;
