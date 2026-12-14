// Smooth remote actors on noisy, low-rate connections.
//
// A hosted server (Render's free tier in particular) cannot always afford a
// real 30 Hz broadcast: snapshots may arrive slowly, late, or in bursts.
// Interpolating between two buffered snapshots then starves and the actor
// freezes and jumps. Instead, each snapshot carries the authoritative velocity,
// so we extrapolate from the newest state up to the current wall time and let
// the visual layer ease into each correction. This stays smooth whether the
// host manages 30 snapshots a second or eight.

const MAX_EXTRAPOLATION_S = 0.35;
const MAX_TRAVEL = 4;

export function createNetBuffer({ maxSnapshots = 6 } = {}) {
  return { snapshots: [], lastTick: -1, maxSnapshots };
}

export function resetNetBuffer(buf) {
  if (!buf) return;
  buf.snapshots.length = 0;
  buf.lastTick = -1;
}

// `actors` is a Map of id -> { x, y, z, angle, vx, vy, vz } from one snapshot.
export function pushSnapshot(buf, tick, actors, nowMs = performance.now()) {
  if (!buf || !Number.isFinite(tick) || tick <= buf.lastTick) return false;
  buf.lastTick = tick;
  buf.snapshots.push({ tick, arrival: nowMs, actors });
  if (buf.snapshots.length > buf.maxSnapshots) buf.snapshots.shift();
  return true;
}

// Kept so callers can drive the buffer from their frame loop; extrapolation
// is based on wall time, so there is no separate clock to advance.
export function advanceNetClock() {}

export function sampleActor(buf, id, nowMs = performance.now()) {
  const snaps = buf?.snapshots;
  if (!snaps || !snaps.length) return null;
  const latest = snaps[snaps.length - 1];
  const sample = latest.actors.get(id);
  if (!sample) return null;
  const elapsed = Math.min(MAX_EXTRAPOLATION_S, Math.max(0, (nowMs - latest.arrival) / 1000));
  const vx = Number.isFinite(sample.vx) ? sample.vx : 0;
  const vy = Number.isFinite(sample.vy) ? sample.vy : 0;
  const vz = Number.isFinite(sample.vz) ? sample.vz : 0;
  const dx = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vx * elapsed));
  const dy = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vy * elapsed));
  const dz = Math.max(-MAX_TRAVEL, Math.min(MAX_TRAVEL, vz * elapsed));
  return { x: sample.x + dx, y: (sample.y || 0) + dy, z: sample.z + dz, angle: sample.angle || 0 };
}
