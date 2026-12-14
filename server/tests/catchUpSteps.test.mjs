import assert from 'node:assert/strict';
import test from 'node:test';
import { catchUpSteps } from '../siegeRealtime.js';

const TICK = 1000 / 30;

test('a slow hosted loop emits every catch-up tick, not just one snapshot', () => {
  // Render's free tier can wake this loop every ~150-250 ms instead of 33 ms.
  // On time: one step. 150 ms late: four steps. 250 ms late: six steps.
  assert.equal(catchUpSteps(TICK, TICK, TICK), 1);
  assert.equal(catchUpSteps(150, TICK, TICK), 4);
  assert.equal(catchUpSteps(250, TICK, TICK), 6);
});

test('early wakeups emit nothing and very long stalls are capped', () => {
  assert.equal(catchUpSteps(5, 100, TICK), 0);
  assert.equal(catchUpSteps(20_000, 0, TICK), 6);
});

test('steady 30 Hz catch-up averages one snapshot per tick', () => {
  let next = 0;
  let emitted = 0;
  const loops = 150; // five seconds at ~33 ms per loop
  for (let i = 0; i < loops; i += 1) {
    const now = i * 33.34 + 33.34;
    const due = catchUpSteps(now, next, TICK);
    emitted += due;
    next += due * TICK;
    if (next < now) next = now + TICK;
  }
  assert.ok(emitted >= 140 && emitted <= 160, `expected about 150 snapshots, got ${emitted}`);
});
