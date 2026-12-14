// Tick-based snapshot interpolation for networked actors.
//
// The server runs at a fixed 30 Hz and stamps every snapshot with its tick.
// Using that tick (rather than the wall-clock time at which a packet happened
// to arrive) keeps playback speed constant even when the network delivers
// packets late, out of order, or in bursts - which is exactly what happens on
// a hosted service such as Render.
//
// A single render clock advances at a steady rate and is only gently nudged
// toward the newest snapshot time, so actors never snap to catch up.

export const NET_TICK_MS = 1000 / 30;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createNetBuffer({ delayMs = 100, maxSnapshots = 10, catchUp = 0.6 } = {}) {
  return {
    delayMs,
    maxSnapshots,
    catchUp,
    snapshots: [],
    lastTick: -1,
    renderTime: null
  };
}

export function resetNetBuffer(buf) {
  if (!buf) return;
  buf.snapshots.length = 0;
  buf.lastTick = -1;
  buf.renderTime = null;
}

// `actors` is a Map of id -> { x, y, z, angle } taken from one authoritative snapshot.
export function pushSnapshot(buf, tick, actors) {
  if (!buf || !Number.isFinite(tick) || tick <= buf.lastTick) return false;
  buf.lastTick = tick;
  buf.snapshots.push({ tick, time: tick * NET_TICK_MS, actors });
  if (buf.snapshots.length > buf.maxSnapshots) buf.snapshots.shift();
  if (buf.renderTime === null) buf.renderTime = tick * NET_TICK_MS - buf.delayMs;
  return true;
}

// Called once per rendered frame. `dtMs` is the frame delta in milliseconds.
export function advanceNetClock(buf, dtMs) {
  if (!buf || !buf.snapshots.length || !Number.isFinite(dtMs) || dtMs <= 0) return;
  const target = buf.snapshots[buf.snapshots.length - 1].time - buf.delayMs;
  const diff = target - buf.renderTime;
  // Bounded correction: at most 90% slower or 60% faster than wall-clock time.
  // Bursts of snapshots and gaps are absorbed instead of producing a jump.
  const adjustment = clamp(diff, -dtMs * 0.9, dtMs * buf.catchUp);
  buf.renderTime = Math.max(buf.renderTime, buf.renderTime + dtMs + adjustment);
}

// Interpolated pose for one actor at the current render time.
export function sampleActor(buf, id) {
  const snaps = buf?.snapshots;
  if (!snaps || !snaps.length) return null;
  const now = buf.renderTime ?? snaps[snaps.length - 1].time;
  const first = snaps[0];
  const last = snaps[snaps.length - 1];

  if (now <= first.time) return first.actors.get(id) || null;
  if (now >= last.time) return last.actors.get(id) || null;

  for (let i = 0; i < snaps.length - 1; i += 1) {
    const a = snaps[i];
    const b = snaps[i + 1];
    if (now < a.time || now > b.time) continue;
    const from = a.actors.get(id);
    const to = b.actors.get(id);
    if (!from) return to || null;
    if (!to) return from;
    const alpha = (now - a.time) / Math.max(0.001, b.time - a.time);
    return {
      x: lerp(from.x, to.x, alpha),
      y: lerp(from.y, to.y, alpha),
      z: lerp(from.z, to.z, alpha),
      angle: from.angle + angleDelta(from.angle, to.angle) * alpha
    };
  }
  return last.actors.get(id) || null;
}
