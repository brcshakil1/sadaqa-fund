const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { wrap, httpError } = require('../utils/helpers');

// Every API call needs to know who is asking. Looking the user up in MongoDB on every single
// request was one of the slowest parts of the app, so the small result is remembered for a few
// seconds. Editing or disabling an account clears it immediately on the same server; on another
// server instance a change can take up to TTL to be noticed.
const TTL = 15 * 1000;
const cache = new Map(); // id -> { user, exp }

const clearUserCache = (id) => {
  if (id) cache.delete(String(id));
  else cache.clear();
};

const loadUser = async (id) => {
  const hit = cache.get(id);
  if (hit && hit.exp > Date.now()) return hit.user;
  // lean + no password + no photo: small and fast. Routes that need more load it themselves.
  const user = await User.findById(id).select('-password -photo').lean();
  if (!user) {
    cache.delete(id);
    return null;
  }
  if (cache.size > 500) cache.clear(); // safety net, the app has only a handful of users
  cache.set(id, { user, exp: Date.now() + TTL });
  return user;
};

const auth = wrap(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw httpError(401, 'Please log in');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw httpError(401, 'Session expired, please log in again');
  }

  const user = await loadUser(String(payload.id));
  if (!user || user.active === false) throw httpError(401, 'Account not available');
  req.user = user; // plain object: _id, userId, name, role, active, monthlyAmount ...
  next();
});

const adminOnly = (req, res, next) =>
  req.user && req.user.role === 'admin' ? next() : next(httpError(403, 'Admins only'));

module.exports = { auth, adminOnly, clearUserCache };
