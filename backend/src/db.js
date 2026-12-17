import 'dotenv/config';
import pg from 'pg';

pg.types.setTypeParser(1700, Number); // NUMERIC -> number
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

export const schema = `
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','rider')));
CREATE TABLE IF NOT EXISTS riders(id INT PRIMARY KEY REFERENCES users(id), lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS stores(id SERIAL PRIMARY KEY, name TEXT NOT NULL, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id SERIAL PRIMARY KEY, store_id INT NOT NULL REFERENCES stores(id), rider_id INT REFERENCES riders(id),
  lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed','accepted','rider_assigned','picked_up','delivered','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), accepted_at TIMESTAMPTZ, rider_assigned_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ, delivered_at TIMESTAMPTZ, cancelled_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);`;
