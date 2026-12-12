require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { requireDB } = require('./utils/db');

if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
  console.error('Missing MONGO_URI or JWT_SECRET. Copy .env.example to .env and fill it in.');
  // Do not exit: on Vercel the function would just crash. Every API call answers with a clear message instead.
}
const configured = !!(process.env.MONGO_URI && process.env.JWT_SECRET);

const app = express();

const origins = (process.env.CLIENT_URL || '*').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.includes('*') ? true : origins }));
app.use(express.json({ limit: '1mb' }));

// Needs no database, so monitors (and you) can tell "API is up" from "database is down"
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api', (req, res, next) =>
  configured ? next() : res.status(500).json({ message: 'Server is not configured: MONGO_URI or JWT_SECRET is missing.' })
);
app.use('/api', requireDB);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/donations', require('./routes/donations'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/stats', require('./routes/stats'));

app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));

// Central error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid value sent' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.code === 11000) return res.status(400).json({ message: 'Already exists' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
});

// Works both ways: `node server.js` (local / Render) and Vercel, which can use the exported app.
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));

module.exports = app;
