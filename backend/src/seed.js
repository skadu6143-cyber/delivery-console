import bcrypt from 'bcryptjs';
import { pool, schema } from './db.js';

const c = await pool.connect();
const q = (s, a) => c.query(s, a);
await q(schema);
const { rows } = await q('SELECT COUNT(*)::int AS n FROM users');
if (!(process.argv.includes('--if-empty') && rows[0].n)) {
  await q('BEGIN');
  await q('TRUNCATE orders, riders, stores, users RESTART IDENTITY');
  const near = () => [12.9716 + (Math.random() - 0.5) * 0.06, 77.5946 + (Math.random() - 0.5) * 0.06];
  const addUser = async (email, pass, name, role) => (await q(
    'INSERT INTO users(email,password_hash,name,role) VALUES($1,$2,$3,$4) RETURNING id',
    [email, await bcrypt.hash(pass, 10), name, role])).rows[0].id;

  await addUser('admin@demo.com', 'Admin@123', 'Admin', 'admin');
  const riders = [];
  for (let i = 1; i <= 10; i++) {
    const id = await addUser(`rider${i}@demo.com`, 'Rider@123', `Rider ${i}`, 'rider');
    await q('INSERT INTO riders VALUES($1,$2,$3)', [id, ...near()]);
    riders.push(id);
  }
  for (const n of ['Fresh Basket', 'Spice Kitchen', 'Green Grocer', 'Pizza Point', 'Dosa Corner'])
    await q('INSERT INTO stores(name,lat,lng) VALUES($1,$2,$3)', [n, ...near()]);

  const plan = { delivered: 150, cancelled: 27, rider_assigned: 8, picked_up: 6, accepted: 3, placed: 6 };
  let active = 0;
  for (const [status, count] of Object.entries(plan)) {
    for (let i = 0; i < count; i++) {
      const old = status === 'delivered' || status === 'cancelled';
      const created = new Date(Date.now() - (old ? 36e5 + Math.random() * 6e8 : 0));
      const at = (min) => new Date(created.getTime() + min * 60000);
      const assigned = ['rider_assigned', 'picked_up', 'delivered'].includes(status);
      // 14 active orders spread over 10 riders, so nobody exceeds 2
      const rider = !assigned ? null : status === 'delivered' ? riders[i % 10] : riders[active++ % 10];
      await q(`INSERT INTO orders(store_id,rider_id,lat,lng,amount,status,created_at,accepted_at,rider_assigned_at,picked_up_at,delivered_at,cancelled_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [1 + (i % 5), rider, ...near(), 100 + Math.floor(Math.random() * 900), status, created,
          assigned || status === 'accepted' ? created : null, assigned ? created : null,
          status === 'picked_up' || status === 'delivered' ? at(old ? 10 : 0) : null,
          status === 'delivered' ? at(20 + Math.random() * 25) : null,
          status === 'cancelled' ? at(2) : null]);
    }
  }
  await q('COMMIT');
  console.log('Seeded 5 stores, 10 riders, 200 orders');
}
c.release();
await pool.end();
