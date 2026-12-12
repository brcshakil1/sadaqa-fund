const router = require('express').Router();
const Payment = require('../models/Payment');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { auth, adminOnly } = require('../middleware/auth');
const {
  wrap,
  httpError,
  isMonth,
  periodFilter,
  parseAmount,
  toObjectId,
  pageParams,
  getBalance,
} = require('../utils/helpers');

router.use(auth);

const populate = (q) =>
  q
    .populate('member', 'name userId')
    .populate('toAdmin', 'name userId')
    .populate('reviewedBy', 'name')
    .populate('addedBy', 'name');

const TYPES = ['monthly', 'extra'];
const typeText = (t) => (t === 'monthly' ? 'monthly Sadaqah' : 'extra Sadaqah');

// ---------------------------------------------------------------------------
// MEMBER (or admin) submits their OWN payment. A different admin must confirm it.
// ---------------------------------------------------------------------------
router.post(
  '/',
  wrap(async (req, res) => {
    const { amount, month, toAdmin, type, note, member } = req.body;

    // Permission check on the server: nobody can submit for someone else through this route.
    // (Admins who record for a member use POST /payments/admin instead.)
    if (member !== undefined && String(member) !== String(req.user._id)) {
      throw httpError(403, 'You can only send Sadaqah for your own account');
    }

    const amt = parseAmount(amount);
    if (!isMonth(month)) throw httpError(400, 'Choose a valid month');
    if (!TYPES.includes(type)) throw httpError(400, 'Choose Monthly Sadaqah or Extra');
    if (typeof toAdmin !== 'string' || !/^[a-f\d]{24}$/i.test(toAdmin)) throw httpError(400, 'Choose the admin you sent the money to');
    const admin = await User.findOne({ _id: toAdmin, role: 'admin', active: { $ne: false } }).select('_id');
    if (!admin) throw httpError(400, 'Choose the admin you sent the money to');
    if (String(admin._id) === String(req.user._id))
      throw httpError(400, 'Choose the other admin - a different admin must confirm your payment');

    const p = await Payment.create({
      member: req.user._id, // always the logged-in user, never taken from the request
      toAdmin: admin._id,
      amount: amt,
      month,
      type,
      note: note || '',
      source: 'member',
    });
    await Notification.create({
      user: admin._id,
      type: 'payment',
      message: `${req.user.name} says they sent ${amt} (${type === 'monthly' ? 'monthly Sadaqah' : 'extra'}) for ${month}. Please confirm.`,
      link: '/approvals',
    });
    res.status(201).json(p);
  })
);

// My own submissions (all statuses)
router.get(
  '/mine',
  wrap(async (req, res) => {
    res.json(await populate(Payment.find({ member: req.user._id }).sort({ createdAt: -1 }).limit(200).lean()));
  })
);

// Admin: pending payments addressed to me
router.get(
  '/pending',
  adminOnly,
  wrap(async (req, res) => {
    res.json(await populate(Payment.find({ status: 'pending', toAdmin: req.user._id }).sort({ createdAt: 1 }).lean()));
  })
);

