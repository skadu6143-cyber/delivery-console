import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, schema } from './db.js';
import { move, expire, assignPending, startEngine } from './engine.js';

const { JWT_SECRET, CORS_ORIGIN, PORT = 4000 } = process.env;
if (!JWT_SECRET) throw new Error('JWT_SECRET is required');

const app = express();
app.use(cors({ origin: CORS_ORIGIN?.split(',') ?? '*' }), express.json());
const fail = (res, code, error) => res.status(code).json({ error });
const q = async (sql, args) => (await pool.query(sql, args)).rows;

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') return fail(res, 400, 'Email and password are required');
  const [u] = await q('SELECT * FROM users WHERE email=$1', [email.trim().toLowerCase()]);
  if (!u || !(await bcrypt.compare(password, u.password_hash))) return fail(res, 401, 'Wrong email or password');
  const user = { id: u.id, name: u.name, role: u.role };
  res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '8h' }), user });
});

// Every API below needs a valid token.
app.use('/api', (req, res, next) => {
  try {
    req.user = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    fail(res, 401, 'Please log in');
  }
});
const only = (role) => (req, res, next) => (req.user.role === role ? next() : fail(res, 403, 'Not allowed for your role'));
const validId = (v) => /^[1-9]\d{0,8}$/.test(v);
app.param('id', (req, res, next, id) => (validId(id) ? next() : fail(res, 400, 'Invalid id')));

const ORDERS = `SELECT o.*, s.name AS store_name, s.lat AS store_lat, s.lng AS store_lng, u.name AS rider_name
  FROM orders o JOIN stores s ON s.id=o.store_id LEFT JOIN users u ON u.id=o.rider_id`;

app.get('/api/stores', only('admin'), async (req, res) => res.json(await q('SELECT * FROM stores ORDER BY id')));
app.get('/api/riders', only('admin'), async (req, res) =>
  res.json(await q('SELECT r.*, u.name FROM riders r JOIN users u ON u.id=r.id ORDER BY r.id')));
app.get('/api/orders', only('admin'), async (req, res) => res.json(await q(`${ORDERS} ORDER BY o.created_at DESC`)));
app.get('/api/me/orders', only('rider'), async (req, res) =>
  res.json(await q(`${ORDERS} WHERE o.rider_id=$1 ORDER BY (o.status IN ('rider_assigned','picked_up')) DESC, o.created_at DESC LIMIT 30`, [req.user.id])));

app.get('/api/orders/:id', async (req, res) => {
  const [o] = await q(`${ORDERS} WHERE o.id=$1`, [req.params.id]);
  if (!o || (req.user.role === 'rider' && o.rider_id !== req.user.id)) return fail(res, 404, 'Order not found');
  res.json(o);
});

app.post('/api/orders', only('admin'), async (req, res) => {
  const { store_id, lat, lng, amount } = req.body ?? {};
  const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  if (!Number.isInteger(store_id) || !num(store_id, 1, 1e9)) return fail(res, 400, 'Choose a store');
  if (!num(lat, -90, 90) || !num(lng, -180, 180)) return fail(res, 400, 'Latitude or longitude is invalid');
  if (!num(amount, 1, 100000)) return fail(res, 400, 'Amount must be between 1 and 100000');
  const [store] = await q('SELECT id FROM stores WHERE id=$1', [store_id]);
  if (!store) return fail(res, 400, 'Store does not exist');
  const [o] = await q('INSERT INTO orders(store_id,lat,lng,amount) VALUES($1,$2,$3,$4) RETURNING *', [store_id, lat, lng, amount]);
  res.status(201).json(o);
});

const action = (to) => async (req, res) => {
  await expire();
  const order = await move(pool, req.params.id, to);
  if (!order) return fail(res, 409, `This order cannot be ${to} now`);
  if (to === 'accepted') await assignPending();
  res.json((await q(`${ORDERS} WHERE o.id=$1`, [order.id]))[0]);
};
app.post('/api/orders/:id/accept', only('admin'), action('accepted'));
app.post('/api/orders/:id/cancel', only('admin'), action('cancelled'));

app.get('/api/reports', only('admin'), async (req, res) => {
  const [totals] = await q(`SELECT ROUND(AVG(EXTRACT(EPOCH FROM delivered_at-created_at))/60)::int AS avg_minutes,
    ROUND(100.0*COUNT(*) FILTER (WHERE status='cancelled')/NULLIF(COUNT(*),0),1) AS cancel_rate FROM orders`);
  const riders = await q(`SELECT u.name, COUNT(o.id)::int AS orders FROM users u
    LEFT JOIN orders o ON o.rider_id=u.id WHERE u.role='rider' GROUP BY u.id ORDER BY orders DESC`);
  res.json({ ...totals, riders });
});

app.use((req, res) => fail(res, 404, 'Not found'));
app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  fail(res, err.status || 500, err.status ? 'Invalid request' : 'Server error');
});

await pool.query(schema);
startEngine();
app.listen(PORT, () => console.log(`API on port ${PORT}`));
