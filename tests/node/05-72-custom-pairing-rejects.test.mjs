import { C, DOMAIN, H, assert, test } from '../lib/harness.mjs';

test('Round 72 custom pairing rejects unequal sides with both hyperbolic measurements', () => {
  const polygon = [
      [-0.4, -0.2],
      [0.5, -0.2],
      [0.3, 0.4],
      [-0.2, 0.3],
    ].map((z) => C(...z)),
    la = H.dist(polygon[0], polygon[1]),
    lb = H.dist(polygon[2], polygon[3]);
  let message = '';
  try {
    DOMAIN.pairingIsometric(polygon, 0, 2, true);
  } catch (e) {
    message = e.message;
  }
  assert(
    message.includes('unequal hyperbolic lengths') &&
      message.includes(la.toFixed(8)) &&
      message.includes(lb.toFixed(8)),
    message
  );
  const d = DOMAIN.preset('bolza'),
    pairs = DOMAIN.makePairs(d.points, [
      [0, 4, 'reverse'],
      [2, 6, 'reverse'],
    ]);
  let duplicate = '';
  try {
    DOMAIN.makePairs(d.points, [
      [0, 4, 'reverse'],
      [2, 6, 'reverse'],
      [0, 2, 'reverse'],
    ]);
  } catch (e) {
    duplicate = e.message;
  }
  assert(
    pairs.length === 2 && /at most one pairing/.test(duplicate),
    'a side cannot be paired twice: ' + duplicate
  );
});
