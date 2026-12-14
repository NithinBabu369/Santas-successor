import assert from 'node:assert/strict';
import test from 'node:test';
import { NET_TICK_MS, createNetBuffer, resetNetBuffer, pushSnapshot, advanceNetClock, sampleActor } from './netBuffer.js';

const pose = (x, angle = 0) => new Map([['hero', { x, y: 0, z: 0, angle }]]);

function run(buf, frames, onFrame) {
  for (let frame = 0; frame < frames; frame += 1) {
    onFrame(frame);
    advanceNetClock(buf, 16.67);
  }
}

test('steady snapshots produce smooth, monotonic motion', () => {
  const buf = createNetBuffer({ delayMs: 100 });
  const seen = [];
  for (let tick = 0; tick < 6; tick += 1) {
    pushSnapshot(buf, tick, pose(tick));
    run(buf, 2, () => {
      const sampled = sampleActor(buf, 'hero');
      if (sampled) seen.push(sampled.x);
    });
  }
  assert.ok(seen.length > 8);
  for (let i = 1; i < seen.length; i += 1) {
    assert.ok(seen[i] >= seen[i - 1] - 1e-9, `position went backwards: ${seen[i - 1]} -> ${seen[i]}`);
    assert.ok(seen[i] - seen[i - 1] < 1.5, `position snapped too far: ${seen[i - 1]} -> ${seen[i]}`);
  }
});

test('bursty and delayed delivery never causes a snap or a stall', () => {
  const buf = createNetBuffer({ delayMs: 100 });
  const seen = [];
  // Tick 0 arrives alone, then ticks 1-3 all in one burst, then a gap, then 4-6.
  pushSnapshot(buf, 0, pose(0));
  run(buf, 4, () => seen.push(sampleActor(buf, 'hero')?.x ?? 0));
  pushSnapshot(buf, 1, pose(1));
  pushSnapshot(buf, 2, pose(2));
  pushSnapshot(buf, 3, pose(3));
  run(buf, 9, () => seen.push(sampleActor(buf, 'hero')?.x ?? 0));
  run(buf, 8, () => seen.push(sampleActor(buf, 'hero')?.x ?? 0)); // no packets arrive
  pushSnapshot(buf, 4, pose(4));
  pushSnapshot(buf, 5, pose(5));
  pushSnapshot(buf, 6, pose(6));
  run(buf, 9, () => seen.push(sampleActor(buf, 'hero')?.x ?? 0));

  for (let i = 1; i < seen.length; i += 1) {
    assert.ok(seen[i] >= seen[i - 1] - 1e-9, `position went backwards: ${seen[i - 1]} -> ${seen[i]}`);
    assert.ok(seen[i] - seen[i - 1] < 1.5, `position snapped too far: ${seen[i - 1]} -> ${seen[i]}`);
  }
  assert.ok(seen.at(-1) <= 6.001, 'interpolation must not overshoot the newest snapshot');
});

test('stale and duplicate snapshots are ignored, angles take the short path', () => {
  const buf = createNetBuffer({ delayMs: 100 });
  assert.equal(pushSnapshot(buf, 0, pose(0, Math.PI - 0.1)), true);
  assert.equal(pushSnapshot(buf, 0, pose(99)), false);
  assert.equal(pushSnapshot(buf, -1, pose(99)), false);
  pushSnapshot(buf, 1, pose(1, -Math.PI + 0.1));
  pushSnapshot(buf, 2, pose(2, -Math.PI + 0.1));
  pushSnapshot(buf, 3, pose(3, -Math.PI + 0.1));
  pushSnapshot(buf, 4, pose(4, -Math.PI + 0.1));
  for (let i = 0; i < 40; i += 1) advanceNetClock(buf, 16.67);
  const sampled = sampleActor(buf, 'hero');
  assert.ok(sampled);
  assert.ok(sampled.angle <= Math.PI + 0.01 && sampled.angle >= -Math.PI - 0.01);
  assert.ok(Math.abs(sampled.angle) < Math.PI, `angle took the long way: ${sampled.angle}`);
  assert.ok(sampled.x > 0.5, `expected interpolation to progress, got x=${sampled.x}`);
  assert.ok(Math.abs(NET_TICK_MS - 1000 / 30) < 1e-9);
});

test('reset clears buffered history for a new match', () => {
  const buf = createNetBuffer();
  pushSnapshot(buf, 0, pose(0));
  resetNetBuffer(buf);
  assert.equal(sampleActor(buf, 'hero'), null);
});
