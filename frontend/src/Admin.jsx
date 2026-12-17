import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMapEvents } from 'react-leaflet';
import { api, usePoll, label } from './api';

const STATUSES = ['placed', 'accepted', 'rider_assigned', 'picked_up', 'delivered', 'cancelled'];
const active = (o) => o.status === 'rider_assigned' || o.status === 'picked_up';

function Picker({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng) });
  return null;
}

export default function Admin() {
  const [orders, reload] = usePoll('/orders');
  const [riders] = usePoll('/riders');
  const [stores] = usePoll('/stores');
  const [reports] = usePoll('/reports');
  const [form, setForm] = useState({ store_id: '', lat: '', lng: '', amount: '' });
  const [riderId, setRiderId] = useState(null);
  const [orderId, setOrderId] = useState(null);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  // Same priority as the server: a picked-up order first, then the oldest assignment.
  const fleet = riders.map((r) => {
    const jobs = orders.filter((o) => o.rider_id === r.id && active(o)).sort((a, b) =>
      (b.status === 'picked_up') - (a.status === 'picked_up') ||
      new Date(a.rider_assigned_at) - new Date(b.rider_assigned_at) || a.id - b.id);
    return { ...r, jobs };
  });
  const picked = orders.find((o) => o.id === orderId);
  const rider = riders.find((r) => r.id === riderId);
  const set = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const run = async (path, body) => {
    try { await api(path, body, 'POST'); setMessage(''); await reload(); return true; }
    catch (e) { setMessage(e.message); return false; }
  };
  const create = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]));
    if (await run('/orders', body)) setForm({ ...form, lat: '', lng: '', amount: '' });
  };

  return (
    <main>
      <div className="intro">
        <h2>Live operations</h2>
        <p><i className="pulse" /> Updates every 2 seconds</p>
      </div>
      <div className="stats">
        {[
          ['Total orders', orders.length, 'all time', '#2563eb'],
          ['Waiting', orders.filter((o) => o.status === 'placed' || o.status === 'accepted').length, 'need a rider or approval', '#d99a00'],
          ['On the road', orders.filter(active).length, `${new Set(orders.filter(active).map((o) => o.rider_id)).size} of ${riders.length} riders busy`, '#e8590c'],
          ['Delivered', orders.filter((o) => o.status === 'delivered').length, `${reports.avg_minutes ?? '-'} min average`, '#12805c'],
        ].map(([title, value, note, color]) => (
          <div key={title} style={{ '--tone': color }}>
            <span>{title}</span><strong>{value}</strong><small>{note}</small>
          </div>
        ))}
      </div>
      <div className="fleet">
        {fleet.map((r) => (
          <button key={r.id} className={r.id === riderId ? 'on' : ''} onClick={() => setRiderId(r.id)}>
            {r.name}
            <span>{[0, 1].map((i) => <i key={i} className={i < r.jobs.length ? 'full' : ''} />)}</span>
          </button>
        ))}
      </div>
      <div className="top">
        <section className="map">
          <MapContainer center={[12.9716, 77.5946]} zoom={13}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
            <Picker onPick={(p) => setForm((f) => ({ ...f, lat: p.lat.toFixed(5), lng: p.lng.toFixed(5) }))} />
            {fleet.filter((r) => r.jobs[0]).map((r) => {
              const o = r.jobs[0];
              const toStore = o.status === 'rider_assigned';
              return (
                <Polyline key={r.id} positions={[[r.lat, r.lng], toStore ? [o.store_lat, o.store_lng] : [o.lat, o.lng]]}
                  pathOptions={{ color: toStore ? '#a78bfa' : '#ff7a2f', weight: r.id === riderId ? 6 : 3, dashArray: '6 8', className: 'route' }} />
              );
            })}
            {stores.map((s) => (
              <CircleMarker key={s.id} center={[s.lat, s.lng]} radius={6} color="#7a3db8"><Tooltip>{s.name}</Tooltip></CircleMarker>
            ))}
            {riders.map((r) => (
              <CircleMarker key={r.id} center={[r.lat, r.lng]} radius={10} fillOpacity={0.9} bubblingMouseEvents={false}
                color={orders.some((o) => o.rider_id === r.id && active(o)) ? '#e2560f' : '#14805e'}
                eventHandlers={{ click: () => setRiderId(r.id) }}>
                <Tooltip>{r.name}</Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
          <div className="legend">
            <span style={{ '--tone': '#14805e' }}>Free rider</span>
            <span style={{ '--tone': '#e2560f' }}>On delivery</span>
            <span style={{ '--tone': '#7a3db8' }}>Store</span>
          </div>
        </section>
        <aside>
          <form onSubmit={create}>
            <h3>New order</h3>
            <select name="store_id" value={form.store_id} onChange={set} required>
              <option value="">Choose store</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input name="lat" type="number" step="any" placeholder="Latitude (or click map)" value={form.lat} onChange={set} required />
            <input name="lng" type="number" step="any" placeholder="Longitude" value={form.lng} onChange={set} required />
            <input name="amount" type="number" step="0.01" placeholder="Amount (₹)" value={form.amount} onChange={set} required />
            <button>Create order</button>
            <p className="error">{message}</p>
          </form>
          {rider && (
            <div>
              <h3>{rider.name}: {orders.filter((o) => o.rider_id === rider.id && active(o)).length}/2 active</h3>
              {orders.filter((o) => o.rider_id === rider.id).slice(0, 8).map((o) => <p key={o.id}>#{o.id} {label(o.status)}</p>)}
            </div>
          )}
          {picked && (
            <div>
              <h3>Order #{picked.id}</h3>
              <p>{picked.store_name}, ₹{picked.amount}, {label(picked.status)}</p>
              <p>Customer: {picked.lat}, {picked.lng}</p>
              <p>Rider: {picked.rider_name || 'none'}</p>
              <p>Created: {new Date(picked.created_at).toLocaleString()}</p>
            </div>
          )}
          <div>
            <h3>Reports</h3>
            <p>Average delivery: {reports.avg_minutes ?? '-'} min</p>
            <p>Cancel rate: {reports.cancel_rate ?? '-'}%</p>
            <details><summary>Orders per rider</summary>{reports.riders?.map((r) => <p key={r.name}>{r.name}: {r.orders}</p>)}</details>
          </div>
        </aside>
      </div>
      <div className="board">
        {STATUSES.map((status) => {
          const list = orders.filter((o) => o.status === status);
          return (
            <section key={status} className={status}>
              <h3>{label(status)} ({list.length})</h3>
              {list.slice(0, 20).map((o) => (
                <article key={o.id} onClick={() => setOrderId(o.id)}>
                  <b>#{o.id} {o.store_name}</b>
                  <small>₹{o.amount}{o.rider_name && `, ${o.rider_name}`}</small>
                  {status === 'placed' && (() => {
                    const left = Math.max(0, Math.min(120, 120 - Math.floor((now - new Date(o.created_at)) / 1000)));
                    return (
                      <div className={left <= 30 ? 'timer urgent' : 'timer'}>
                        <small>Auto-cancels in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</small>
                        <div><i style={{ width: `${left / 1.2}%` }} /></div>
                      </div>
                    );
                  })()}
                  {status === 'placed' && <button onClick={() => run(`/orders/${o.id}/accept`)}>Accept</button>}
                  {(status === 'placed' || status === 'accepted') && <button className="ghost" onClick={() => run(`/orders/${o.id}/cancel`)}>Cancel</button>}
                </article>
              ))}
              {list.length > 20 && <small>Showing the latest 20</small>}
            </section>
          );
        })}
      </div>
    </main>
  );
}