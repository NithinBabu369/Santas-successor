import assert from 'node:assert/strict';
import test from 'node:test';
import { createNetBuffer, resetNetBuffer, pushSnapshot, sampleActor } from './netBuffer.js';

const pose = (x, vx = 0, extra = {}) =>
  new Map([['hero', { x, y: 0, z: 0, angle: 0, vx, vy: 0, vz: 0, ...extra }]]);

test('extrapolates smoothly between slow snapshots without freezing', () => {
  const buf = createNetBuffer();
  let t = 0;
  pushSnapshot(buf, 0, pose(0, 5), t);
  const seen = [];
  for (let i = 0; i < 20; i += 1) {
    t += 50;
    seen.push(sampleActor(buf, 'hero', t).x);
  }
  // 5 units/s * 50 ms steps, capped at 4 units of extrapolation.
  for (let i = 1; i < seen.length; i += 1) {
    assert.ok(seen[i] >= seen[i - 1], `position went backwards: ${seen[i - 1]} -> ${seen[i]}`);
    assert.ok(seen[i] - seen[i - 1] <= 0.251, `position jumped: ${seen[i - 1]} -> ${seen[i]}`);
  }
  assert.ok(seen.at(-1) <= 4.001, 'extrapolation must stay capped');
});

test('a delayed, jittery, bursty feed keeps moving monotonically', () => {
  const buf = createNetBuffer();
  let t = 0;
  const seen = [];
  const feed = (tick, x, vx, jump) => {
    t += jump;
    pushSnapshot(buf, tick, pose(x, vx), t);
    for (let i = 0; i < 3; i += 1) {
      t += 70;
      seen.push(sampleActor(buf, 'hero', t).x);
    }
  };
  feed(0, 0, 5, 0);
  feed(1, 1.75, 5, 140); // late packet, position matches elapsed time
  feed(2, 3.1, 5, 60); // burst arrival
  feed(3, 5.15, 5, 200); // long gap
  for (let i = 1; i < seen.length; i += 1) {
    assert.ok(seen[i] >= seen[i - 1] - 0.05, `large backward jump: ${seen[i - 1]} -> ${seen[i]}`);
  }
  assert.ok(seen.at(-1) > 5);
});

test('derives motion from positions when packed velocity is zero', () => {
  const buf = createNetBuffer();
  pushSnapshot(buf, 0, pose(0, 0), 0);
  pushSnapshot(buf, 1, pose(1, 0), 200);
  const x = sampleActor(buf, 'hero', 300).x;
  assert.ok(x > 1.4 && x < 1.6, `expected ~1.5 from derived 5 u/s velocity, got ${x}`);
});

test('stale/duplicate snapshots and missing actors are handled', () => {
  const buf = createNetBuffer();
  assert.equal(pushSnapshot(buf, 0, pose(0), 0), true);
  assert.equal(pushSnapshot(buf, 0, pose(99), 10), false);
  assert.equal(pushSnapshot(buf, -1, pose(99), 20), false);
  assert.equal(sampleActor(buf, 'missing', 100), null);
  assert.equal(sampleActor(buf, 'hero', 1000).x, 0, 'stationary actor must not drift');
  resetNetBuffer(buf);
  assert.equal(sampleActor(buf, 'hero', 1000), null);
});
