import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, usePoll, label } from './api';
import Admin from './Admin';
import 'leaflet/dist/leaflet.css';
import './style.css';

function Login({ onLogin }) {
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      const { token, user } = await api('/login', Object.fromEntries(new FormData(e.target)));
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      onLogin(user);
    } catch (err) { setError(err.message); }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h1>Dispatch console</h1>
      <p className="lead">Sign in to manage orders and riders in real time.</p>
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" required />
      <button>Log in</button>
      <p className="error">{error}</p>
    </form>
  );
}

function Rider() {
  const [orders] = usePoll('/me/orders');
  return (
    <main className="rider">
      <h2>My orders</h2>
      {!orders.length && <p>No orders yet. New ones appear here automatically.</p>}
      {orders.map((o) => (
        <article key={o.id} className={o.status}>
          <b>#{o.id} {o.store_name}</b><span>{label(o.status)}</span>
          <small>₹{o.amount}, drop at {o.lat.toFixed(4)}, {o.lng.toFixed(4)}</small>
        </article>
      ))}
    </main>
  );
}

function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user')));
  if (!user) return <Login onLogin={setUser} />;
  return (
    <>
      <header>
        <b>Dispatch console</b><span>{user.name}</span>
        <button onClick={() => { localStorage.clear(); setUser(null); }}>Log out</button>
      </header>
      {user.role === 'admin' ? <Admin /> : <Rider />}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);