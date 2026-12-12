const router = require('express').Router();
const Payment = require('../models/Payment');
const Donation = require('../models/Donation');
const User = require('../models/User');
const { auth, adminOnly } = require('../middleware/auth');
const { r2, memberMonth, indexPayments } = require('../utils/monthly');
const { wrap, httpError, isMonth, getBalance } = require('../utils/helpers');

router.use(auth);

const checkMonth = (m) => {
  if (m !== undefined && m !== '' && !isMonth(m)) throw httpError(400, 'Invalid month');
  return m || null;
};

const isPaidStatus = (st) => st === 'paid' || st === 'extra' || st === 'no-target';

// Two small aggregations feed the whole dashboard. Everything else is worked out in memory.
//   pRows: approved Sadaqah grouped by member + type + month
//   dRows: approved donations (money given out) grouped by month
const loadTotals = async () => {
  const [pRows, dRows] = await Promise.all([
    Payment.aggregate([
      { $match: { status: 'approved' } },
      { $group: { _id: { m: '$member', t: '$type', mo: '$month' }, total: { $sum: '$amount' } } },
    ]),
    Donation.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$month', total: { $sum: '$amount' } } }]),
  ]);
  return { pRows, dRows };
};

const buildSummary = ({ pRows, dRows }, month) => {
  let collected = 0;
  let donated = 0;
  let monthlyType = 0;
  let extraType = 0;
  let monthCollected = 0;
  let monthDonated = 0;
  const byMonth = {};
  const slot = (m) => byMonth[m] || (byMonth[m] = { month: m, collected: 0, donated: 0 });

  for (const r of pRows) {
    collected += r.total;
    if (r._id.t === 'monthly') monthlyType += r.total;
    else extraType += r.total;
    if (month && r._id.mo === month) monthCollected += r.total;
    slot(r._id.mo).collected += r.total;
  }
  for (const r of dRows) {
    donated += r.total;
    if (month && r._id === month) monthDonated += r.total;
    slot(r._id).donated += r.total;
  }
  const monthly = Object.values(byMonth).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12);
  return { collected, donated, balance: collected - donated, monthCollected, monthDonated, monthlyType, extraType, monthly };
};

// Per-member totals: all-time, selected month, monthly-type vs extra-type, plus the monthly target
// (expected / donated / extra / shortfall / status) for the selected month.
const buildMembers = (users, pRows, month) => {
  const idx = indexPayments(pRows);
  return users.map((u) => {
    const months = idx.get(String(u._id)) || {};
    let monthlyTotal = 0;
    let extraTotal = 0;
    for (const m of Object.values(months)) {
      monthlyTotal += m.monthly;
      extraTotal += m.extra;
    }
    const inMonth = (month && months[month]) || { monthly: 0, extra: 0 };
    const mm = memberMonth({ expected: u.monthlyAmount, monthlyPaid: inMonth.monthly, extraPaid: inMonth.extra });
    return {
      _id: u._id,
      userId: u.userId,
      name: u.name,
      photo: u.photo,
      role: u.role,
      profession: u.profession,
      monthlyAmount: u.monthlyAmount || 0,
      total: monthlyTotal + extraTotal,
      monthTotal: mm.donated,
      monthlyTotal,
      extraTotal,
      // kept for older screens: "did they pay their monthly Sadaqah this month"
      paidMonthly: mm.status === 'no-target' ? inMonth.monthly > 0 : isPaidStatus(mm.status),
      expected: mm.expected,
      donated: mm.donated,
      extra: mm.extra,
      shortfall: mm.shortfall,
      status: mm.status,
    };
  });
};

const activeUsers = () =>
  User.find({ active: { $ne: false } }).select('name userId photo role profession monthlyAmount').sort({ name: 1 }).lean();

router.get(
  '/summary',
  wrap(async (req, res) => {
    const month = checkMonth(req.query.month);
    res.json(buildSummary(await loadTotals(), month));
  })
);

router.get(
  '/members',
  wrap(async (req, res) => {
    const month = checkMonth(req.query.month);
    const [totals, users] = await Promise.all([loadTotals(), activeUsers()]);
    res.json(buildMembers(users, totals.pRows, month));
  })
);

// Home page: the summary and the member table in ONE request (they used to be two)
router.get(
  '/dashboard',
  wrap(async (req, res) => {
    const month = checkMonth(req.query.month);
    const [totals, users] = await Promise.all([loadTotals(), activeUsers()]);
    res.json({ summary: buildSummary(totals, month), members: buildMembers(users, totals.pRows, month) });
  })
);

