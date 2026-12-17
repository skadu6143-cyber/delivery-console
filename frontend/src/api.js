import { useCallback, useEffect, useState } from 'react';
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 401 && path !== '/login') { localStorage.clear(); location.reload(); }
  if (!res.ok) throw new Error(data.error);
  return data;
}
// Polls an endpoint every 2 seconds.
export function usePoll(path) {
  const [data, setData] = useState([]);
  const load = useCallback(() => api(path).then(setData).catch(console.error), [path]);
  useEffect(() => { load(); const t = setInterval(load, 2000); return () => clearInterval(t); }, [load]);
  return [data, load];
}
export const label = (s) => s.replace('_', ' ');
