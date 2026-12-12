const router = require('express').Router();
const Notification = require('../models/Notification');
const Payment = require('../models/Payment');
const Donation = require('../models/Donation');
const { auth } = require('../middleware/auth');
const { wrap } = require('../utils/helpers');

router.use(auth);

router.get(
  '/',
  wrap(async (req, res) => {
    res.json(await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(60).lean());
  })
);

// One light call for the menu badges (replaces three separate calls every 30 seconds for admins):
//   unread   = my unread notifications
//   pending  = admins only: payments waiting for me + donation requests from others
router.get(
  '/badges',
  wrap(async (req, res) => {
    const isAdmin = req.user.role === 'admin';
    const [unread, payments, donations] = await Promise.all([
      Notification.countDocuments({ user: req.user._id, read: false }),
      isAdmin ? Payment.countDocuments({ status: 'pending', toAdmin: req.user._id }) : 0,
      isAdmin ? Donation.countDocuments({ status: 'pending', requestedBy: { $ne: req.user._id } }) : 0,
    ]);
    res.json({ unread, pending: payments + donations });
  })
);

router.get(
  '/unread-count',
  wrap(async (req, res) => {
    res.json({ count: await Notification.countDocuments({ user: req.user._id, read: false }) });
  })
);

router.patch(
  '/read-all',
  wrap(async (req, res) => {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    res.json({ message: 'ok' });
  })
);

router.patch(
  '/:id/read',
  wrap(async (req, res) => {
    await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
    res.json({ message: 'ok' });
  })
);

module.exports = router;
