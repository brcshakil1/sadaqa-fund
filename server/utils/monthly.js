// Pure money logic for one member in one month. No database, no Express: easy to test.
//
//   expected   = the member's fixed monthly amount (0 means "not set yet")
//   monthlyPaid / extraPaid = confirmed Sadaqah of each type in that month
//   donated    = monthlyPaid + extraPaid   (everything the member actually gave)
//   extra      = what was given ABOVE the expected amount
//   shortfall  = what is still missing to reach the expected amount
//
// An extra donation is never a separate "member" or a second monthly contribution:
// it simply raises `donated` and, once the target is covered, shows up as `extra`.

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function memberMonth({ expected = 0, monthlyPaid = 0, extraPaid = 0 } = {}) {
  const exp = Math.max(0, r2(expected));
  const mp = r2(monthlyPaid);
  const ep = r2(extraPaid);
  const donated = r2(mp + ep);

  let extra;
  let shortfall;
  let status;
  if (exp > 0) {
    extra = r2(Math.max(0, donated - exp));
    shortfall = r2(Math.max(0, exp - donated));
    if (donated <= 0) status = 'unpaid';
    else if (donated < exp) status = 'partial';
    else status = extra > 0 ? 'extra' : 'paid';
  } else {
    // No target set (older members): everything given as "extra" stays extra
    extra = ep;
    shortfall = 0;
    status = donated > 0 ? 'no-target' : 'unpaid';
  }
  return { expected: exp, monthlyPaid: mp, extraPaid: ep, donated, extra, shortfall, status };
}

// rows: result of Payment.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: { m, t, mo }, total } }])
// Returns Map(memberId -> { [month]: { monthly, extra } }) so any month can be looked up quickly.
function indexPayments(rows) {
  const byMember = new Map();
  for (const r of rows) {
    const id = String(r._id.m);
    const months = byMember.get(id) || {};
    const slot = months[r._id.mo] || (months[r._id.mo] = { monthly: 0, extra: 0 });
    if (r._id.t === 'monthly') slot.monthly += r.total;
    else slot.extra += r.total;
    byMember.set(id, months);
  }
  return byMember;
}

module.exports = { r2, memberMonth, indexPayments };