// ---------------------------------------------------------------------------
// ADMIN: who donated in one month and who did not.
//   GET /api/stats/monthly-report?month=YYYY-MM
// Always returns every member (the app has a few dozen at most), so searching and the
// "donated / not donated" filter work instantly in the browser without more requests.
// "Donated" means at least one confirmed payment of any type in that month.
// ---------------------------------------------------------------------------
router.get(
  '/monthly-report',
  adminOnly,
  wrap(async (req, res) => {
    const month = checkMonth(req.query.month);
    if (!month) throw httpError(400, 'Choose a month');

    const [users, pRows, pendRows] = await Promise.all([
      User.find({}).select('name userId role monthlyAmount profession active').sort({ name: 1 }).lean(),
      Payment.aggregate([
        { $match: { status: 'approved', month } },
        { $group: { _id: { m: '$member', t: '$type', mo: '$month' }, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'pending', month } },
        { $group: { _id: '$member', total: { $sum: '$amount' } } },
      ]),
    ]);

    const idx = indexPayments(pRows);
    const pending = new Map(pendRows.map((r) => [String(r._id), r.total]));

    const rows = [];
    for (const u of users) {
      const paid = (idx.get(String(u._id)) || {})[month] || { monthly: 0, extra: 0 };
      const mm = memberMonth({ expected: u.monthlyAmount, monthlyPaid: paid.monthly, extraPaid: paid.extra });
      // Disabled accounts only appear if they still gave something this month (so the totals add up)
      const isActive = u.active !== false;
      if (!isActive && mm.donated <= 0) continue;
      rows.push({
        _id: u._id,
        userId: u.userId,
        name: u.name,
        role: u.role,
        profession: u.profession || '',
        active: isActive,
        monthlyAmount: u.monthlyAmount || 0,
        ...mm,
        pending: r2(pending.get(String(u._id)) || 0),
      });
    }

    const active = rows.filter((r) => r.active);
    const sumOf = (list, k) => r2(list.reduce((s, r) => s + r[k], 0));
    const summary = {
      month,
      totalMembers: active.length,
      donatedCount: active.filter((r) => r.donated > 0).length,
      notDonatedCount: active.filter((r) => r.donated <= 0).length,
      fullyPaidCount: active.filter((r) => r.status === 'paid' || r.status === 'extra').length,
      partialCount: active.filter((r) => r.status === 'partial').length,
      totalCollected: sumOf(rows, 'donated'), // everything confirmed in the month
      totalExpected: sumOf(active, 'expected'),
      totalExtra: sumOf(rows, 'extra'),
      totalShortfall: sumOf(active, 'shortfall'),
      pendingAmount: sumOf(rows, 'pending'),
    };
    res.json({ month, generatedAt: new Date().toISOString(), summary, rows });
  })
);

// Everything needed to build a PDF on the client
router.get(
  '/report',
  wrap(async (req, res) => {
    const month = checkMonth(req.query.month);
    const member = req.query.member || null;

    const pf = { status: 'approved' };
    const df = { status: 'approved' };
    const year = req.query.year || null;
    if (year && !/^\d{4}$/.test(String(year))) throw httpError(400, 'Invalid year');
    const period = month || (year ? { $regex: `^${year}-` } : null);
    if (period) {
      pf.month = period;
      df.month = period;
    }
    if (member) {
      pf.member = member;
      df.requestedBy = member;
    }

    const [payments, donations, overall, users] = await Promise.all([
      Payment.find(pf).sort({ month: 1, createdAt: 1 }).populate('member', 'name userId').populate('toAdmin', 'name'),
      Donation.find(df).sort({ month: 1, createdAt: 1 }).populate('requestedBy', 'name userId'),
      getBalance(),
      member ? [] : User.find({ active: true }).select('name userId').sort({ name: 1 }),
    ]);

    // Per-member totals for exactly the period being reported
    const members = users.map((u) => {
      const mine = payments.filter((p) => p.member && String(p.member._id) === String(u._id));
      const monthlyTotal = mine.filter((p) => p.type === 'monthly').reduce((s, p) => s + p.amount, 0);
      const extraTotal = mine.filter((p) => p.type === 'extra').reduce((s, p) => s + p.amount, 0);
      return { name: u.name, userId: u.userId, monthlyTotal, extraTotal, total: monthlyTotal + extraTotal };
    });

    const collected = payments.reduce((s, p) => s + p.amount, 0);
    const donated = donations.reduce((s, d) => s + d.amount, 0);
    let memberName = null;
    if (member) {
      const u = await User.findById(member).select('name userId');
      memberName = u ? `${u.name} (${u.userId})` : null;
    }

    res.json({
      generatedAt: new Date().toISOString(),
      period: month || year || 'All time',
      memberName,
      summary: { collected, donated, net: collected - donated, fundBalance: overall.balance },
      members,
      payments,
      donations,
    });
  })
);

module.exports = router;
