import { pool } from './db.js';
import { fromStates, pickRider, step } from './rules.js';

const STEP = Number(process.env.RIDER_STEP) || 0.0012; // degrees per second (fast, for demos)

// The only way an order changes status. The WHERE clause makes it atomic and blocks skipped steps.
export async function move(db, id, to, riderId = null) {
  const { rows } = await db.query(
    `UPDATE orders SET status=$2, ${to}_at=now(), rider_id=COALESCE($3, rider_id)
     WHERE id=$1 AND status = ANY($4) RETURNING *`, [id, to, riderId, fromStates(to)]);
  return rows[0];
}

export const expire = () => pool.query(
  `UPDATE orders SET status='cancelled', cancelled_at=now()
   WHERE status='placed' AND created_at <= now() - interval '2 minutes'`);

// A transaction-level lock means two requests can never give one rider a third order.
export async function assignPending() {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(1)');
    const { rows: waiting } = await c.query(
      `SELECT o.id, s.lat, s.lng FROM orders o JOIN stores s ON s.id=o.store_id
       WHERE o.status='accepted' ORDER BY o.accepted_at`);
    for (const order of waiting) {
      const { rows: riders } = await c.query(
        `SELECT r.id, r.lat, r.lng, COUNT(o.id)::int AS load FROM riders r
         LEFT JOIN orders o ON o.rider_id=r.id AND o.status IN ('rider_assigned','picked_up') GROUP BY r.id`);
      const rider = pickRider(riders, order);
      if (!rider) break; // everyone is full; the order waits as "accepted"
      await move(c, order.id, 'rider_assigned', rider.id);
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

// Each rider works on one order at a time: a picked-up one first, else the oldest assigned.
async function moveRiders() {
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (o.rider_id) o.id, o.status, o.rider_id, r.lat, r.lng,
       CASE WHEN o.status='rider_assigned' THEN s.lat ELSE o.lat END AS tlat,
       CASE WHEN o.status='rider_assigned' THEN s.lng ELSE o.lng END AS tlng
     FROM orders o JOIN riders r ON r.id=o.rider_id JOIN stores s ON s.id=o.store_id
     WHERE o.status IN ('rider_assigned','picked_up')
     ORDER BY o.rider_id, (o.status='picked_up') DESC, o.rider_assigned_at, o.id`);
  for (const j of rows) {
    const p = step(j, { lat: j.tlat, lng: j.tlng }, STEP);
    await pool.query('UPDATE riders SET lat=$1, lng=$2 WHERE id=$3', [p.lat, p.lng, j.rider_id]);
    if (p.arrived) await move(pool, j.id, j.status === 'rider_assigned' ? 'picked_up' : 'delivered');
  }
}

export async function startEngine() {
  try {
    await expire();
    await assignPending();
    await moveRiders();
  } catch (e) {
    console.error('engine:', e.message);
  }
  setTimeout(startEngine, 1000); // schedule after finishing, so ticks never overlap
}
