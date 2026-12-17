import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, pickRider, fromStates } from '../src/rules.js';

test('status cannot skip a step', () => {
  assert.ok(canMove('placed', 'accepted'));
  assert.ok(!canMove('placed', 'picked_up'));
  assert.ok(!canMove('accepted', 'delivered'));
});
test('cancel only from placed or accepted', () =>
  assert.deepEqual(fromStates('cancelled'), ['placed', 'accepted']));
test('a rider with 2 orders is never chosen', () => {
  const store = { lat: 0, lng: 0 };
  const full = { id: 1, lat: 0, lng: 0, load: 2 };
  const far = { id: 2, lat: 1, lng: 1, load: 1 };
  assert.equal(pickRider([full, far], store).id, 2);
  assert.equal(pickRider([full], store), undefined);
});
