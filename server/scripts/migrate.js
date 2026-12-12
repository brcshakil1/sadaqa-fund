// One-time (and safe to repeat) database update for the Sadaqah Fund upgrade.
//
//   cd server && npm run migrate
//
// What it does:
//   1. Gives every existing user a monthlyAmount of 0 ("not set") if they have none.
//   2. Marks every existing payment as source = "member" (they were all submitted by members).
//   3. Creates the new indexes that make the website faster.
//
// What it never does: delete or change any amount, month, name, password or status.
// Running it twice changes nothing the second time.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Payment = require('../models/Payment');
const Donation = require('../models/Donation');
const Notification = require('../models/Notification');

(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in server/.env');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  console.log('Connected to', mongoose.connection.name);

  const u = await User.updateMany({ monthlyAmount: { $exists: false } }, { $set: { monthlyAmount: 0 } });
  console.log(`Users given a monthlyAmount of 0 (set it in the Members page): ${u.modifiedCount}`);

  const a = await User.updateMany({ active: { $exists: false } }, { $set: { active: true } });
  console.log(`Users with no active flag set to active: ${a.modifiedCount}`);

  const p = await Payment.updateMany({ source: { $exists: false } }, { $set: { source: 'member' } });
  console.log(`Payments marked as submitted by members: ${p.modifiedCount}`);

  // createIndexes only ADDS indexes; it never drops existing ones
  for (const M of [User, Payment, Donation, Notification]) {
    await M.createIndexes();
    console.log(`Indexes ready: ${M.collection.name}`);
  }

  console.log('Done. No records were deleted.');
  await mongoose.disconnect();
})().catch((e) => {
  console.error('Migration failed:', e.message);
  process.exit(1);
});
