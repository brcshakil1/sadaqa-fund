const mongoose = require('mongoose');
const { ensureAdmin } = require('./bootstrap');

// One shared connection per server instance.
//
// On Vercel (serverless) the function can start cold many times. The old code connected once at
// start-up and called process.exit(1) if that failed, which turned every slow or failed cold
// start into a dead API. Now the first request connects (later requests reuse the same promise),
// and a failed attempt is forgotten so the next request simply tries again.
let connecting = null;

function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    connecting = mongoose
      .connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
        maxPoolSize: 5,
      })
      .then(async () => {
        console.log('MongoDB connected');
        await ensureAdmin();
      })
      .catch((e) => {
        connecting = null; // try again on the next request
        console.error('MongoDB connection failed:', e.message);
        throw Object.assign(new Error('Cannot reach the database. Please try again in a moment.'), { status: 503 });
      });
  }
  return connecting;
}

// If the connection drops later, forget the finished promise so the next request reconnects
mongoose.connection.on('disconnected', () => {
  connecting = null;
});

// Express middleware: make sure the database is ready before any route runs
const requireDB = (req, res, next) => connectDB().then(() => next(), next);

module.exports = { connectDB, requireDB };
