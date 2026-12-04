// Run: see tests/e2e/README.md
// MedEx end-to-end scenario test (API level) against the TEST database on :3001.
import fs from 'node:fs';
const BASE = 'http://localhost:3001/api';
const OUT = process.argv[2];
const PW = 'MedExDemo!2026';
const results = [];
let current = '';
const mod = (m) => (current = m);
async function api(token, method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = {};
  try { json = await r.json(); } catch { json = {}; }
  return { status: r.status, ok: Boolean(json.ok), json, headers: r.headers };
}
function check(id, scenario, expected, pass, actual) {
  results.push({ id, module: current, scenario, expected, pass: Boolean(pass), actual: String(actual).slice(0, 220) });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${scenario} -> ${String(actual).slice(0, 120)}`);
}
const desc = (r) => `${r.status} ${r.ok ? 'ok' : r.json.error || ''}`;
const login = async (email, pw = PW) => (await api(null, 'POST', '/auth/login', { identifier: email, email, password: pw })).json.token;
const state = async (t) => {
  const j = (await api(t, 'GET', '/state')).json;
  const st = j.state || j;
  // The app attaches each delivery to its order on the client; do the same here.
  for (const o of st.orders || []) o.delivery = (st.deliveries || []).find((d) => d.order_id === o.order_id) || o.delivery;
  return st;
};
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';
const RX = { patient_name: 'Test Buyer', doctor_name: 'Dr. Elena Ramos', license_no: 'PRC-MD-778812', date_issued: '2026-11-20', valid_until: '2027-01-20', file_name: 'rx.png', file_type: 'png', file_preview_url: PHOTO };

// ---------------- Logins ----------------
const T = {
  admin: await login('admin@medex.ph', 'AdminTest!2026'),
  botika: await login('medexdemo.botikabajac@gmail.com'),
  gordon: await login('medexdemo.gordonpharmacy@gmail.com'),
  ramon: await login('medexdemo.riderramon@gmail.com'),
  liza: await login('medexdemo.riderliza@gmail.com'),
  jojo: await login('medexdemo.riderjojo@gmail.com'),
  coupons: await login('coupons@demo.medex.ph'),
  inventory: await login('inventory@demo.medex.ph'),
  support: await login('support@demo.medex.ph'),
  delivery: await login('delivery@demo.medex.ph'),
  jasmine: await login('medexdemo.jasminedelrosario@gmail.com'),
  juan: await login('medexdemo.juandelacruz@gmail.com'),
};

// ================= 1. ACCOUNTS & SIGN-UP =================
mod('1. Accounts & Sign-up');
check('ACC-01', 'All 12 demo/staff accounts can log in', 'Every login returns a token', Object.values(T).every(Boolean), Object.entries(T).filter(([, v]) => !v).map(([k]) => k).join(', ') || 'all logged in');
const reg = (over) => api(null, 'POST', '/auth/register', {
  role: 'resident', first_name: 'Test', last_name: 'Buyer', email: 'medexdemo.testbuyer@gmail.com', password: 'TestBuyer!2026',
  phone_number: '+639171119001', date_of_birth: '1995-05-05', barangay_id: 1, street: '7 Test St', landmark: 'Near SM City Olongapo',
  latitude: 14.8366, longitude: 120.2842, policy_accepted: true, policy_version: 'v1', ...over,
});
let r = await reg({ email: 'testbuyer@yahoo.com' });
check('ACC-02', 'Sign up with a non-Gmail address', 'Rejected', !r.ok, desc(r));
r = await reg({ first_name: 'Test123' });
check('ACC-03', 'Sign up with numbers in the first name', 'Rejected', !r.ok, desc(r));
r = await reg({ phone_number: '0917123456' });
check('ACC-04', 'Sign up with a 10-digit mobile number', 'Rejected', !r.ok, desc(r));
r = await reg({ landmark: 'aaaaaaaa' });
check('ACC-05', 'Sign up with a junk landmark ("aaaaaaaa")', 'Rejected', !r.ok, desc(r));
r = await reg({ password: 'weak' });
check('ACC-06', 'Sign up with a weak password', 'Rejected', !r.ok, desc(r));
r = await reg({ date_of_birth: '2012-01-01' });
check('ACC-07', 'Sign up as a minor (under 18)', 'Rejected', !r.ok, desc(r));
r = await reg({ last_name: 'Dela-Cruz' });
check('ACC-08', 'Valid sign-up (hyphenated last name)', 'Account created', r.ok, desc(r));
r = await reg({ phone_number: '+639171119002' });
check('ACC-09', 'Sign up again with the same email', 'Rejected as duplicate', !r.ok, desc(r));
T.buyer = await login('medexdemo.testbuyer@gmail.com', 'TestBuyer!2026');
check('ACC-10', 'New customer can log in right away', 'Token returned', Boolean(T.buyer), T.buyer ? 'logged in' : 'no token');
r = await api(null, 'POST', '/auth/login', { identifier: 'medexdemo.testbuyer@gmail.com', email: 'medexdemo.testbuyer@gmail.com', password: 'Wrong!2026x' });
check('ACC-11', 'Log in with the wrong password', 'Rejected', !r.ok, desc(r));
const tmpTok = await login('medexdemo.juandelacruz@gmail.com');
await api(tmpTok, 'POST', '/auth/logout', {});
r = await api(tmpTok, 'GET', '/state');
const loggedOutSees = (r.json.state || r.json).orders?.length ?? 0;
check('ACC-12', 'Token stops working after logout', 'No private data after logout', loggedOutSees === 0, `orders visible after logout: ${loggedOutSees}`);

// ================= 2. CUSTOMER ORDERING =================
mod('2. Customer Ordering');
let s = await state(T.buyer);
const buyerId = (s.users || []).find((u) => u.email === 'medexdemo.testbuyer@gmail.com')?.user_id;
const myAddr = (s.addresses || []).find((a) => a.user_id === buyerId);
const addrId = myAddr?.address_id;
check('ORD-01', 'New customer has a saved delivery address', 'Address from sign-up exists', Boolean(addrId), `address_id=${addrId}`);
const order = (merchant_id, items, extra = {}) => api(T.buyer, 'POST', '/orders', {
  merchant_id, address_id: addrId, items, payment: { method: 'COD' }, delivery_address_snapshot: '7 Test St, Brgy. East Bajac-Bajac', recipient_name: 'Test Buyer', recipient_phone: '+639171119001',
  idempotency_key: `e2e-${Date.now()}-${Math.random()}`, order_code: `E2E-${Date.now()}-${Math.floor(Math.random() * 1000)}`, subtotal: 1, total_amount: 1, ...extra,
});
const stockOf = async (pid) => ((await state(T.buyer)).products || []).find((p) => p.product_id === pid)?.stock_quantity;
const stockBefore = await stockOf(1001);
r = await order(10, [{ product_id: 1001, quantity: 2 }]);
const o1 = r.json.orderRow || {};
const o1Id = Number(o1.order_id);
check('ORD-02', 'Place a COD order (2× Paracetamol) while sending a fake ₱1 total', 'Order created; server computes ₱170 + ₱45 fee = ₱215', r.ok && Number(o1.total_amount ?? r.json.total_amount) === 215, `${desc(r)} total=${o1.total_amount ?? r.json.total_amount} status=${o1.status}`);
const stockAfter = await stockOf(1001);
check('ORD-03', 'Stock goes down when an order is placed', 'Paracetamol stock −2', stockBefore - stockAfter === 2, `${stockBefore} → ${stockAfter}`);
r = await order(10, [{ product_id: 1001, quantity: 9 }]);
check('ORD-04', 'Order more than the purchase limit (9, limit 5)', 'Rejected', !r.ok, desc(r));
r = await order(12, [{ product_id: 1022, quantity: 1 }]);
check('ORD-05', 'Order an out-of-stock medicine (Loperamide, 0 left)', 'Rejected', !r.ok, desc(r));
r = await order(10, [{ product_id: 1002, quantity: 1 }]);
check('ORD-06', 'Order an Rx medicine (Amoxicillin) without a prescription', 'Rejected', !r.ok, desc(r));
r = await order(10, [{ product_id: 1002, quantity: 1 }], { prescription: RX });
const rxOrder = r.json.orderRow || {};
const rxOrderId = Number(rxOrder.order_id);
check('ORD-07', 'Order an Rx medicine with a prescription photo', 'Created as "awaiting prescription review"', r.ok && (rxOrder.status || '') === 'awaiting_prescription_review', `${desc(r)} status=${rxOrder.status}`);
r = await order(12, [{ product_id: 1023, quantity: 1 }]);
check('ORD-08', 'Order from a pharmacy marked "Temporarily Closed" (Barretto)', 'Rejected (store is closed)', !r.ok, desc(r));
r = await order(10, [{ product_id: 1001, quantity: 1 }], { address_id: 101 });
check('ORD-09', "Order using another customer's address", 'Rejected', !r.ok, desc(r));
r = await order(10, [{ product_id: 1001, quantity: 1 }, { product_id: 1001, quantity: 5 }]);
check('ORD-10', 'Split the same medicine into two lines to beat the limit (1 + 5)', 'Rejected (lines are combined)', !r.ok, desc(r));
r = await api(null, 'POST', '/orders', { merchant_id: 10, items: [{ product_id: 1001, quantity: 1 }] });
check('ORD-11', 'Place an order without logging in', 'Rejected (401)', r.status === 401, desc(r));
r = await api(T.botika, 'POST', '/orders', { merchant_id: 10, items: [{ product_id: 1001, quantity: 1 }] });
check('ORD-12', 'A pharmacy account tries to place an order', 'Rejected (403)', r.status === 403, desc(r));

// ================= 3. COUPONS =================
mod('3. Coupons & Promos');
r = await api(T.jasmine, 'POST', '/coupons/validate', { code: 'WELCOME50', merchant_id: 10, items: [{ product_id: 1001, quantity: 3 }] });
check('CPN-01', 'New customer checks WELCOME50 on a ₱255 basket', 'Valid, ₱50 off', r.ok, desc(r) + ` discount=${r.json.discountAmount ?? ''}`);
r = await api(T.juan, 'POST', '/coupons/validate', { code: 'WELCOME50', merchant_id: 10, items: [{ product_id: 1001, quantity: 3 }] });
check('CPN-02', 'Repeat customer tries WELCOME50 (new customers only)', 'Rejected', !r.ok, desc(r));
r = await api(T.juan, 'POST', '/coupons/validate', { code: 'RAINY20', merchant_id: 10, items: [{ product_id: 1001, quantity: 3 }] });
check('CPN-03', 'Use an expired coupon (RAINY20)', 'Rejected', !r.ok, desc(r));
r = await api(T.juan, 'POST', '/coupons/validate', { code: 'FLU15', merchant_id: 10, items: [{ product_id: 1001, quantity: 3 }] });
check('CPN-04', 'Use a deactivated coupon (FLU15)', 'Rejected', !r.ok, desc(r));
r = await api(T.jasmine, 'POST', '/coupons/validate', { code: 'BAJAC30', merchant_id: 11, items: [{ product_id: 1011, quantity: 2 }] });
check('CPN-05', 'Use a store-only coupon at a different store (BAJAC30 at Gordon)', 'Rejected', !r.ok, desc(r));
r = await api(T.juan, 'POST', '/coupons/validate', { code: 'NOSUCHCODE', merchant_id: 10, items: [{ product_id: 1001, quantity: 1 }] });
check('CPN-06', 'Use a code that does not exist', 'Rejected', !r.ok, desc(r));
const newCoupon = { code: 'E2ETEST10', title: 'E2E Test', description: 'Test coupon', discount_type: 'fixed', discount_value: 10, min_purchase_amount: 0, usage_limit_total: 5, usage_limit_per_user: 1, starts_at: new Date(Date.now() - 3600e3).toISOString(), expires_at: new Date(Date.now() + 86400e3).toISOString(), is_active: true, target_segment: 'all' };
r = await api(T.juan, 'POST', '/coupons', newCoupon);
check('CPN-07', 'A customer tries to create a coupon', 'Rejected (403)', r.status === 403, desc(r));
r = await api(T.coupons, 'POST', '/coupons', newCoupon);
const cId = r.json.coupon?.coupon_id || r.json.couponId;
check('CPN-08', 'Coupon Handler creates a coupon', 'Created', r.ok, desc(r) + ` id=${cId}`);
if (cId) {
  r = await api(T.coupons, 'PUT', `/coupons/${cId}`, { ...newCoupon, is_active: false });
  const v = await api(T.juan, 'POST', '/coupons/validate', { code: 'E2ETEST10', merchant_id: 10, items: [{ product_id: 1001, quantity: 1 }] });
  check('CPN-09', 'Deactivate the coupon, then a customer tries it', 'Deactivated; customer is rejected', r.ok && !v.ok, `deactivate: ${desc(r)} | use: ${desc(v)}`);
  r = await api(T.coupons, 'PUT', `/coupons/${cId}`, { ...newCoupon, is_active: true });
  const v2 = await api(T.juan, 'POST', '/coupons/validate', { code: 'E2ETEST10', merchant_id: 10, items: [{ product_id: 1001, quantity: 1 }] });
  check('CPN-10', 'Reactivate the coupon', 'Works again', r.ok && v2.ok, `reactivate: ${desc(r)} | use: ${desc(v2)}`);
}
r = await api(T.coupons, 'POST', '/coupons', { ...newCoupon, code: 'E2EBAD', discount_value: -5 });
check('CPN-11', 'Create a coupon with a negative discount', 'Rejected', !r.ok, desc(r));

// ================= 4. PHARMACY =================
mod('4. Pharmacy (Merchant)');
s = await state(T.botika);
const foreign = (s.orders || []).filter((o) => o.merchant_id !== 10).length;
check('PHA-01', 'Pharmacy only sees its own orders', 'No orders from other stores', foreign === 0, `own orders=${(s.orders || []).length}, other stores=${foreign}`);
r = await api(T.gordon, 'PATCH', `/orders/${o1Id}/status`, { status: 'preparing' });
check('PHA-02', "Another pharmacy tries to update Botika's order", 'Rejected', !r.ok, desc(r));
r = await api(T.botika, 'PATCH', `/orders/${o1Id}/status`, { status: 'delivered' });
check('PHA-03', 'Pharmacy tries to jump an order straight to "delivered"', 'Rejected', !r.ok, desc(r));
r = await api(T.botika, 'POST', `/orders/${rxOrderId}/prescription/review`, { decision: 'approved', reviewerName: 'RPh Rosa Mendoza' });
check('PHA-04', 'Pharmacist approves the prescription', 'Approved', r.ok, desc(r));
r = await api(T.botika, 'PATCH', `/orders/${o1Id}/status`, { status: 'preparing' });
const r2 = await api(T.botika, 'PATCH', `/orders/${o1Id}/status`, { status: 'ready_for_pickup' });
check('PHA-05', 'Pharmacy moves the order: preparing → ready for pickup', 'Both steps accepted', r.ok && r2.ok, `${desc(r)} | ${desc(r2)}`);
r = await api(T.botika, 'POST', '/products', { category_id: 1, name: 'E2E Test Tablet', dosage_strength: '10 mg', description: 'test', image_path: '', unit: 'Tablet', purchase_limit: 5, is_listed: true, requires_prescription: false, regular_price: -20, stock_quantity: 10, low_stock_threshold: 2 });
check('PHA-06', 'Add a medicine with a negative price', 'Rejected', !r.ok, desc(r));
r = await api(T.botika, 'PUT', `/orders/${o1Id}/delivery`, { status: 'requested', requested_at: new Date().toISOString(), declined_by_rider_ids: [] });
check('PHA-07', 'Pharmacy requests a rider for the ready order', 'Delivery request created', r.ok, desc(r));

// ================= 5. RIDER & DELIVERY =================
mod('5. Rider & Delivery');
s = await state(T.ramon);
const o1Live = (s.orders || []).find((o) => o.order_id === o1Id);
const delId = o1Live?.delivery?.delivery_id;
check('RID-01', 'Rider sees the waiting request', 'Request visible to online riders', Boolean(delId), `delivery_id=${delId}`);
check('RID-02', 'Rider cannot see the customer PIN', 'PIN masked (****) for riders', o1Live && !/^d{4}$/.test(o1Live.delivery?.confirmation_code || ''), `rider sees: ${o1Live?.delivery?.confirmation_code}`);
r = await api(T.ramon, 'PUT', `/orders/${o1Id}/delivery`, { ...(o1Live?.delivery || {}), rider_id: 20, status: 'picked_up', picked_up_at: new Date().toISOString() });
check('RID-02b', 'Rider marks a waiting delivery picked up WITHOUT accepting it first', 'Rejected (must accept first)', !r.ok, desc(r));
r = await api(T.jojo, 'POST', `/deliveries/${delId}/claim`, {});
check('RID-03', 'Unapproved rider (Jojo) tries to accept', 'Rejected', !r.ok, desc(r));
r = await api(T.liza, 'POST', `/deliveries/${delId}/claim`, {});
check('RID-04', 'Rider with 3 active deliveries (Liza) tries to accept', 'Rejected (max 3)', !r.ok, desc(r));
const [c1, c2] = await Promise.all([api(T.ramon, 'POST', `/deliveries/${delId}/claim`, {}), api(T.ramon, 'POST', `/deliveries/${delId}/claim`, {})]);
check('RID-05', 'Two accept taps at the same instant', 'Exactly one succeeds', [c1, c2].filter((x) => x.ok).length === 1, `${desc(c1)} | ${desc(c2)}`);
r = await api(T.ramon, 'PUT', `/orders/${o1Id}/delivery`, { ...(o1Live?.delivery || {}), rider_id: 20, status: 'delivered', delivered_at: new Date().toISOString() });
check('RID-06', 'Rider tries to mark delivered without the PIN', 'Rejected', !r.ok, desc(r));
r = await api(T.ramon, 'PUT', `/orders/${o1Id}/delivery`, { ...(o1Live?.delivery || {}), rider_id: 20, status: 'picked_up', assigned_at: new Date().toISOString(), picked_up_at: new Date().toISOString() });
const r3 = await api(T.ramon, 'PATCH', `/orders/${o1Id}/status`, { status: 'out_for_delivery' });
check('RID-07', 'Rider picks up the order (out for delivery)', 'Pickup + status accepted', r.ok && r3.ok, `${desc(r)} | ${desc(r3)}`);
const buyerView = (await state(T.buyer)).orders.find((o) => o.order_id === o1Id);
const pin = buyerView?.delivery?.confirmation_code;
check('RID-08', 'Customer can see the 4-digit PIN', 'PIN visible to the order owner', /^\d{4}$/.test(pin || ''), `pin ${pin ? 'visible' : 'missing'}`);
r = await api(T.ramon, 'PATCH', `/orders/${o1Id}/payment`, { amount_collected: 215, status: 'collected' });
check('RID-09', 'Rider records the COD cash collected (₱215)', 'Accepted', r.ok, desc(r));
const wrong = pin === '0000' ? '1111' : '0000';
r = await api(T.ramon, 'POST', `/orders/${o1Id}/delivery/verify-code`, { code: wrong });
check('RID-10', 'Rider enters a wrong PIN', 'Rejected, attempt counted', !r.ok, desc(r));
r = await api(T.ramon, 'POST', `/orders/${o1Id}/delivery/verify-code`, { code: pin });
check('RID-11', 'Rider enters the correct PIN', 'Delivered + rider earning created', r.ok, desc(r));
s = await state(T.ramon);
const earned = (s.riderEarnings || []).some((e) => e.order_code === (buyerView?.order_code));
check('RID-12', 'Rider earning recorded once for that delivery', 'Earning exists', earned, `earning for ${buyerView?.order_code}: ${earned}`);

// ================= 6. RATINGS & REVIEWS =================
mod('6. Ratings & Reviews');
r = await api(T.buyer, 'POST', '/ratings/delivery', { order_id: o1Id, stars: 6, tags: [], comment: 'x', is_anonymous: true });
check('RAT-01', 'Rate the rider 6 stars', 'Rejected (1–5 only)', !r.ok, desc(r));
r = await api(T.buyer, 'POST', '/ratings/delivery', { order_id: o1Id, stars: 5, tags: ['Fast delivery'], comment: 'Mabilis!', is_anonymous: false });
check('RAT-02', 'Rate the rider 5 stars after delivery', 'Saved', r.ok, desc(r));
r = await api(T.buyer, 'POST', '/ratings/delivery', { order_id: o1Id, stars: 4, tags: [], comment: 'again', is_anonymous: false });
const ratingsNow = ((await state(T.ramon)).deliveryRatings || (await state(T.ramon)).riderRatings || []).filter((x) => x.order_id === o1Id);
check('RAT-03', 'Rate the same delivery again (change 5★ to 4★)', 'Existing rating is updated, never duplicated', r.ok && ratingsNow.length === 1 && Number(ratingsNow[0].stars) === 4, `${desc(r)} | ratings for this delivery=${ratingsNow.length}, stars=${ratingsNow[0]?.stars}`);
r = await api(T.buyer, 'POST', '/reviews/pharmacy', { order_id: o1Id, merchant_id: 10, rating: 5, tags: ['Complete items'], comment: 'Complete and fast', is_anonymous: true, idempotency_key: `rev-${o1Id}` });
check('RAT-04', 'Review the pharmacy after delivery', 'Saved', r.ok, desc(r));
r = await api(T.buyer, 'POST', '/reviews/pharmacy', { order_id: rxOrderId, merchant_id: 10, rating: 5, tags: [], comment: 'not delivered yet', is_anonymous: true, idempotency_key: `rev-${rxOrderId}` });
check('RAT-05', 'Review an order that is not delivered yet', 'Rejected', !r.ok, desc(r));

// ================= 7. RETURNS & REFUNDS =================
mod('7. Returns & Refunds');
const o1Items = ((await (async () => { const j = (await api(T.buyer, 'GET', '/state')).json; return (j.state || j).orderItems || []; })())).filter((i) => i.order_id === o1Id);
r = await api(T.buyer, 'POST', '/returns', { order_id: o1Id, reason_code: 'damaged_item', description: 'Box crushed', items: [{ order_item_id: o1Items[0].order_item_id, quantity: 1 }], photo_urls: [] });
check('RET-01', 'Request a refund with no photo', 'Rejected (1–3 photos required)', !r.ok, desc(r));
r = await api(T.buyer, 'POST', '/returns', { order_id: o1Id, reason_code: 'damaged_item', description: 'Box crushed', items: [{ order_item_id: o1Items[0].order_item_id, quantity: 1 }], photo_urls: [PHOTO], requested_refund_amount: 5000 });
const ret = r.json.returnRequest;
check('RET-02', 'Request a refund for 1 item, sending a fake ₱5000', 'Created; amount = exact item price ₱85', r.ok && Number(ret?.requested_refund_amount) === 85, `${desc(r)} amount=${ret?.requested_refund_amount}`);
r = await api(T.botika, 'PATCH', `/returns/${ret?.return_id}/merchant-respond`, { status: 'refunded', refundReference: 'GCash 1234' });
check('RET-03', 'Pharmacy tries to mark it refunded immediately', 'Rejected (must go step by step)', !r.ok, desc(r));
await api(T.botika, 'PATCH', `/returns/${ret?.return_id}/merchant-respond`, { status: 'store_approved', responseNote: 'Please return it' });
await api(T.botika, 'PATCH', `/returns/${ret?.return_id}/merchant-respond`, { status: 'item_received' });
r = await api(T.botika, 'PATCH', `/returns/${ret?.return_id}/merchant-respond`, { status: 'refunded' });
const r4 = await api(T.botika, 'PATCH', `/returns/${ret?.return_id}/merchant-respond`, { status: 'refunded', refundReference: 'GCash Ref 5555 6666 7777' });
check('RET-04', 'Approve → item received → refunded (reference required)', 'Blocked without reference, then refunded', !r.ok && r4.ok, `no ref: ${desc(r)} | with ref: ${desc(r4)}`);

// ================= 8. CUSTOMER SERVICE =================
mod('8. Customer Service & Tickets');
r = await api(T.buyer, 'POST', '/reports', { source: 'app', category_code: 'app_issue', category_label: 'App bug or display issue', description: 'My senior father cannot read the small text, kailangan agad.', is_anonymous: false, idempotency_key: `rep-${Date.now()}`, reference_code: `RPT-E2E-${Date.now() % 100000}` });
const repId = r.json.report?.report_id || r.json.reportId;
check('CS-01', 'Customer files a system ticket', 'Created as open', r.ok, desc(r) + ` id=${repId}`);
r = await api(T.buyer, 'PATCH', `/reports/${repId}/priority`, { priority: 'urgent' });
check('CS-02', 'Customer tries to set their own ticket to Urgent', 'Rejected', !r.ok, desc(r));
r = await api(T.support, 'PATCH', `/reports/${repId}/priority`, { priority: 'urgent', reason: 'Senior, accessibility' });
check('CS-03', 'Customer Service sets priority to Urgent', 'Saved', r.ok, desc(r));
const auto = (await state(T.support)).problemReports.filter((x) => (x.escalated_reason || '').startsWith('Auto-escalated'));
check('CS-04', 'Pharmacy tickets with no reply for 24h move to CS automatically', 'Auto-escalated on server start', auto.length >= 1, `auto-escalated: ${auto.map((x) => x.reference_code).join(', ')}`);
r = await api(T.support, 'PATCH', `/returns/4/cs-resolve`, { status: 'refunded', refundReference: 'x' });
check('CS-05', 'CS tries to mark a disputed return refunded without approving first', 'Rejected', !r.ok, desc(r));

// ================= 9. DELIVERY MANAGEMENT =================
mod('9. Delivery Management');
s = await state(T.delivery);
check('DM-01', 'Delivery Management sees all deliveries and riders', 'Orders + riders visible', (s.orders || []).length > 50 && (s.riderProfiles || []).length >= 3, `orders=${(s.orders || []).length} riders=${(s.riderProfiles || []).length}`);
const waiting = (s.orders || []).find((o) => o.delivery?.status === 'requested');
r = await api(T.delivery, 'POST', `/delivery-management/deliveries/${waiting?.order_id}/assign`, { riderId: 22 });
check('DM-02', 'Assign a delivery to an unapproved rider (Jojo)', 'Rejected', !r.ok, desc(r));
r = await api(T.delivery, 'POST', `/delivery-management/deliveries/${waiting?.order_id}/assign`, { riderId: 20 });
check('DM-03', 'Assign a waiting delivery to Ramon', 'Assigned', r.ok, desc(r));
r = await api(T.delivery, 'PATCH', `/delivery-management/riders/20/operational-status`, { operationalStatus: 'suspended', reason: 'E2E test' });
const nextWaiting = (await state(T.delivery)).orders.find((o) => o.delivery?.status === 'requested');
const blocked = nextWaiting ? await api(T.ramon, 'POST', `/deliveries/${nextWaiting.delivery.delivery_id}/claim`, {}) : { ok: false, json: { error: 'no waiting delivery' }, status: 0 };
check('DM-04', 'Suspend a rider, then the rider tries to accept', 'Suspended rider is blocked', r.ok && !blocked.ok, `suspend: ${desc(r)} | claim: ${desc(blocked)}`);
await api(T.delivery, 'PATCH', `/delivery-management/riders/20/operational-status`, { operationalStatus: 'available' });
r = await api(T.juan, 'POST', `/delivery-management/deliveries/${waiting?.order_id}/assign`, { riderId: 20 });
check('DM-05', 'A customer tries to assign riders', 'Rejected', !r.ok, desc(r));

// ================= 10. INVENTORY =================
mod('10. Inventory Management');
s = await state(T.inventory);
check('INV-01', 'Inventory Management sees stock movement history', 'Movements visible', (s.inventoryMovements || []).length > 100, `movements=${(s.inventoryMovements || []).length}`);
s = await state(T.juan);
check('INV-02', 'A customer cannot see stock movement history', 'Hidden', (s.inventoryMovements || []).length === 0, `movements visible to customer=${(s.inventoryMovements || []).length}`);
const sale = (await state(T.inventory)).inventoryMovements.find((m) => m.reference_order_id === o1Id);
check('INV-03', 'The test order created a stock movement record', 'Sale deduction logged', Boolean(sale), sale ? `${sale.movement_type} ${sale.quantity_delta}` : 'none');

// ================= 11. ADMIN =================
mod('11. Admin');
r = await api(T.juan, 'PATCH', `/admin/users/22/status`, { status: 'approved' });
check('ADM-01', 'A customer tries to approve an account', 'Rejected', !r.ok, desc(r));
r = await api(T.admin, 'PATCH', `/admin/users/22/status`, { status: 'approved', documentsVerified: true });
check('ADM-02', 'Admin approves the pending rider (Jojo)', 'Approved', r.ok, desc(r));
s = await state(T.admin);
const pharmacyReportsVisible = (s.problemReports || []).length;
check('ADM-03', 'Admin can still load all data', 'State loads', (s.users || []).length > 20, `users=${(s.users || []).length} reports=${pharmacyReportsVisible}`);

// ================= 12. SECURITY & PRIVACY =================
mod('12. Security & Privacy');
r = await api(null, 'GET', '/state');
const pub = r.json.state || r.json;
const leaks = (pub.merchants || []).some((m) => m.business_permit_url || m.government_id_url);
check('SEC-01', 'Public (logged-out) data hides pharmacy permit/ID documents', 'No document links', !leaks, `documents exposed: ${leaks}`);
check('SEC-02', 'Public data has no customer accounts', 'No users', (pub.users || []).length === 0, `users=${(pub.users || []).length}`);
r = await api(null, 'GET', '/auth/bootstrap-status');
check('SEC-03', 'Security headers present, server banner hidden', 'nosniff on, X-Powered-By off', r.headers.get('x-content-type-options') === 'nosniff' && !r.headers.get('x-powered-by'), `nosniff=${r.headers.get('x-content-type-options')} x-powered-by=${r.headers.get('x-powered-by')}`);
r = await api(T.buyer, 'POST', '/alerts', { address_id: addrId, latitude: 14.5995, longitude: 120.9842, status: 'submitted', reference_code: 'SOS-E2E', idempotency_key: `sos-${Date.now()}` });
check('SEC-04', 'Emergency alert with a location outside Olongapo (Manila)', 'Rejected', !r.ok, desc(r));
let limited = false;
for (let i = 0; i < 12; i++) {
  const x = await api(null, 'POST', '/auth/login', { identifier: 'medexdemo.pedroreyes@gmail.com', email: 'medexdemo.pedroreyes@gmail.com', password: `Wrong!${i}aa` });
  if (x.status === 429) { limited = true; break; }
}
check('SEC-05', 'Many wrong passwords in a row', 'Temporarily blocked (429)', limited, limited ? 'blocked after repeated attempts' : 'never blocked');

fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`\nTOTAL ${results.length} | PASS ${results.filter((x) => x.pass).length} | FAIL ${results.filter((x) => !x.pass).length}`);
