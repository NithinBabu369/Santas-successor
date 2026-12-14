import assert from 'node:assert/strict';
import test from 'node:test';
import { elapsedStep } from '../siegeRealtime.js';

test('slow hosted loops advance real elapsed time instead of one fixed step', () => {
  // A host waking every 125 ms should advance 0.125 s, not 0.033 s.
  assert.equal(elapsedStep(125, 0), 0.125);
  assert.equal(elapsedStep(250, 125), 0.125);
  assert.equal(elapsedStep(1000, 900), 0.1);
});

test('early or stalled wakeups are bounded safely', () => {
  assert.equal(elapsedStep(10, 100), 0, 'an early wakeup must not rewind time');
  assert.equal(elapsedStep(20_000, 0), 0.15, 'long stalls are capped at one bounded step');
});

test('eight 125 ms ticks add up to a full second of game time', () => {
  let at = 0;
  let total = 0;
  for (let i = 0; i < 8; i += 1) {
    at += 125;
    total += elapsedStep(at, at - 125);
  }
  assert.ok(Math.abs(total - 1) < 1e-9, `expected 1 s of simulation, got ${total}`);
});
