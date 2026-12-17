// Pure business rules (no database), so they are easy to test and explain.
export const NEXT = {
  placed: ['accepted', 'cancelled'],
  accepted: ['rider_assigned', 'cancelled'],
  rider_assigned: ['picked_up'],
  picked_up: ['delivered'],
  delivered: [],
  cancelled: [],
};
export const MAX_ORDERS = 2;
export const canMove = (from, to) => !!NEXT[from]?.includes(to);
export const fromStates = (to) => Object.keys(NEXT).filter((s) => canMove(s, to));

export function distanceKm(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
// "Free" = fewer than MAX_ORDERS active orders. Nearest to the store wins.
export const pickRider = (riders, store) =>
  riders.filter((r) => r.load < MAX_ORDERS)
    .sort((a, b) => distanceKm(a, store) - distanceKm(b, store))[0];

export function step(from, to, size) {
  const d = Math.hypot(to.lat - from.lat, to.lng - from.lng);
  if (d <= size) return { lat: to.lat, lng: to.lng, arrived: true };
  return { lat: from.lat + ((to.lat - from.lat) * size) / d, lng: from.lng + ((to.lng - from.lng) * size) / d, arrived: false };
}