// ---------------------------------------------------------------------------
// All confirmed payments (visible to everyone in the fund).
// Filters: ?year=YYYY  ?monthNum=MM  ?month=YYYY-MM  ?from=&to=  ?member=<id>  ?type=monthly|extra
//          ?source=admin|member
// Without ?page the old behaviour is kept (a plain array). With ?page=1&limit=25 the answer is
//   { items, page, limit, total, pages, sums: { all, monthly, extra } }
// where the sums cover EVERY record matching the filters, not just the current page.
// ---------------------------------------------------------------------------
router.get(
  '/',
  wrap(async (req, res) => {
    const filter = { status: 'approved' };
    const period = periodFilter(req.query);
    if (period) filter.month = period;
    if (req.query.member) filter.member = toObjectId(String(req.query.member), 'member');
    if (req.query.type) {
      if (!TYPES.includes(req.query.type)) throw httpError(400, 'Invalid type');
      filter.type = req.query.type;
    }
    if (req.query.source) {
      if (!['admin', 'member'].includes(req.query.source)) throw httpError(400, 'Invalid source');
      filter.source = req.query.source === 'admin' ? 'admin' : { $ne: 'admin' }; // old records count as 'member'
    }
    const sort = { month: -1, createdAt: -1, _id: -1 };

    if (!req.query.page) {
      return res.json(await populate(Payment.find(filter).sort(sort).limit(5000).lean()));
    }

    const { page, limit, skip } = pageParams(req.query);
    const [items, groups] = await Promise.all([
      populate(Payment.find(filter).sort(sort).skip(skip).limit(limit).lean()),
      Payment.aggregate([{ $match: filter }, { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    ]);
    const sums = { all: 0, monthly: 0, extra: 0 };
    let total = 0;
    for (const g of groups) {
      sums.all += g.total;
      sums[g._id === 'monthly' ? 'monthly' : 'extra'] += g.total;
      total += g.count;
    }
    res.json({ items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), sums });
  })
);

// ---------------------------------------------------------------------------
// ADMIN records / corrects a payment on a member's behalf.
// The admin who types it in is the one who received the money, so it is confirmed straight away
// and marked source = 'admin' (with the admin's name) so it can always be told apart from
// payments the members submitted themselves.
// Rule kept from the existing system: you cannot confirm your OWN Sadaqah. An admin's own
// payment must still go through "Send Sadaqah" so the other admin confirms it.
// ---------------------------------------------------------------------------
router.post(
  '/admin',
  adminOnly,
  wrap(async (req, res) => {
    const { member, amount, month, type, note } = req.body;
    const amt = parseAmount(amount);
    if (!isMonth(month)) throw httpError(400, 'Choose a valid month');
    const t = type === undefined || type === '' ? 'monthly' : type;
    if (!TYPES.includes(t)) throw httpError(400, 'Choose Monthly Sadaqah or Extra');

    if (typeof member !== 'string' || !/^[a-f\d]{24}$/i.test(member)) throw httpError(400, 'Choose an active member');
    const m = await User.findOne({ _id: member, active: { $ne: false } }).select('name');
    if (!m) throw httpError(400, 'Choose an active member');
    if (String(m._id) === String(req.user._id)) {
      throw httpError(403, 'You cannot record your own Sadaqah here. Use "Send Sadaqah" so the other admin confirms it.');
    }

    const p = await Payment.create({
      member: m._id,
      toAdmin: req.user._id,
      amount: amt,
      month,
      type: t,
      note: String(note || '').trim(),
      status: 'approved',
      source: 'admin',
      addedBy: req.user._id,
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
    });
    await Notification.create({
      user: m._id,
      type: 'payment',
      message: `${req.user.name} recorded your ${typeText(t)} of ${amt} for ${month}. Jazakallah khair!`,
      link: '/history',
    });
    res.status(201).json(await populate(Payment.findById(p._id)).lean());
  })
);

// Only records an admin entered can be changed. Payments members submitted and an admin confirmed
// are final (that is the existing approval rule). The fund balance may never drop below zero.
const findAdminEntry = async (id) => {
  const p = await Payment.findOne({ _id: toObjectId(id, 'record'), source: 'admin', status: 'approved' });
  if (!p) throw httpError(404, 'Only approved records entered by an admin can be changed');
  return p;
};

const ensureBalanceCanDrop = async (drop) => {
  if (drop <= 0) return;
  const { balance } = await getBalance();
  if (balance - drop < 0) {
    throw httpError(400, `This would put the fund below zero (balance now ${balance}). Donations were already paid out of it.`);
  }
};

router.put(
  '/admin/:id',
  adminOnly,
  wrap(async (req, res) => {
    const p = await findAdminEntry(req.params.id);
    const { amount, month, type, note } = req.body;

    const next = { amount: p.amount, month: p.month, type: p.type, note: p.note };
    if (amount !== undefined) next.amount = parseAmount(amount);
    if (month !== undefined) {
      if (!isMonth(month)) throw httpError(400, 'Choose a valid month');
      next.month = month;
    }
    if (type !== undefined) {
      if (!TYPES.includes(type)) throw httpError(400, 'Choose Monthly Sadaqah or Extra');
      next.type = type;
    }
    if (note !== undefined) next.note = String(note).trim();

    await ensureBalanceCanDrop(p.amount - next.amount);

    Object.assign(p, next, { editedBy: req.user._id, editedAt: new Date() });
    await p.save();
    await Notification.create({
      user: p.member,
      type: 'payment',
      message: `${req.user.name} updated your recorded ${typeText(p.type)}: ${p.amount} for ${p.month}.`,
      link: '/history',
    });
    res.json(await populate(Payment.findById(p._id)).lean());
  })
);

// "Delete" = void. The record is kept for the audit trail (status rejected + who and why) and
// no longer counts anywhere. Nothing is removed from the database.
router.patch(
  '/admin/:id/void',
  adminOnly,
  wrap(async (req, res) => {
    const p = await findAdminEntry(req.params.id);
    await ensureBalanceCanDrop(p.amount);
    const why = String((req.body && req.body.note) || '').trim();
    p.status = 'rejected';
    p.reviewNote = `Cancelled by ${req.user.name}${why ? ': ' + why : ''}`;
    p.editedBy = req.user._id;
    p.editedAt = new Date();
    await p.save();
    await Notification.create({
      user: p.member,
      type: 'payment',
      message: `${req.user.name} cancelled the ${p.amount} recorded for ${p.month}.${why ? ' Reason: ' + why : ''}`,
      link: '/history',
    });
    res.json({ message: 'Cancelled' });
  })
);

// ---------------------------------------------------------------------------
// Admin confirms or rejects a payment sent to them
// ---------------------------------------------------------------------------
router.patch(
  '/:id/review',
  adminOnly,
  wrap(async (req, res) => {
    const { action, note } = req.body;
    if (!['approve', 'reject'].includes(action)) throw httpError(400, 'Invalid action');
    const p = await Payment.findOneAndUpdate(
      { _id: req.params.id, status: 'pending', toAdmin: req.user._id },
      {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        reviewNote: note || '',
      },
      { new: true }
    );
    if (!p) throw httpError(404, 'Not found, already reviewed, or not addressed to you');
    await Notification.create({
      user: p.member,
      type: 'payment',
      message:
        action === 'approve'
          ? `${req.user.name} confirmed your ${p.amount} for ${p.month}. Jazakallah khair!`
          : `${req.user.name} rejected your ${p.amount} for ${p.month}.${note ? ' Reason: ' + note : ''}`,
      link: '/history',
    });
    res.json(p);
  })
);

// Cancel my own pending submission
router.delete(
  '/:id',
  wrap(async (req, res) => {
    const p = await Payment.findOneAndDelete({ _id: req.params.id, member: req.user._id, status: 'pending' });
    if (!p) throw httpError(404, 'Only your own pending submissions can be cancelled');
    res.json({ message: 'Cancelled' });
  })
);

module.exports = router;
